/* ==========================================================================
   Ziza PRO — Módulo Completo de Atas de Reunião (v46)
   Editor estilo Word, Ações em Parágrafos, IA com Histórico de Versões,
   Apresentações Clean (Branco/Preto) e Exportação DOCX / PDF / PPTX
   ========================================================================== */
(() => {
  const $ = (sel, el = document) => el.querySelector(sel);
  const t = (key, fallback, vars) => {
    const i18n = window.MyPlanI18n;
    const v = i18n?.t ? i18n.t(key, vars || null, fallback) : null;
    const out = (!v || v === key) ? String(fallback ?? key) : v;
    return out.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k) => (vars && vars[k] != null ? String(vars[k]) : `{${k}}`));
  };

  let host = null; // { core, findCardContext, getMergedColumns, getAllAssignees, openCardModal, openDocPreview, onCardMinutesChanged }
  let bound = false;

  let activeCardId = "";
  let activeTripRef = null;
  let activeMinuteId = "";
  let standaloneDraft = null;
  let standaloneLinkMode = "existing";
  let autoSaveTimer = null;
  let lastFocusedBlock = null;
  let pendingQuickCardText = "";
  let pendingQuickCardBlock = null;
  let selectedHistoryIdx = -1;
  let currentDeckSlides = [];
  let activeSlideIdx = 0;

  const TEMPLATES = {
    blank: () => `<p><br></p>`,
    executive: () => `
      <h2>1. Pauta da Reunião</h2>
      <ul><li>Definir escopo e prioridades do período</li><li>Alinhar prazos e responsáveis</li></ul>
      <h2>2. Principais Discussões</h2>
      <p>Registre aqui os principais pontos debatidos durante a reunião...</p>
      <h2>3. Decisões e Deliberações</h2>
      <ul><li>Decisão 1 — aprovada pelos participantes</li></ul>
      <h2>4. Próximos Passos e Encaminhamentos</h2>
      <table><thead><tr><th>Ação / Entrega</th><th>Responsável</th><th>Prazo</th></tr></thead><tbody><tr><td>Definir plano de ação</td><td>—</td><td>—</td></tr></tbody></table>
    `,
    briefing: () => `
      <h2>1. Objetivo do Alinhamento</h2>
      <p>Descreva o objetivo central do briefing técnico...</p>
      <h2>2. Escopo Técnico &amp; Requisitos</h2>
      <ul><li>Requisito principal 1</li><li>Requisito principal 2</li></ul>
      <h2>3. Riscos e Dependências</h2>
      <ul><li>Dependência crítica a monitorar</li></ul>
      <h2>4. Encaminhamentos</h2>
      <p>Selecione qualquer parágrafo acima ou clique em <strong>+</strong> à esquerda para transformar em Checklist ou Novo Cartão.</p>
    `
  };

  function uid() {
    return host?.core?.uid ? host.core.uid() : ("min_" + Math.random().toString(36).slice(2, 10));
  }
  function esc(s) {
    return host?.core?.esc ? host.core.esc(s) : String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }
  function toast(msg) {
    host?.core?.toast?.(msg);
  }
  function fmtTimeNow() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }
  function fmtDateTimeBR(iso) {
    if (!iso) return "—";
    const s = String(iso);
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) {
      const [dt, tm] = s.split("T");
      const [y, m, d] = dt.split("-");
      return `${d}/${m}/${y} ${tm.slice(0, 5)}`;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const [y, m, d] = s.split("-");
      return `${d}/${m}/${y}`;
    }
    try { return new Date(s).toLocaleString("pt-BR"); } catch { return s; }
  }

  function sanitizeMinuteHtml(rawHtml) {
    if (window.MyPlanUtils?.sanitizeMinuteHtml) {
      return window.MyPlanUtils.sanitizeMinuteHtml(rawHtml);
    }
    return String(rawHtml || "<p><br></p>").trim() || "<p><br></p>";
  }

  function normalizeMinute(raw, cardName = "") {
    const m = raw && typeof raw === "object" ? raw : {};
    const nowIso = new Date().toISOString();
    return {
      id: String(m.id || uid()),
      title: String(m.title || `Ata - ${cardName || "Reunião"}`).trim(),
      meetingDate: String(m.meetingDate || nowIso.slice(0, 16)),
      location: String(m.location || "").trim(),
      participants: Array.isArray(m.participants) ? [...new Set(m.participants.map(p => String(p || "").trim()).filter(Boolean))] : [],
      html: sanitizeMinuteHtml(m.html || "<p><br></p>"),
      createdAt: String(m.createdAt || nowIso),
      updatedAt: String(m.updatedAt || nowIso),
      // A9: versões mais recentes ficam no início (unshift) — manter as 30 primeiras, não as 30 últimas
      versions: Array.isArray(m.versions) ? m.versions.slice(0, 30).map(v => ({
        id: String(v?.id || uid()),
        label: String(v?.label || "Versão salva"),
        savedAt: String(v?.savedAt || nowIso),
        html: sanitizeMinuteHtml(v?.html || "")
      })) : [],
      attachments: Array.isArray(m.attachments) ? m.attachments.filter(a => a && typeof a === "object").map(a => ({ ...a })) : [],
      linkedActions: Array.isArray(m.linkedActions) ? m.linkedActions.filter(a => a && typeof a === "object").map(a => ({ ...a })) : []
    };
  }

  /* v189: anexar imagem, print, PDF ou documento durante a gravação da ata (vai direto para o cartão) */
  let pmAttachInput = null;
  const PM_ATTACH_ACCEPT = "image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.txt,.csv,.rtf";
  const tt = (k, fb, v) => (window.MyPlanI18n?.t ? window.MyPlanI18n.t(k, v, fb) : String(fb).replace(/\{(\w+)\}/g, (m, x) => (v && v[x] !== undefined ? v[x] : m)));
  async function uploadPmFiles(files) {
    const list = [...(files || [])].filter(Boolean);
    if (!list.length) return;
    const gctx = getActiveContext();
    if (!gctx?.card || !gctx?.trip?.id) { toast(tt("minutes.attachNeedCard", "Escolha o cartão da ata para anexar arquivos.")); return; }
    if (!window.FeriasApi?.uploadAttachment) return;
    toast(tt("minutes.attaching", "Anexando {n} arquivo(s) ao cartão...", { n: list.length }));
    let ok = 0;
    const failed = [];
    for (let i = 0; i < list.length; i++) {
      let file = list[i];
      if (!file.name) file = new File([file], `colado-${Date.now()}-${i + 1}.${(String(file.type).split("/")[1] || "png").replace("jpeg", "jpg")}`, { type: file.type });
      try {
        const att = await window.FeriasApi.uploadAttachment(gctx.trip.id, gctx.card.id, file);
        if (att) {
          if (!Array.isArray(gctx.card.attachments)) gctx.card.attachments = [];
          gctx.card.attachments.push(att);
          ok++;
        } else failed.push(file.name);
      } catch { failed.push(file.name); }
    }
    if (ok) { try { await host.core.saveTripRecord(gctx.trip, ""); } catch {} }
    toast(failed.length
      ? tt("ag.r.filesFailed", "Não foi possível anexar: {f}", { f: failed.join(", ") })
      : tt("minutes.attached", "{n} arquivo(s) anexado(s) ao cartão.", { n: ok }));
  }
  function pickPmFiles() {
    if (!pmAttachInput) {
      pmAttachInput = document.createElement("input");
      pmAttachInput.type = "file";
      pmAttachInput.multiple = true;
      pmAttachInput.accept = PM_ATTACH_ACCEPT;
      pmAttachInput.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0";
      pmAttachInput.onchange = () => { const l = [...(pmAttachInput.files || [])]; pmAttachInput.value = ""; uploadPmFiles(l); };
    }
    const bar = document.getElementById("pm-audioBar");
    const parent = bar?.closest("dialog") || document.querySelector("dialog[open]") || document.body;
    if (pmAttachInput.parentNode !== parent) parent.appendChild(pmAttachInput);
    pmAttachInput.click();
  }
  document.addEventListener("paste", ev => {
    const bar = document.getElementById("pm-audioBar");
    if (!bar || bar.hidden || !pmAudioRecorder) return;
    const files = [...(ev.clipboardData?.files || [])];
    if (!files.length) return;
    ev.preventDefault();
    uploadPmFiles(files);
  });

  function getActiveContext() {
    if (!host) return null;
    if (!activeCardId) {
      if (standaloneDraft) {
        return { trip: host.core.getActiveTrip(), data: host.core.getState(), card: null, activity: null, minute: standaloneDraft, isStandalone: true };
      }
      return null;
    }
    const ctx = host.findCardContext(activeCardId);
    if (!ctx) return null;
    const a = ctx.activity;
    if (!Array.isArray(a.minutes)) a.minutes = [];
    const minute = a.minutes.find(m => m.id === activeMinuteId) || null;
    return { ...ctx, card: a, minute, isStandalone: false };
  }

  function populateStandaloneCardLinkUI(filterTxt = "") {
    const sel = $("#pm-linkCardSelect");
    const colSel = $("#pm-newCardCol");
    const cards = host?.getSortedActivities ? host.getSortedActivities() : [];
    const cols = host?.getMergedColumns ? host.getMergedColumns() : [];
    if (sel) {
      const q = String(filterTxt || "").trim().toLowerCase();
      const prev = sel.value || "";
      const filtered = q ? cards.filter(c => String(c.name || "").toLowerCase().includes(q) || String(c.location || "").toLowerCase().includes(q)) : cards;
      sel.innerHTML = `<option value="">— Selecione um cartão existente (${filtered.length}) —</option>`
        + filtered.map(c => `<option value="${esc(c.id)}">${esc(c.name)}${c.columnTitle ? ` (${esc(c.columnTitle)})` : ""}</option>`).join("");
      if (prev && filtered.some(c => c.id === prev)) sel.value = prev;
    }
    if (colSel && !colSel.options.length) {
      colSel.innerHTML = cols.map(c => `<option value="${esc(c.id)}">${esc(c.title)}</option>`).join("");
    }
  }

  function setStandaloneLinkMode(mode) {
    standaloneLinkMode = mode === "new" ? "new" : "existing";
    $("#pm-cardLinkModeSeg")?.querySelectorAll("button").forEach(b => {
      b.classList.toggle("active", b.dataset.pmLinkMode === standaloneLinkMode);
    });
    if ($("#pm-linkExistingWrap")) $("#pm-linkExistingWrap").hidden = standaloneLinkMode !== "existing";
    if ($("#pm-linkNewWrap")) $("#pm-linkNewWrap").hidden = standaloneLinkMode !== "new";
  }

  function ensureStandaloneLinked(explicit = false) {
    if (activeCardId && activeMinuteId) return getActiveContext();
    if (!standaloneDraft || !host) return null;
    // Sincronizar campos atuais no rascunho antes de vincular
    standaloneDraft.title = ($("#pm-title")?.value || "").trim() || "Ata de Reunião";
    standaloneDraft.meetingDate = $("#pm-meetingDate")?.value || "";
    standaloneDraft.location = ($("#pm-location")?.value || "").trim();
    standaloneDraft.html = sanitizeMinuteHtml($("#pm-editor")?.innerHTML || "<p><br></p>");
    standaloneDraft.updatedAt = new Date().toISOString();

    if (standaloneLinkMode === "existing") {
      const pickedId = $("#pm-linkCardSelect")?.value || "";
      if (!pickedId) {
        if (explicit) toast("Selecione um cartão existente ou escolha 'Criar novo cartão' para salvar a ata.");
        return null;
      }
      const ctx = host.findCardContext(pickedId);
      if (!ctx) return null;
      if (ctx.trip?.role === "viewer") {
        if (explicit) toast("Este cartão pertence a um projeto somente visualização.");
        return null;
      }
      if (!Array.isArray(ctx.activity.minutes)) ctx.activity.minutes = [];
      ctx.activity.minutes.unshift(standaloneDraft);
      activeCardId = ctx.activity.id;
      activeTripRef = ctx.trip;
      activeMinuteId = standaloneDraft.id;
      standaloneDraft = null;
      if ($("#pm-cardLinkBox")) $("#pm-cardLinkBox").hidden = true;
      if ($("#pm-topCardBadge")) $("#pm-topCardBadge").textContent = `${ctx.activity.name || "Cartão"}`;
      return getActiveContext();
    }

    // Modo: Criar um novo cartão na lista escolhida
    const trip = host.core.getActiveTrip();
    if (!trip || trip.role === "viewer") {
      if (explicit) toast("Projeto atual é somente para visualização.");
      return null;
    }
    const cols = host.getMergedColumns ? host.getMergedColumns() : [];
    const colId = $("#pm-newCardCol")?.value || cols[0]?.id || "";
    const newCardTitle = ($("#pm-newCardTitle")?.value || "").trim() || standaloneDraft.title || "Novo Cartão";
    const mDateIso = String(standaloneDraft.meetingDate || "").slice(0, 10) || host.core.fmtISO(new Date());
    const newCardId = uid();
    const parts = Array.isArray(standaloneDraft.participants) ? standaloneDraft.participants : [];
    const newCard = {
      id: newCardId,
      name: newCardTitle,
      type: "Reunião",
      columnId: colId,
      start: mDateIso,
      end: mDateIso,
      startTime: String(standaloneDraft.meetingDate || "").slice(11, 16) || "",
      priority: "Média",
      progress: 0,
      location: standaloneDraft.location || "",
      assignee: parts[0] || "",
      assigneesList: parts.map(p => ({ name: p, travels: false })),
      minutes: [standaloneDraft],
      attachments: [],
      subtasks: []
    };
    if (!Array.isArray(trip.data.activities)) trip.data.activities = [];
    trip.data.activities.push(newCard);
    activeCardId = newCardId;
    activeTripRef = trip;
    activeMinuteId = standaloneDraft.id;
    standaloneDraft = null;
    if ($("#pm-cardLinkBox")) $("#pm-cardLinkBox").hidden = true;
    if ($("#pm-topCardBadge")) $("#pm-topCardBadge").textContent = `${newCardTitle}`;
    return getActiveContext();
  }

  function openStandaloneNewMinute() {
    if (!host) return;
    bindEvents();
    const trip = host.core.getActiveTrip();
    if (trip?.role === "viewer") return toast("Projeto compartilhado somente para visualização.");

    activeCardId = "";
    activeTripRef = trip;
    activeMinuteId = "";
    standaloneDraft = normalizeMinute({
      id: uid(),
      title: "Nova Ata de Reunião",
      meetingDate: `${host.core.fmtISO(new Date())}T${fmtTimeNow()}`,
      location: "",
      participants: [],
      html: TEMPLATES.executive()
    }, "Reunião");

    if ($("#pm-topCardBadge")) $("#pm-topCardBadge").textContent = "Nova Ata (vincule a um cartão)";
    if ($("#pm-title")) $("#pm-title").value = standaloneDraft.title;
    if ($("#pm-meetingDate")) $("#pm-meetingDate").value = standaloneDraft.meetingDate.slice(0, 16);
    if ($("#pm-location")) $("#pm-location").value = "";
    if ($("#pm-linkCardSearch")) $("#pm-linkCardSearch").value = "";
    if ($("#pm-newCardTitle")) $("#pm-newCardTitle").value = "";
    if ($("#pm-newCardCol")) $("#pm-newCardCol").innerHTML = "";
    populateStandaloneCardLinkUI("");
    const hasCards = (host.getSortedActivities ? host.getSortedActivities().length : 0) > 0;
    setStandaloneLinkMode(hasCards ? "existing" : "new");
    if ($("#pm-cardLinkBox")) $("#pm-cardLinkBox").hidden = false;
    if ($("#pm-headerBox")) $("#pm-headerBox").open = true;

    populateParticipantsPicker(standaloneDraft);
    renderParticipantsChips(standaloneDraft);
    const ed = $("#pm-editor");
    if (ed) ed.innerHTML = sanitizeMinuteHtml(standaloneDraft.html);
    updateWordCount();
    updateHistoryBadge(standaloneDraft);
    renderMinuteAttachments(standaloneDraft);
    if ($("#pm-saveStatus")) $("#pm-saveStatus").textContent = "Selecione um cartão ou clique em Salvar Ata";
    hideFloatingMenus();

    const dlg = $("#proMinuteEditorModal");
    if (dlg) {
      dlg.classList.remove("is-focus-mode");
      if (!dlg.open) dlg.showModal();
    }
  }

  /* ---------- LISTA DE ATAS DENTRO DO MODAL DE CARTÃO ---------- */
  function renderCardMinutesList(cardId, containerEl) {
    const box = containerEl || $("#pc-minutesList");
    if (!box || !host) return;
    const ctx = cardId ? host.findCardContext(cardId) : null;
    const list = Array.isArray(ctx?.activity?.minutes) ? ctx.activity.minutes : [];
    if (!list.length) {
      const isPers = host.core?.getAppMode?.() === "personal";
      box.innerHTML = isPers
        ? `<div class="muted small">Nenhuma nota registrada neste cartão. Clique em <b>Nova Nota</b> para criar.</div>`
        : `<div class="muted small">Nenhuma ata registrada neste cartão. Clique em <b>Nova Ata de Reunião</b> para criar.</div>`;
      return;
    }
    box.innerHTML = list.map(m => {
      const dt = fmtDateTimeBR(m.meetingDate);
      const upd = fmtDateTimeBR(m.updatedAt);
      const parts = Array.isArray(m.participants) && m.participants.length ? m.participants.slice(0, 3).join(", ") + (m.participants.length > 3 ? ` +${m.participants.length - 3}` : "") : "Sem participantes";
      return `<div class="pro-min-card-row" data-min-id="${esc(m.id)}">
        <div class="pro-min-card-main">
          <button type="button" class="pro-min-title-btn" data-min-open="${esc(m.id)}" title="Abrir editor da ata"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'/><polyline points='14 2 14 8 20 8'/><line x1='16' y1='13' x2='8' y2='13'/><line x1='16' y1='17' x2='8' y2='17'/></svg> ${esc(m.title)}</button>
          <div class="muted small"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='4' width='18' height='18' rx='2'/><path d='M16 2v4'/><path d='M8 2v4'/><path d='M3 10h18'/></svg> ${esc(dt)} · ${esc(parts)} · Atualizada ${esc(upd)}</div>
        </div>
        <div class="pro-min-card-acts">
          <button type="button" class="btn ghost small" data-min-open="${esc(m.id)}" title="Abrir / Editar Ata"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/></svg> Abrir</button>
          <button type="button" class="icon-btn" data-min-dl="${esc(m.id)}" title="Baixar Ata (Word / PDF / PPTX)"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4'/><polyline points='7 10 12 15 17 10'/><line x1='12' y1='15' x2='12' y2='3'/></svg></button>
          <button type="button" class="icon-btn" data-min-dup="${esc(m.id)}" title="Duplicar Ata"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>
          <button type="button" class="icon-btn" data-min-del="${esc(m.id)}" title="Excluir Ata"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>
        </div>
      </div>`;
    }).join("");

    box.querySelectorAll("[data-min-open]").forEach(btn => {
      btn.onclick = () => openMinuteEditor(cardId, btn.dataset.minOpen);
    });
    box.querySelectorAll("[data-min-dl]").forEach(btn => {
      btn.onclick = () => {
        const m = list.find(x => x.id === btn.dataset.minDl);
        if (m) exportMinute(ctx.activity, m, "simple", "docx");
      };
    });
    box.querySelectorAll("[data-min-dup]").forEach(btn => {
      btn.onclick = async () => {
        const orig = list.find(x => x.id === btn.dataset.minDup);
        if (!orig) return;
        const copy = normalizeMinute({
          ...host.core.clone(orig),
          id: uid(),
          title: `${orig.title} (cópia)`,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }, ctx.activity.name);
        ctx.activity.minutes.unshift(copy);
        await host.core.saveTripRecord(ctx.trip, "⧉ Ata duplicada!");
        renderCardMinutesList(cardId, box);
      };
    });
    box.querySelectorAll("[data-min-del]").forEach(btn => {
      btn.onclick = async () => {
        const m = list.find(x => x.id === btn.dataset.minDel);
        if (!m || !confirm(`Excluir a ata "${m.title}"?`)) return;
        ctx.activity.minutes = ctx.activity.minutes.filter(x => x.id !== m.id);
        await host.core.saveTripRecord(ctx.trip, "Ata excluída");
        renderCardMinutesList(cardId, box);
      };
    });
  }

  /* ---------- ABRIR / CRIAR ATA NO EDITOR EM TELA CHEIA ---------- */
  async function createNewMinuteForCard(cardId, preset = null) {
    if (!host) return;
    const ctx = host.findCardContext(cardId);
    if (!ctx) return toast("Salve o cartão primeiro antes de criar uma Ata de Reunião.");
    if (ctx.trip?.role === "viewer") return toast("Projeto compartilhado somente para visualização.");
    const a = ctx.activity;
    if (!Array.isArray(a.minutes)) a.minutes = [];
    const asgs = Array.isArray(a.assigneesList) && a.assigneesList.length
      ? a.assigneesList.map(e => e.name).filter(Boolean)
      : (a.assignee ? [a.assignee] : []);
    const numSuffix = a.minutes.length ? ` #${a.minutes.length + 1}` : "";
    const p = preset && typeof preset === "object" ? preset : {};
    const min = normalizeMinute({
      id: uid(),
      title: String(p.title || "").trim() || `Ata - ${a.name || "Reunião"}${numSuffix}`,
      meetingDate: String(p.meetingDate || "").trim() || `${a.start || host.core.fmtISO(new Date())}T${(a.startTime || "09:00").slice(0, 5)}`,
      location: String(p.location || "").trim() || a.meetingLink || a.location || "",
      participants: asgs,
      html: TEMPLATES.executive()
    }, a.name);
    a.minutes.unshift(min);
    await host.core.saveTripRecord(ctx.trip, "");
    renderCardMinutesList(cardId);
    openMinuteEditor(cardId, min.id);
  }

  function openMinuteEditor(cardId, minuteId) {
    if (!host) return;
    bindEvents();
    const ctx = host.findCardContext(cardId);
    if (!ctx) return toast("Cartão não encontrado.");
    if (!Array.isArray(ctx.activity.minutes)) ctx.activity.minutes = [];
    const min = ctx.activity.minutes.find(m => m.id === minuteId);
    if (!min) return toast("Ata não encontrada.");

    activeCardId = cardId;
    activeTripRef = ctx.trip;
    activeMinuteId = min.id;
    standaloneDraft = null;
    if ($("#pm-cardLinkBox")) $("#pm-cardLinkBox").hidden = true;

    if ($("#pm-topCardBadge")) $("#pm-topCardBadge").textContent = `${ctx.activity.name || "Cartão"}`;
    if ($("#pm-title")) $("#pm-title").value = min.title || "";
    if ($("#pm-meetingDate")) $("#pm-meetingDate").value = String(min.meetingDate || "").slice(0, 16);
    if ($("#pm-location")) $("#pm-location").value = min.location || "";
    populateParticipantsPicker(min);
    renderParticipantsChips(min);

    const ed = $("#pm-editor");
    if (ed) ed.innerHTML = sanitizeMinuteHtml(min.html || "<p><br></p>");
    updateWordCount();
    updateHistoryBadge(min);
    renderMinuteAttachments(min);
    if ($("#pm-saveStatus")) $("#pm-saveStatus").textContent = `Atualizada ${fmtDateTimeBR(min.updatedAt)}`;
    hideFloatingMenus();

    const dlg = $("#proMinuteEditorModal");
    if (dlg) {
      dlg.classList.remove("is-focus-mode");
      if (!dlg.open) dlg.showModal();
    }
  }

  function populateParticipantsPicker(min) {
    const sel = $("#pm-participantPick");
    if (!sel || !host) return;
    const all = host.getAllAssignees ? host.getAllAssignees() : [];
    sel.innerHTML = `<option value="">+ Pessoa do projeto...</option>`
      + all.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join("");
  }

  function renderParticipantsChips(min) {
    const box = $("#pm-participantsChips");
    if (!box) return;
    const list = Array.isArray(min?.participants) ? min.participants : [];
    if (!list.length) {
      box.innerHTML = `<span class="muted small">Nenhum participante adicionado</span>`;
      return;
    }
    box.innerHTML = list.map((p, idx) => `
      <span class="pm-part-chip">
        <span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='8' r='4'/><path d='M4 20c0-3.8 3.6-6 8-6s8 2.2 8 6'/></svg> ${esc(p)}</span>
        <button type="button" data-pm-part-del="${idx}" title="Remover"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
      </span>`).join("");
    box.querySelectorAll("[data-pm-part-del]").forEach(btn => {
      btn.onclick = () => {
        const ctx = getActiveContext();
        if (!ctx?.minute) return;
        ctx.minute.participants.splice(parseInt(btn.dataset.pmPartDel, 10), 1);
        renderParticipantsChips(ctx.minute);
        scheduleAutoSave();
      };
    });
  }

  function updateWordCount() {
    const ed = $("#pm-editor");
    const el = $("#pm-wordCount");
    if (!ed || !el) return;
    const txt = (ed.innerText || "").trim();
    const words = txt ? txt.split(/\s+/).filter(Boolean).length : 0;
    el.textContent = `${words} ${words === 1 ? "palavra" : "palavras"}`;
  }

  function updateHistoryBadge(min) {
    const el = $("#pm-historyCount");
    if (!el) return;
    const n = Array.isArray(min?.versions) ? min.versions.length : 0;
    el.textContent = n ? String(n) : "";
    el.hidden = !n;
  }

  function scheduleAutoSave(immediate = false, explicitFeedback = false) {
    clearTimeout(autoSaveTimer);
    if ($("#pm-saveStatus")) $("#pm-saveStatus").textContent = "Salvando...";
    const run = async () => {
      let ctx = getActiveContext();
      if (ctx?.isStandalone) {
        // No modo +Ata, só vincula automaticamente no auto-save se o usuário já escolheu um cartão existente;
        // se estiver em "Criar novo cartão", vincula ao clicar em "Salvar Ata" (explicitFeedback = true).
        if (standaloneLinkMode === "existing" && $("#pm-linkCardSelect")?.value) {
          ctx = ensureStandaloneLinked(false);
        } else if (explicitFeedback) {
          ctx = ensureStandaloneLinked(true);
        } else {
          if (standaloneDraft) {
            standaloneDraft.title = ($("#pm-title")?.value || "").trim() || "Nova Ata de Reunião";
            standaloneDraft.meetingDate = $("#pm-meetingDate")?.value || "";
            standaloneDraft.location = ($("#pm-location")?.value || "").trim();
            standaloneDraft.html = sanitizeMinuteHtml($("#pm-editor")?.innerHTML || "<p><br></p>");
          }
          if ($("#pm-saveStatus")) $("#pm-saveStatus").textContent = "Rascunho — vincule um cartão ou clique em Salvar Ata";
          return false;
        }
      }
      if (!ctx?.minute || !ctx?.trip) return false;
      ctx.minute.title = ($("#pm-title")?.value || "").trim() || `Ata - ${ctx.card?.name || "Reunião"}`;
      ctx.minute.meetingDate = $("#pm-meetingDate")?.value || "";
      ctx.minute.location = ($("#pm-location")?.value || "").trim();
      ctx.minute.html = sanitizeMinuteHtml($("#pm-editor")?.innerHTML || "<p><br></p>");
      ctx.minute.updatedAt = new Date().toISOString();
      await host.core.saveTripRecord(ctx.trip, "");
      if ($("#pm-saveStatus")) $("#pm-saveStatus").textContent = t("minutes.savedAt", "Salvo às {time}", { time: fmtTimeNow() });
      renderCardMinutesList(activeCardId);
      if (explicitFeedback) {
        const btn = $("#btnPmSave");
        if (btn) {
          btn.classList.add("is-saved");
          btn.textContent = t("minutes.savedBtn", "Ata salva!");
          setTimeout(() => {
            btn.classList.remove("is-saved");
            btn.textContent = t("minutes.saveBtn", "Salvar Ata");
          }, 2200);
        }
        toast(t("minutes.savedToast", "Ata salva com sucesso!"));
      }
      return true;
    };
    if (immediate) return run();
    autoSaveTimer = setTimeout(run, 800);
  }

  function pushVersionSnapshot(minute, label) {
    if (!minute) return;
    if (!Array.isArray(minute.versions)) minute.versions = [];
    const curHtml = sanitizeMinuteHtml($("#pm-editor")?.innerHTML || minute.html || "");
    minute.versions.unshift({
      id: uid(),
      label: label || "Edição manual",
      savedAt: new Date().toISOString(),
      html: curHtml
    });
    if (minute.versions.length > 30) minute.versions = minute.versions.slice(0, 30);
    updateHistoryBadge(minute);
  }

  /* ---------- ANEXOS DEDICADOS DA ATA ---------- */
  function renderMinuteAttachments(min) {
    const box = $("#pm-attachmentsList");
    if (!box) return;
    const list = Array.isArray(min?.attachments) ? min.attachments : [];
    if (!list.length) {
      box.innerHTML = `<span class="muted small">Nenhum documento anexado nesta ata.</span>`;
      return;
    }
    box.innerHTML = list.map((att, idx) => {
      const href = host.resolveDocHref ? host.resolveDocHref(att) : (att.url || "");
      return `<div class="pm-att-chip">
        <span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48'/></svg></span>
        <button type="button" class="pm-att-name" data-pm-att-view="${idx}" title="Visualizar">${esc(att.fileName || "Arquivo")}</button>
        <button type="button" class="icon-btn" data-pm-att-ren="${idx}" title="Renomear"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/></svg></button>
        ${href ? `<a class="icon-btn" href="${esc(href)}" download="${esc(att.fileName || "arquivo")}" target="_blank" rel="noopener" title="Baixar"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4'/><polyline points='7 10 12 15 17 10'/><line x1='12' y1='15' x2='12' y2='3'/></svg></a>` : ""}
        <button type="button" class="icon-btn" data-pm-att-del="${idx}" title="Remover"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
      </div>`;
    }).join("");
    box.querySelectorAll("[data-pm-att-ren]").forEach(b => {
      b.onclick = () => {
        const ctx = getActiveContext();
        if (!ctx?.minute) return;
        const idx = parseInt(b.dataset.pmAttRen, 10);
        const att = ctx.minute.attachments[idx];
        if (!att) return;
        const doRename = async nextName => {
          const cleanNew = String(nextName || "").trim();
          if (!cleanNew || cleanNew === att.fileName) return;
          if (att.id && window.FeriasApi?.renameAttachment) {
            try { await window.FeriasApi.renameAttachment(att.id, cleanNew); } catch (err) {
              toast("" + (err.message || "Falha ao renomear documento."));
              return;
            }
          }
          att.fileName = cleanNew;
          renderMinuteAttachments(ctx.minute);
          scheduleAutoSave(true);
          toast(`Anexo renomeado para "${cleanNew}"`);
        };
        if (host.openRenameAttachment) {
          host.openRenameAttachment({ fileName: att.fileName || "Arquivo", isLink: false, onConfirm: doRename });
        } else if (window.myplanPromptDialog) {
          window.myplanPromptDialog({
            title: "Renomear Anexo",
            label: "Novo nome do arquivo",
            value: att.fileName || "Arquivo",
            submitLabel: "Salvar"
          }).then(next => { if (next) doRename(next); });
        }
      };
    });
    box.querySelectorAll("[data-pm-att-view]").forEach(b => {
      b.onclick = () => {
        const att = list[parseInt(b.dataset.pmAttView, 10)];
        if (att && host.openDocPreview) {
          host.openDocPreview({
            fileName: att.fileName,
            url: host.resolveDocHref ? host.resolveDocHref(att) : (att.url || ""),
            mimeType: att.mimeType || "",
            size: att.size || 0,
            originLabel: `Anexo da Ata`,
            cardId: activeCardId,
            cardName: getActiveContext()?.card?.name || ""
          });
        }
      };
    });
    box.querySelectorAll("[data-pm-att-del]").forEach(b => {
      b.onclick = () => {
        const ctx = getActiveContext();
        if (!ctx?.minute) return;
        const idx = parseInt(b.dataset.pmAttDel, 10);
        const att = ctx.minute.attachments[idx];
        if (!confirm(`Excluir o documento "${att?.fileName || "anexo"}" desta ata?`)) return;
        ctx.minute.attachments.splice(idx, 1);
        renderMinuteAttachments(ctx.minute);
        scheduleAutoSave(true);
      };
    });
  }

  /* ---------- INSERIR IMAGEM NO CORPO DO TEXTO (BOTÃO, PASTE, DRAG) ---------- */
  function isExportableImgSrc(src) {
    const s = String(src || "");
    return s.startsWith("data:image/") || /^(?:https?:\/\/[^/]+)?\/api\/attachments\/[a-zA-Z0-9_]+/.test(s);
  }

  // A2: a imagem vira anexo no servidor e o corpo da ata guarda só a URL (sem base64 no db).
  // Offline/falha de upload: mantém o data URL como fallback para não perder a imagem.
  async function insertImageFileIntoEditor(file) {
    if (!file || !file.type.startsWith("image/")) return;
    const ed = $("#pm-editor");
    if (!ed) return;
    // Salva a seleção atual para reinserir após o upload assíncrono
    const sel = window.getSelection();
    const savedRange = sel && sel.rangeCount && ed.contains(sel.getRangeAt(0).commonAncestorContainer) ? sel.getRangeAt(0).cloneRange() : null;
    let src = "";
    try {
      const ctx = getActiveContext();
      const tripId = ctx?.trip?.id || host.core?.getActiveTrip?.()?.id || "";
      const cardId = ctx?.card?.id || activeCardId || "minute";
      if (tripId && tripId !== "local" && window.FeriasApi?.uploadAttachment && navigator.onLine !== false) {
        const up = await window.FeriasApi.uploadAttachment(tripId, cardId, file);
        if (up?.id && !up.offline) src = `/api/attachments/${encodeURIComponent(up.id)}`;
      }
    } catch (_) { src = ""; }
    if (!src) {
      src = await new Promise((resolve) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result || ""));
        fr.onerror = () => resolve("");
        fr.readAsDataURL(file);
      });
    }
    if (!src) return;
    ed.focus();
    if (savedRange) {
      const s2 = window.getSelection();
      s2.removeAllRanges();
      s2.addRange(savedRange);
    }
    // Q1: legenda vazia com placeholder visual (CSS), nunca gravado como texto real
    const capPh = t("minutes.imgCaptionPh", "Legenda da imagem (clique para editar)");
    const figHtml = `<figure class="pm-img-fig" contenteditable="false"><img src="${esc(src)}" alt="${esc(file.name)}" style="max-width:100%"><figcaption contenteditable="true" class="pm-img-cap" data-ph="${esc(capPh)}"></figcaption></figure><p><br></p>`;
    document.execCommand("insertHTML", false, figHtml);
    scheduleAutoSave();
    toast(t("minutes.imgInserted", "Imagem inserida na ata!"));
  }

  /* ---------- BUBBLE MENU & BOTÃO + NA MARGEM (TRANSFORMAR EM CHECKLIST OU CARTÃO) ---------- */
  function hideFloatingMenus() {
    if ($("#pm-bubbleMenu")) $("#pm-bubbleMenu").hidden = true;
    if ($("#pm-marginPlusBtn")) $("#pm-marginPlusBtn").hidden = true;
  }

  function findEnclosingBlock(node) {
    const ed = $("#pm-editor");
    if (!ed || !node) return null;
    let cur = node.nodeType === 3 ? node.parentElement : node;
    while (cur && cur !== ed) {
      if (["P", "LI", "DIV", "H1", "H2", "H3", "BLOCKQUOTE"].includes(cur.tagName)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  function updateSelectionMenus() {
    const ed = $("#pm-editor");
    const wrap = $("#pm-paperWrap");
    const bubble = $("#pm-bubbleMenu");
    const plusBtn = $("#pm-marginPlusBtn");
    if (!ed || !wrap) return;
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !ed.contains(sel.anchorNode)) {
      if (bubble) bubble.hidden = true;
      return;
    }
    const block = findEnclosingBlock(sel.anchorNode);
    if (block) {
      lastFocusedBlock = block;
      if (plusBtn) {
        const bRect = block.getBoundingClientRect();
        const wRect = wrap.getBoundingClientRect();
        plusBtn.style.top = `${Math.max(8, Math.round(bRect.top - wRect.top + 2))}px`;
        plusBtn.hidden = false;
      }
    }
    const selTxt = sel.toString().trim();
    if (bubble) {
      if (selTxt.length >= 2) {
        const r = sel.getRangeAt(0).getBoundingClientRect();
        const wRect = wrap.getBoundingClientRect();
        bubble.hidden = false;
        const bw = bubble.offsetWidth || 320;
        let left = r.left - wRect.left + (r.width / 2) - (bw / 2);
        left = Math.max(8, Math.min(wRect.width - bw - 8, left));
        const top = Math.max(6, r.top - wRect.top - 42);
        bubble.style.left = `${Math.round(left)}px`;
        bubble.style.top = `${Math.round(top)}px`;
      } else {
        bubble.hidden = true;
      }
    }
  }

  function getActionTextAndBlock() {
    const sel = window.getSelection();
    const selTxt = sel && $("#pm-editor")?.contains(sel.anchorNode) ? sel.toString().trim() : "";
    const block = (sel && sel.rangeCount && findEnclosingBlock(sel.anchorNode)) || lastFocusedBlock;
    const cleanBlockTxt = block
      ? String(block.innerText || "").replace(/✓ No Checklist.*$|Cartão Criado:.*$/gm, "").trim()
      : "";
    return { text: selTxt || cleanBlockTxt, block };
  }

  function appendActionBadgeToBlock(block, kind, label, targetCardId = "") {
    if (!block) return;
    const badge = document.createElement("span");
    badge.className = `pm-action-badge is-${kind}`;
    badge.contentEditable = "false";
    if (targetCardId) badge.dataset.pmOpenCard = targetCardId;
    badge.textContent = label;
    block.appendChild(document.createTextNode(" "));
    block.appendChild(badge);
  }

  async function executeParagraphAction(actionKind) {
    const ctx = getActiveContext();
    if (!ctx?.minute) return;
    const { text, block } = getActionTextAndBlock();
    if (!text) return toast("Selecione um parágrafo ou digite um texto primeiro.");
    if ($("#pm-bubbleMenu")) $("#pm-bubbleMenu").hidden = true;

    if (actionKind === "card-check") {
      if (!Array.isArray(ctx.card.subtasks)) ctx.card.subtasks = [];
      ctx.card.subtasks.push({ id: uid(), text: text.slice(0, 200), done: false });
      ctx.minute.linkedActions.push({ id: uid(), kind: "card-check", text: text.slice(0, 200), createdAt: new Date().toISOString() });
      appendActionBadgeToBlock(block, "card-check", "✓ No Checklist do Cartão");
      scheduleAutoSave(true);
      toast("✓ Enviado para o Checklist deste Cartão!");
      return;
    }

    if (actionKind === "sys-check") {
      const st = host.core.getState();
      if (!Array.isArray(st.checklist)) st.checklist = [];
      st.checklist.push({
        id: uid(),
        cat: ctx.card.name || "Ata de Reunião",
        item: text.slice(0, 200),
        prio: "Média",
        status: "Pendente",
        notes: `Origem: ${ctx.minute.title}`
      });
      ctx.minute.linkedActions.push({ id: uid(), kind: "sys-check", text: text.slice(0, 200), createdAt: new Date().toISOString() });
      appendActionBadgeToBlock(block, "sys-check", "✓ No Checklist Geral");
      scheduleAutoSave(true);
      toast("Enviado para o Checklist Geral do Sistema!");
      return;
    }

    if (actionKind === "new-card") {
      pendingQuickCardText = text;
      pendingQuickCardBlock = block;
      const cols = host.getMergedColumns ? host.getMergedColumns() : [];
      const asgs = host.getAllAssignees ? host.getAllAssignees() : [];
      if ($("#pmqc-title")) $("#pmqc-title").value = text.slice(0, 120);
      if ($("#pmqc-notes")) $("#pmqc-notes").value = `Criado a partir da ata "${ctx.minute.title}" (Cartão: ${ctx.card.name}):\n${text}`;
      if ($("#pmqc-col")) {
        $("#pmqc-col").innerHTML = cols.map(c => `<option value="${esc(c.id)}">${esc(c.title)}</option>`).join("");
        if (ctx.card.columnId) $("#pmqc-col").value = ctx.card.columnId;
      }
      if ($("#pmqc-assignee")) {
        $("#pmqc-assignee").innerHTML = `<option value="">— Sem responsável —</option>`
          + asgs.map(a => `<option value="${esc(a)}">${esc(a)}</option>`).join("");
        if (ctx.card.assignee) $("#pmqc-assignee").value = ctx.card.assignee;
      }
      if ($("#pmqc-due")) $("#pmqc-due").value = ctx.card.end || host.core.fmtISO(new Date());
      $("#proMinuteQuickCardModal")?.showModal();
    }
  }

  /* ---------- GRAVAR ÁUDIO COM IA -> ATA EXECUTIVA COMPLETA ---------- */
  let pmAudioRecorder = null;
  let pmAudioStream = null;
  let pmAudioGuard = null;
  let pmAudioChunks = [];
  let pmAudioTimer = null;
  let pmAudioElapsedSec = 0;
  let pmAudioPaused = false;
  let pmAudioCanceled = false;

  function fmtRecTimer(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function resetPmAudioUI() {
    clearInterval(pmAudioTimer);
    pmAudioTimer = null;
    pmAudioElapsedSec = 0;
    pmAudioPaused = false;
    if (pmAudioStream) {
      try { pmAudioStream.getTracks().forEach(t => t.stop()); } catch {}
      pmAudioStream = null;
    }
    try { pmAudioCleanup?.(); } catch {}
    pmAudioCleanup = null;
    pmAudioRecorder = null;
    pmAudioChunks = [];
    if ($("#pm-audioBar")) $("#pm-audioBar").hidden = true;
    if ($("#pm-audioDot")) $("#pm-audioDot").classList.remove("is-paused");
    if ($("#pm-audioTimer")) $("#pm-audioTimer").textContent = "00:00";
    if ($("#btnPmAudioPause")) $("#btnPmAudioPause").textContent = "Pausar";
    if ($("#btnPmAudioFinish")) {
      $("#btnPmAudioFinish").disabled = false;
      $("#btnPmAudioFinish").textContent = "Concluir e Gerar Ata";
    }
    if ($("#btnPmRecordAudio")) $("#btnPmRecordAudio").disabled = false;
  }

  function cancelPmAudioRecording(silent = false) {
    pmAudioCanceled = true;
    pmAudioGuard?.done();
    pmAudioGuard = null;
    if (pmAudioRecorder && pmAudioRecorder.state !== "inactive") {
      try { pmAudioRecorder.stop(); } catch {}
    }
    resetPmAudioUI();
    if (!silent) toast("Gravação de áudio cancelada.");
  }

  /* v163: grava pela Agenda com o Caderno de Reunião em tela cheia, já ligado a este cartão */
  function startNotebookMeeting() {
    const ctx = getActiveContext();
    if (!ctx?.card || !ctx?.trip?.id) return toast(t("nb.needCard", "Abra a ata dentro de um cartão para gravar com o caderno."));
    if (pmAudioRecorder && pmAudioRecorder.state !== "inactive") return toast(t("rg.busy", "Termine a gravação atual antes de recuperar outra."));
    const title = $("#pm-title")?.value || ctx.minute?.title || "";
    try { scheduleAutoSave(true); } catch {}
    $("#proMinuteEditorModal")?.close();
    const loader = window.MyPlanAgendaLoader?.load;
    if (!loader) return toast(t("nb.loadFail", "Não foi possível abrir o caderno. Verifique a conexão."));
    loader().then(m => {
      if (!m?.startMeeting) return toast(t("nb.loadFail", "Não foi possível abrir o caderno. Verifique a conexão."));
      m.startMeeting({ target: { tripId: ctx.trip.id, cardId: ctx.card.id }, title, notebook: true });
    });
  }

  let pmAudioCleanup = null;
  async function startPmAudioRecording(srcMode) {
    if (pmAudioRecorder && pmAudioRecorder.state !== "inactive") return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      return toast("Seu navegador não suporta gravação de áudio pelo microfone.");
    }
    try {
      pmAudioCanceled = false;
      pmAudioChunks = [];
      pmAudioElapsedSec = 0;
      pmAudioPaused = false;
      // v170: fonte do som — só microfone, só computador ou os dois juntos
      const AS = window.MyPlanAudioSource;
      let srcWarn = "";
      if (AS) {
        const src = await AS.open(srcMode || AS.pref(), { onSystemEnded: msg => toast(msg) });
        pmAudioStream = src.stream;
        pmAudioCleanup = src.cleanup;
        srcWarn = src.warn;
      } else {
        pmAudioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }
      if (srcWarn) setTimeout(() => toast(srcWarn), 400);
      const mimeType = host?.core?.pickSupportedAudioMime?.() || "";
      // v162: qualidade de voz (2 h cabem no limite de envio) e áudio salvo no aparelho durante a gravação
      pmAudioRecorder = window.MyPlanRecGuard?.makeRecorder
        ? window.MyPlanRecGuard.makeRecorder(pmAudioStream, mimeType)
        : (mimeType ? new MediaRecorder(pmAudioStream, { mimeType }) : new MediaRecorder(pmAudioStream));
      pmAudioRecorder.ondataavailable = e => {
        if (e.data && e.data.size > 0) pmAudioChunks.push(e.data);
      };
      pmAudioRecorder.start(1000);
      const gctx = getActiveContext();
      pmAudioGuard = window.MyPlanRecGuard?.attach(pmAudioRecorder, pmAudioStream, {
        source: "minutes", hint: true,
        label: $("#pm-title")?.value || gctx?.minute?.title || "",
        meta: {
          target: gctx?.card && gctx?.trip?.id ? { tripId: gctx.trip.id, cardId: gctx.card.id } : null,
          title: $("#pm-title")?.value || gctx?.minute?.title || ""
        }
      }) || null;
      if ($("#pm-audioBar")) $("#pm-audioBar").hidden = false;
      // v181: tipo de ata lembrado neste aparelho (o mesmo da gravação pela Agenda)
      const detSel = $("#pm-audioDetail");
      if (detSel) {
        try { const v = localStorage.getItem("myplan.minutesDetail"); if (["summary", "standard", "complete"].includes(v)) detSel.value = v; } catch {}
        detSel.onchange = () => { try { localStorage.setItem("myplan.minutesDetail", detSel.value); } catch {} };
      }
      if ($("#pm-audioStatus")) $("#pm-audioStatus").textContent = "Gravando áudio da reunião...";
      if ($("#pm-audioTimer")) $("#pm-audioTimer").textContent = "00:00";
      if ($("#btnPmRecordAudio")) $("#btnPmRecordAudio").disabled = true;
      pmAudioTimer = setInterval(() => {
        if (!pmAudioPaused) {
          pmAudioElapsedSec++;
          if ($("#pm-audioTimer")) $("#pm-audioTimer").textContent = fmtRecTimer(pmAudioElapsedSec);
        }
      }, 1000);
    } catch (err) {
      resetPmAudioUI();
      toast(err?.code ? String(err.message) : t("minutes.micFail", "Não foi possível acessar o microfone: {msg}", { msg: err?.message || err }));
    }
  }

  function togglePausePmAudio() {
    if (!pmAudioRecorder) return;
    try {
      if (pmAudioRecorder.state === "recording") {
        pmAudioRecorder.pause();
        pmAudioPaused = true;
        if ($("#btnPmAudioPause")) $("#btnPmAudioPause").textContent = "Retomar";
        if ($("#pm-audioStatus")) $("#pm-audioStatus").textContent = "Gravação pausada";
        if ($("#pm-audioDot")) $("#pm-audioDot").classList.add("is-paused");
      } else if (pmAudioRecorder.state === "paused") {
        pmAudioRecorder.resume();
        pmAudioPaused = false;
        if ($("#btnPmAudioPause")) $("#btnPmAudioPause").textContent = "Pausar";
        if ($("#pm-audioStatus")) $("#pm-audioStatus").textContent = "Gravando áudio da reunião...";
        if ($("#pm-audioDot")) $("#pm-audioDot").classList.remove("is-paused");
      }
    } catch {}
  }


  /* v169: a ata falada também preenche Descrição / Escopo / Pauta do cartão com o resumo detalhado */
  function minuteHtmlToText(html) {
    const box = document.createElement("div");
    box.innerHTML = sanitizeMinuteHtml(String(html || ""));
    const out = [];
    const txt = el => String(el.textContent || "").replace(/\s+/g, " ").trim();
    const walk = node => {
      for (const el of node.children) {
        const tag = el.tagName.toLowerCase();
        if (/^h[1-6]$/.test(tag)) { const v = txt(el); if (v) out.push("", v.toUpperCase()); }
        else if (tag === "li") { const v = txt(el); if (v) out.push("• " + v); }
        else if (tag === "tr") { const cells = [...el.children].map(txt).filter(Boolean); if (cells.length && el.parentElement?.tagName.toLowerCase() !== "thead") out.push("• " + cells.join(" — ")); }
        else if (tag === "p" || tag === "blockquote") { const v = txt(el); if (v) out.push(v); }
        else walk(el);
      }
    };
    walk(box);
    return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  function mergeMeetingIntoCardNotes(card, text, when) {
    const body = String(text || "").trim();
    if (!card || !body) return false;
    const head = t("minutes.cardNotesHead", "Resumo da reunião de {d}", { d: when || new Date().toLocaleString() });
    const cur = String(card.notes || "").trim();
    if (cur.includes(body.slice(0, 160))) return false;
    card.notes = cur ? `${cur}\n\n${head}\n${body}` : `${head}\n${body}`;
    // cartão aberto na tela: o campo do formulário recebe o mesmo texto, para o Salvar do cartão não apagar o resumo
    const openId = String(window.MyPlanAgendaHost?.context?.()?.cardId || "");
    if (openId && openId === String(card.id)) {
      const pro = document.getElementById("proCardModal");
      const per = document.getElementById("modal");
      const ta = pro?.open ? document.getElementById("pc-notes") : per?.open ? document.getElementById("f-notes") : null;
      if (ta) { ta.value = card.notes; ta.dispatchEvent(new Event("input", { bubbles: true })); }
    }
    return true;
  }

  async function finishPmAudioAndGenerate() {
    // v162: se o celular interrompeu a gravação, o recorder já parou — o áudio captado ainda é aproveitado
    if (!pmAudioRecorder) return;
    const guard = pmAudioGuard;
    pmAudioGuard = null;
    const finishBtn = $("#btnPmAudioFinish");
    const statusEl = $("#pm-audioStatus");
    if (finishBtn) { finishBtn.disabled = true; finishBtn.textContent = "Gerando Ata com IA..."; }
    if (statusEl) statusEl.textContent = "Transcrevendo e redigindo Ata Executiva com Gemini...";
    clearInterval(pmAudioTimer);
    pmAudioTimer = null;

    const mime = pmAudioRecorder.mimeType || "audio/webm";
    const blob = await new Promise(resolve => {
      if (pmAudioRecorder.state === "inactive") return resolve(new Blob(pmAudioChunks, { type: mime }));
      pmAudioRecorder.onstop = () => resolve(new Blob(pmAudioChunks, { type: mime }));
      try { pmAudioRecorder.stop(); } catch { resolve(new Blob(pmAudioChunks, { type: mime })); }
    });
    if (pmAudioStream) {
      try { pmAudioStream.getTracks().forEach(t => t.stop()); } catch {}
      pmAudioStream = null;
    }
    if (pmAudioCanceled || !blob.size) {
      guard?.done();
      resetPmAudioUI();
      return;
    }
    let audioUsed = false;
    let netLost = false;
    // v175: sem internet, a gravação fica inteira no aparelho e vira ata sozinha quando a conexão voltar
    const netErr = e => (navigator.onLine === false) || e?.name === "AbortError"
      || /failed to fetch|networkerror|network error|load failed|timeout|tempo limite|offline/i.test(String(e?.message || e || ""));

    try {
      if (navigator.onLine === false) throw new Error("offline");
      // v179: áudio grande (reunião longa) sobe em partes e a IA usa o envio de arquivos grandes
      const big = blob.size > 7 * 1024 * 1024 && window.FeriasApi.uploadMedia;
      const audioIn = big
        ? { uploadId: await window.FeriasApi.uploadMedia(blob, { fileName: "reuniao", mimeType: mime }) }
        : { audio: { dataBase64: await new Promise((resolve, reject) => {
            const rd = new FileReader();
            rd.onload = () => resolve(String(rd.result || ""));
            rd.onerror = reject;
            rd.readAsDataURL(blob);
          }), mimeType: mime } };
      const ctx = getActiveContext();
      const detail = $("#pm-audioDetail")?.value || "standard";
      if (detail === "complete" && statusEl) statusEl.textContent = t("minutes.detail.completeWorking", "Ata super completa: a IA ouve a reunião inteira e escreve cada parte em detalhes… pode levar de 5 a 15 minutos. Pode continuar usando o app.");
      const res = await window.FeriasApi.aiAudioToMinutes({
        ...audioIn,
        cardName: ctx?.card?.name || "",
        title: $("#pm-title")?.value || ctx?.minute?.title || "",
        meetingDate: $("#pm-meetingDate")?.value || "",
        participants: ctx?.minute?.participants || [],
        // v181: tipo de ata escolhido (reduzida, média ou super completa) e duração para dividir em trechos
        detail,
        durationSec: pmAudioElapsedSec || 0
      });
      if (applyAudioMinuteResult(res, ctx, $("#pm-audioInsertMode")?.value || "replace")) audioUsed = true;
    } catch (err) {
      if (netErr(err)) {
        netLost = true;
        toast(t("minutes.offlineKept", "Sem internet: a gravação ficou guardada neste aparelho. A ata será gerada sozinha quando a internet voltar."));
      } else toast("" + (err.message || t("minutes.audioErr", "Falha ao gerar ata a partir do áudio.")));
    } finally {
      resetPmAudioUI();
      // a gravação só sai do aparelho depois de virar ata; se falhou, fica para tentar de novo
      if (guard) {
        if (audioUsed) guard.done();
        else if (netLost) { guard.setMeta({ offline: true, title: $("#pm-title")?.value || "" }); guard.keep(); }
        else { guard.keep(); setTimeout(() => window.MyPlanRecGuard?.offer(), 3000); }
      }
    }
  }

  /* aplica no editor a ata que a IA escreveu a partir de um áudio (gravação ao vivo ou arquivo) */
  function applyAudioMinuteResult(res, ctx, insertMode) {
    if (res?.partsFailed) toast(t("minutes.detail.partsFailed", "{n} trecho(s) da reunião não puderam ser detalhados; estão marcados na ata. Gere de novo para completar.", { n: res.partsFailed }));
    const ed = $("#pm-editor");
    if (!res || !res.html || !ed) return false;
    const existingText = (ed.innerText || "").trim();
    if (existingText && ctx?.minute) pushVersionSnapshot(ctx.minute, "Antes da Ata por Áudio (IA)");
    const cleanHtml = sanitizeMinuteHtml(res.html);
    if (insertMode === "append" && existingText) ed.innerHTML = sanitizeMinuteHtml(`${ed.innerHTML}<hr>${cleanHtml}`);
    else ed.innerHTML = cleanHtml;
    const titleInp = $("#pm-title");
    if (titleInp && res.title) {
      const curT = titleInp.value.trim();
      if (!curT || /^Nova Ata/i.test(curT) || /^Ata - /i.test(curT)) titleInp.value = res.title;
    }
    if (ctx?.minute) pushVersionSnapshot(ctx.minute, t("minutes.verAudio", "Ata gerada por Áudio (IA)"));
    if (ctx?.card) {
      const md = $("#pm-meetingDate")?.value || "";
      const when = md ? new Date(md).toLocaleString(undefined, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
      mergeMeetingIntoCardNotes(ctx.card, String(res.details || "").trim() || minuteHtmlToText(res.html), when);
    }
    updateWordCount();
    scheduleAutoSave(true);
    toast(`${res.summary || t("minutes.audioOk", "Ata Executiva gerada com sucesso a partir do áudio!")}`);
    return true;
  }

  /* ---------- v202: GERAR ATA A PARTIR DE ARQUIVOS (áudio, PowerPoint, PDF, Word, Excel, TXT, anotações, fotos) ---------- */
  const SRC_ACCEPT = "audio/*,.mp3,.m4a,.wav,.ogg,.oga,.opus,.webm,.aac,.flac,.amr,.wma,.pdf,.docx,.pptx,.xlsx,.txt,.md,.csv,.rtf,.json,.html,image/*";
  const AUDIO_EXT_MIME = { mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", webm: "audio/webm", aac: "audio/aac", flac: "audio/flac", amr: "audio/amr", wma: "audio/x-ms-wma" };
  const DOC_EXT_MIME = {
    pdf: "application/pdf", txt: "text/plain", md: "text/markdown", csv: "text/csv", json: "application/json", html: "text/html", rtf: "text/plain",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", heic: "image/heic"
  };
  const OLD_OFFICE = /\.(doc|ppt|xls|pps|odt|odp|ods)$/i;
  const DOCS_MAX_BYTES = 20 * 1024 * 1024; // documentos vão junto com o pedido para a IA
  const DOCS_MAX_COUNT = 10;
  const DETAILS = ["summary", "standard", "complete"];
  const extOf = f => String(f?.name || "").toLowerCase().split(".").pop();
  const audioMimeOf = f => {
    const ty = String(f?.type || "").toLowerCase();
    if (/^audio\//.test(ty)) return ty;
    if (/^video\//.test(ty) && !DOC_EXT_MIME[extOf(f)]) return ty.replace("video/", "audio/");
    return AUDIO_EXT_MIME[extOf(f)] || "";
  };
  const isAudioFile = f => Boolean(f && f.size && audioMimeOf(f));
  const docMimeOf = f => DOC_EXT_MIME[extOf(f)] || (/^(image|text)\//.test(String(f?.type || "")) ? f.type : "");
  const isDocFile = f => Boolean(f && f.size && !isAudioFile(f) && docMimeOf(f));
  function savedDetail() {
    try { const v = localStorage.getItem("myplan.minutesDetail"); return DETAILS.includes(v) ? v : "standard"; } catch { return "standard"; }
  }
  function audioDurationSec(file) {
    return new Promise(resolve => {
      let url = "";
      const done = v => { try { if (url) URL.revokeObjectURL(url); } catch {} resolve(v); };
      try {
        const el = document.createElement("audio");
        el.preload = "metadata";
        const timer = setTimeout(() => done(0), 8000);
        el.onloadedmetadata = () => {
          if (el.duration === Infinity) { // webm sem duração gravada: força o navegador a calcular
            el.currentTime = 1e7;
            el.ontimeupdate = () => { el.ontimeupdate = null; clearTimeout(timer); done(Number.isFinite(el.duration) ? Math.round(el.duration) : 0); };
            return;
          }
          clearTimeout(timer);
          done(Number.isFinite(el.duration) ? Math.round(el.duration) : 0);
        };
        el.onerror = () => { clearTimeout(timer); done(0); };
        url = URL.createObjectURL(file);
        el.src = url;
      } catch { done(0); }
    });
  }
  const fileToDataUrl = f => new Promise((resolve, reject) => { const rd = new FileReader(); rd.onload = () => resolve(String(rd.result || "")); rd.onerror = reject; rd.readAsDataURL(f); });
  const ICO_UP = "<svg class='mp-ico' viewBox='0 0 24 24' width='16' height='16' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4'/><polyline points='17 8 12 3 7 8'/><line x1='12' y1='3' x2='12' y2='15'/></svg>";
  const ICO_FILES = "<svg class='mp-ico' viewBox='0 0 24 24' width='22' height='22' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z'/><path d='M14 2v5h6'/><path d='M8 13v3'/><path d='M11 11v7'/><path d='M14 14v2'/></svg>";
  const ICO_WAVE = "<svg class='mp-ico' viewBox='0 0 24 24' width='15' height='15' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M2 10v3'/><path d='M6 6v11'/><path d='M10 3v18'/><path d='M14 8v7'/><path d='M18 5v13'/><path d='M22 10v3'/></svg>";
  const ICO_DOC = "<svg class='mp-ico' viewBox='0 0 24 24' width='15' height='15' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'/><polyline points='14 2 14 8 20 8'/><line x1='16' y1='13' x2='8' y2='13'/><line x1='16' y1='17' x2='8' y2='17'/></svg>";
  const ICO_X = "<svg class='mp-ico' viewBox='0 0 24 24' width='16' height='16' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M18 6 6 18'/><path d='m6 6 12 12'/></svg>";
  const fmtSize = n => n >= 1073741824 ? `${(n / 1073741824).toFixed(1)} GB` : n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

  /**
   * Janela "Gerar ata a partir de arquivos": um áudio e/ou documentos, anotações coladas e o tipo de ata.
   * Resolve com { audio, docs, notes, detail, insertMode } ou null (cancelado).
   */
  function askMinuteSources({ files = [], hasText = false } = {}) {
    return new Promise(resolve => {
      const dlg = document.createElement("dialog");
      dlg.className = "pm-afd";
      dlg.setAttribute("aria-labelledby", "pmAfdTitle");
      const cur = savedDetail();
      const opt = (v, name, desc) => `<label class="pm-afd-opt"><input type="radio" name="pmAfdDetail" value="${v}" ${v === cur ? "checked" : ""}><span><b>${esc(name)}</b><small>${esc(desc)}</small></span></label>`;
      dlg.innerHTML = `<form method="dialog" class="pm-afd-box">
        <header class="pm-afd-head"><h3 id="pmAfdTitle">${ICO_UP} <span>${esc(t("minutes.af.title", "Gerar ata a partir de arquivos"))}</span></h3>
          <button type="button" class="icon-btn" data-afd-x aria-label="${esc(t("minutes.af.cancel", "Cancelar"))}">${ICO_X}</button></header>
        <p class="muted small">${esc(t("minutes.af.lead", "Envie o áudio da reunião e/ou o material dela: apresentação (PowerPoint), PDF, Word, Excel, TXT ou foto das anotações. A IA lê tudo, escreve a ata e os arquivos ficam anexados ao cartão."))}</p>
        <label class="pm-afd-drop" data-afd-drop>
          <input type="file" multiple accept="${SRC_ACCEPT}" data-afd-file>
          <span class="pm-afd-drop-ico">${ICO_FILES}</span>
          <span class="pm-afd-fname">${esc(t("minutes.af.pick", "Clique para escolher os arquivos ou arraste-os para cá"))}</span>
          <small class="muted">${esc(t("minutes.af.types", "Áudio (mp3, m4a, wav, ogg, webm…), .pptx, .pdf, .docx, .xlsx, .txt, imagens"))}</small>
        </label>
        <ul class="pm-afd-list" data-afd-list hidden></ul>
        <label class="pm-afd-notes"><span>${esc(t("minutes.af.notes", "Anotações (opcional)"))}</span>
          <textarea rows="3" maxlength="200000" data-afd-notes placeholder="${esc(t("minutes.af.notesPh", "Cole aqui anotações, a pauta ou a transcrição da reunião…"))}"></textarea></label>
        <fieldset class="pm-afd-detail"><legend>${esc(t("minutes.detail.label", "Tipo de ata"))}</legend>
          ${opt("summary", t("minutes.af.sumName", "Reduzida"), t("minutes.af.sumDesc", "Cerca de 1 página: resumo, decisões e próximos passos. Fica pronta em cerca de 1 minuto."))}
          ${opt("standard", t("minutes.af.stdName", "Média"), t("minutes.af.stdDesc", "Resumo executivo, assuntos tratados, decisões e tabela de ações com responsáveis e prazos. De 1 a 3 minutos."))}
          ${opt("complete", t("minutes.af.cplName", "Super completa"), t("minutes.af.cplDesc", "Tudo o que foi dito e apresentado, assunto por assunto, com nomes, números e citações — sem limite de páginas (reuniões longas passam de 100 páginas). De 5 a 15 minutos."))}
        </fieldset>
        ${hasText ? `<label class="pm-afd-ins"><span>${esc(t("minutes.af.insert", "A ata já tem texto:"))}</span><select data-afd-ins>
          <option value="replace">${esc(t("minutes.af.replace", "Substituir (a versão atual fica no Histórico)"))}</option>
          <option value="append">${esc(t("minutes.af.append", "Adicionar ao final do texto"))}</option></select></label>` : ""}
        <footer class="pm-afd-foot">
          <button type="button" class="btn ghost" data-afd-x>${esc(t("minutes.af.cancel", "Cancelar"))}</button>
          <button type="button" class="btn primary" data-afd-go disabled>${esc(t("minutes.af.go", "Gerar ata"))}</button>
        </footer>
      </form>`;
      (document.querySelector("dialog[open]") || document.body).appendChild(dlg);
      let audio = null;
      let docs = [];
      const listEl = dlg.querySelector("[data-afd-list]");
      const notesEl = dlg.querySelector("[data-afd-notes]");
      const go = dlg.querySelector("[data-afd-go]");
      const refresh = () => {
        const items = [...(audio ? [audio] : []), ...docs];
        listEl.hidden = !items.length;
        listEl.innerHTML = items.map((f, i) => `<li><span class="pm-afd-ic">${f === audio ? ICO_WAVE : ICO_DOC}</span><span class="pm-afd-nm">${esc(f.name)}</span><small>${esc(fmtSize(f.size))}</small><button type="button" class="icon-btn" data-afd-rm="${i}" aria-label="${esc(t("minutes.af.remove", "Remover"))}">${ICO_X}</button></li>`).join("");
        listEl.querySelectorAll("[data-afd-rm]").forEach(b => {
          b.onclick = () => { const f = items[Number(b.dataset.afdRm)]; if (f === audio) audio = null; else docs = docs.filter(d => d !== f); refresh(); };
        });
        dlg.querySelector("[data-afd-drop]").classList.toggle("has-file", items.length > 0);
        go.disabled = !items.length && !notesEl.value.trim();
      };
      const add = list => {
        const bad = [];
        [...(list || [])].forEach(f => {
          if (!f || !f.size) return;
          if (isAudioFile(f)) {
            if (audio) toast(t("minutes.af.oneAudio", "Use um áudio por ata. O áudio anterior foi trocado por \"{n}\".", { n: f.name }));
            audio = f;
          } else if (OLD_OFFICE.test(f.name || "")) {
            toast(t("minutes.af.oldOffice", "\"{n}\" está no formato antigo do Office. Salve como .docx, .pptx, .xlsx ou PDF e envie de novo.", { n: f.name }));
          } else if (isDocFile(f)) {
            if (docs.length >= DOCS_MAX_COUNT) { toast(t("minutes.af.tooMany", "Até {n} documentos por ata.", { n: DOCS_MAX_COUNT })); return; }
            const total = docs.reduce((s, d) => s + d.size, 0) + f.size;
            if (total > DOCS_MAX_BYTES) { toast(t("minutes.af.docsBig", "Os documentos passam de {n} MB juntos. Envie menos arquivos ou um PDF menor.", { n: Math.round(DOCS_MAX_BYTES / 1048576) })); return; }
            if (!docs.some(d => d.name === f.name && d.size === f.size)) docs.push(f);
          } else bad.push(f.name);
        });
        if (bad.length) toast(t("minutes.af.unsupported", "Formato não aceito: {f}", { f: bad.join(", ") }));
        refresh();
      };
      const finish = val => { try { dlg.close(); } catch {} dlg.remove(); resolve(val); };
      dlg.querySelector("[data-afd-file]").onchange = e => { add(e.target.files); e.target.value = ""; };
      notesEl.oninput = refresh;
      const drop = dlg.querySelector("[data-afd-drop]");
      drop.ondragover = e => { e.preventDefault(); drop.classList.add("is-over"); };
      drop.ondragleave = () => drop.classList.remove("is-over");
      drop.ondrop = e => { e.preventDefault(); drop.classList.remove("is-over"); add(e.dataTransfer?.files); };
      dlg.querySelectorAll("[data-afd-x]").forEach(b => { b.onclick = () => finish(null); });
      dlg.addEventListener("cancel", e => { e.preventDefault(); finish(null); });
      go.onclick = () => {
        const notes = notesEl.value.trim();
        if (!audio && !docs.length && !notes) return;
        const detail = dlg.querySelector("input[name=pmAfdDetail]:checked")?.value || "standard";
        try { localStorage.setItem("myplan.minutesDetail", detail); } catch {}
        finish({ audio, docs, notes, detail, insertMode: dlg.querySelector("[data-afd-ins]")?.value || "replace" });
      };
      add(files);
      dlg.showModal();
    });
  }

  let sourcesBusy = false;
  function setSourcesBusy(msg) {
    const modal = $("#proMinuteEditorModal");
    let bar = $("#pm-afBusy");
    if (!msg) { if (bar) bar.hidden = true; if ($("#btnPmAudioFile")) $("#btnPmAudioFile").disabled = false; return; }
    if (!bar && modal) {
      bar = document.createElement("div");
      bar.id = "pm-afBusy";
      bar.className = "pm-af-busy";
      bar.setAttribute("role", "status");
      bar.innerHTML = `<span class="pm-af-spin" aria-hidden="true"></span><span data-af-msg></span>`;
      const anchor = $("#pm-audioBar");
      if (anchor) anchor.after(bar); else modal.prepend(bar);
    }
    if (bar) { bar.hidden = false; bar.querySelector("[data-af-msg]").textContent = msg; }
    if ($("#btnPmAudioFile")) $("#btnPmAudioFile").disabled = true;
  }

  /* documentos e anotações vão junto com o pedido; o áudio sobe antes em partes (serve para qualquer tamanho) */
  async function sourcesPayload({ audio = null, docs = [], notes = "" }, busy) {
    const out = {};
    if (docs.length || String(notes || "").trim()) {
      busy(t("minutes.af.readingDocs", "Lendo os documentos…"));
      const sources = [];
      for (const f of docs) sources.push({ name: f.name, mimeType: docMimeOf(f), dataBase64: await fileToDataUrl(f) });
      if (String(notes || "").trim()) sources.push({ kind: "text", name: t("minutes.af.notes", "Anotações (opcional)"), text: String(notes).trim() });
      out.sources = sources;
    }
    if (audio) {
      busy(t("minutes.af.reading", "Lendo o arquivo de áudio…"));
      out.durationSec = await audioDurationSec(audio);
      let lastPct = -1;
      out.uploadId = await window.FeriasApi.uploadMedia(audio, {
        fileName: audio.name || "reuniao", mimeType: audioMimeOf(audio),
        onProgress: f => { const pc = Math.floor(f * 100); if (pc !== lastPct) { lastPct = pc; busy(t("ag.r.uploading", "Enviando o áudio para o servidor… {p}%", { p: pc })); } }
      });
    }
    return out;
  }

  /* Modo Pessoal: a ata é título + texto. Preenche a janela "Nova Ata / Nota" a partir de arquivos. */
  async function personalMinuteFromFiles() {
    const bodyEl = document.getElementById("pmin-body");
    const titleEl = document.getElementById("pmin-title");
    const btn = document.getElementById("btnPminFromFiles");
    const stat = document.getElementById("pmin-afStatus");
    if (!bodyEl || sourcesBusy) return;
    const pick = await askMinuteSources({ hasText: bodyEl.value.trim().length > 400 });
    if (!pick) return;
    if (navigator.onLine === false) return toast(t("ag.r.fileOffline", "Sem internet agora. Envie o arquivo quando a conexão voltar."));
    sourcesBusy = true;
    const busy = msg => { if (stat) { stat.hidden = !msg; stat.textContent = msg || ""; } if (btn) btn.disabled = Boolean(msg); };
    try {
      const payload = { cardName: document.getElementById("f-name")?.value || "", title: titleEl?.value || "", detail: pick.detail };
      Object.assign(payload, await sourcesPayload(pick, busy));
      busy(pick.detail === "complete"
        ? t("minutes.af.workingComplete", "Ata super completa: a IA lê todo o material e escreve cada parte em detalhes… pode levar de 5 a 15 minutos. Pode continuar usando o app.")
        : t("minutes.af.working", "A IA está lendo o material e escrevendo a ata…"));
      const res = await window.FeriasApi.aiAudioToMinutes(payload);
      if (Array.isArray(res?.skippedSources) && res.skippedSources.length) toast(t("minutes.af.skipped", "Não foi possível ler: {f}", { f: res.skippedSources.join(", ") }));
      const text = minuteHtmlToText(res?.html || "");
      if (!text) throw new Error(t("minutes.audioErr", "Falha ao gerar ata a partir do áudio."));
      bodyEl.value = pick.insertMode === "append" && bodyEl.value.trim() ? `${bodyEl.value.trim()}\n\n${text}` : text;
      bodyEl.dispatchEvent(new Event("input", { bubbles: true }));
      if (titleEl && res.title && (!titleEl.value.trim() || /^Ata - /i.test(titleEl.value))) titleEl.value = res.title;
      toast(res.summary || t("minutes.audioOk", "Ata Executiva gerada com sucesso a partir do áudio!"));
    } catch (err) {
      toast(String(err?.message || t("minutes.audioErr", "Falha ao gerar ata a partir do áudio.")));
    } finally {
      sourcesBusy = false;
      busy("");
    }
  }

  /** gera a ata no editor aberto a partir de áudio e/ou documentos e anotações */
  async function generateFromSources({ audio = null, docs = [], notes = "", detail = "standard", insertMode = "replace" } = {}) {
    const ctx = getActiveContext();
    if (!ctx?.minute) return toast(t("minutes.af.noMinute", "Abra uma ata para gerar a partir de arquivos."));
    if (sourcesBusy) return toast(t("minutes.af.busy", "Já existe uma ata sendo gerada a partir de arquivos. Aguarde terminar."));
    if (!audio && !docs.length && !String(notes || "").trim()) return;
    if (navigator.onLine === false) return toast(t("ag.r.fileOffline", "Sem internet agora. Envie o arquivo quando a conexão voltar."));
    if (!window.FeriasApi?.aiAudioToMinutes || (audio && !window.FeriasApi?.uploadMedia)) return toast(t("minutes.audioErr", "Falha ao gerar ata a partir do áudio."));
    sourcesBusy = true;
    const workingMsg = detail === "complete"
      ? t("minutes.af.workingComplete", "Ata super completa: a IA lê todo o material e escreve cada parte em detalhes… pode levar de 5 a 15 minutos. Pode continuar usando o app.")
      : t("minutes.af.working", "A IA está lendo o material e escrevendo a ata…");
    const canAttach = Boolean(ctx.card && ctx.trip?.id && ctx.trip.id !== "local");
    try {
      const payload = {
        cardName: ctx.card?.name || "",
        title: $("#pm-title")?.value || ctx.minute?.title || "",
        meetingDate: $("#pm-meetingDate")?.value || "",
        participants: ctx.minute?.participants || [],
        detail
      };
      Object.assign(payload, await sourcesPayload({ audio, docs, notes }, setSourcesBusy));
      if (audio) {
        // o áudio fica anexado ao cartão (o mesmo envio serve para a IA)
        if (canAttach && window.FeriasApi.attachUpload) {
          try {
            const att = await window.FeriasApi.attachUpload(payload.uploadId, ctx.trip.id, ctx.card.id, audio.name || "reuniao", { keep: true });
            if (att) { if (!Array.isArray(ctx.card.attachments)) ctx.card.attachments = []; ctx.card.attachments.push(att); }
          } catch (err) { toast(String(err?.message || t("minutes.af.attachFail", "Um arquivo não pôde ser anexado ao cartão, mas a ata será gerada."))); }
        }
      }
      setSourcesBusy(workingMsg);
      const res = await window.FeriasApi.aiAudioToMinutes(payload);
      if (Array.isArray(res?.skippedSources) && res.skippedSources.length) toast(t("minutes.af.skipped", "Não foi possível ler: {f}", { f: res.skippedSources.join(", ") }));
      // a pessoa pode ter trocado de ata enquanto a IA trabalhava
      const now = getActiveContext();
      const dlg = $("#proMinuteEditorModal");
      if (!now || now.minute !== ctx.minute || !dlg?.open) await saveResultIntoMinute(ctx, res, insertMode);
      else applyAudioMinuteResult(res, ctx, insertMode);
      // os documentos da reunião também ficam anexados ao cartão
      if (canAttach && docs.length && window.FeriasApi.uploadAttachment) {
        let attached = 0;
        for (const f of docs) {
          try { const att = await window.FeriasApi.uploadAttachment(ctx.trip.id, ctx.card.id, f); if (att) { if (!Array.isArray(ctx.card.attachments)) ctx.card.attachments = []; ctx.card.attachments.push(att); attached++; } } catch {}
        }
        if (attached) { try { await host.core.saveTripRecord(ctx.trip, ""); } catch {} }
      }
    } catch (err) {
      toast(String(err?.message || t("minutes.audioErr", "Falha ao gerar ata a partir do áudio.")));
    } finally {
      sourcesBusy = false;
      setSourcesBusy("");
    }
  }
  /* editor fechado (ou outra ata aberta) quando a IA terminou: grava direto na ata certa */
  async function saveResultIntoMinute(ctx, res, insertMode) {
    if (!res?.html || !ctx?.minute) return;
    const m = ctx.minute;
    const clean = sanitizeMinuteHtml(res.html);
    pushVersionSnapshot(m, "Antes da Ata por Áudio (IA)");
    m.html = insertMode === "append" && String(m.html || "").replace(/<[^>]+>/g, "").trim() ? sanitizeMinuteHtml(`${m.html}<hr>${clean}`) : clean;
    if (res.title && (/^Nova Ata/i.test(m.title || "") || /^Ata - /i.test(m.title || "") || !m.title)) m.title = res.title;
    m.updatedAt = new Date().toISOString();
    if (ctx.card) mergeMeetingIntoCardNotes(ctx.card, String(res.details || "").trim() || minuteHtmlToText(res.html), "");
    if (ctx.trip && !ctx.isStandalone) { try { await host.core.saveTripRecord(ctx.trip, ""); } catch {} }
    if (ctx.card) renderCardMinutesList(ctx.card.id);
    toast(t("minutes.af.readyClosed", "A ata \"{t}\" foi gerada e salva.", { t: m.title || "" }));
  }
  /** botão do editor: escolhe os arquivos e o tipo de ata e gera */
  async function openSourcesFlow(files = []) {
    if (!getActiveContext()?.minute) return toast(t("minutes.af.noMinute", "Abra uma ata para gerar a partir de arquivos."));
    if (pmAudioRecorder && pmAudioRecorder.state !== "inactive") return toast(t("minutes.af.recording", "Termine a gravação atual antes de enviar um arquivo."));
    const hasText = Boolean(($("#pm-editor")?.innerText || "").replace(/\s+/g, " ").trim().length > 400);
    const pick = await askMinuteSources({ files, hasText });
    if (pick) generateFromSources(pick);
  }
  /**
   * Entrada única usada pelo cartão (Nova ata a partir de arquivos), pelo topo e pela Ziza:
   * cria a ata no cartão indicado (ou abre uma ata avulsa) e gera a partir dos arquivos.
   * Com { detail } já definido e arquivos dados, pula a janela de escolha.
   */
  async function minuteFromFiles({ cardId = "", files = [], detail = "" } = {}) {
    if (!host) return;
    const list = [...(files || [])].filter(Boolean);
    let pick = null;
    if (list.length && DETAILS.includes(detail)) {
      const audio = list.find(isAudioFile) || null;
      const docs = list.filter(isDocFile).slice(0, DOCS_MAX_COUNT);
      if (!audio && !docs.length) return toast(t("minutes.af.unsupported", "Formato não aceito: {f}", { f: list.map(f => f.name).join(", ") }));
      pick = { audio, docs, notes: "", detail, insertMode: "replace" };
    } else {
      pick = await askMinuteSources({ files: list });
      if (!pick) return;
    }
    const ctxCard = cardId ? host.findCardContext(cardId) : null;
    if (ctxCard) await createNewMinuteForCard(cardId);
    else openStandaloneNewMinute();
    if (!getActiveContext()?.minute) return;
    try { localStorage.setItem("myplan.minutesDetail", pick.detail); } catch {}
    generateFromSources(pick);
  }

  /* ---------- MELHORAR COM IA + HISTÓRICO DE VERSÕES ---------- */
  async function runAiImproveMinute(style) {
    const ctx = getActiveContext();
    if (!ctx?.minute) return;
    const ed = $("#pm-editor");
    const plainText = (ed?.innerText || "").trim();
    if (!plainText) return toast(t("minutes.aiEmpty", "Escreva algum conteúdo na ata antes de melhorar com IA."));
    const btn = $("#btnPmAiMenu");
    if ($("#pm-aiMenu")) $("#pm-aiMenu").hidden = true;
    if (btn) { btn.disabled = true; btn.textContent = t("minutes.aiWorking", "Melhorando com IA..."); }
    try {
      // REGRA OBRIGATÓRIA: Salvar snapshot do texto antigo ANTES de aplicar IA
      pushVersionSnapshot(ctx.minute, t("minutes.verOriginal", "Original (antes da IA)"));
      const res = await window.FeriasApi.aiImproveMinutes({
        style,
        html: ed.innerHTML,
        plainText,
        title: $("#pm-title")?.value || ctx.minute.title,
        cardName: ctx.card.name
      });
      if (res && res.html) {
        ed.innerHTML = sanitizeMinuteHtml(res.html);
        const styleLbl = style === "clarity"
          ? t("minutes.styleClarity", "Clareza e Gramática")
          : (style === "bullets" ? t("minutes.styleBullets", "Tópicos Objetivos") : t("minutes.styleExecutive", "Ata Executiva"));
        pushVersionSnapshot(ctx.minute, t("minutes.verImproved", "Melhorado com IA ({style})", { style: styleLbl }));
        updateWordCount();
        scheduleAutoSave(true);
        toast(`${res.summary || t("minutes.aiOk", "Texto melhorado com IA! Versão anterior salva no Histórico.")}`);
      }
    } catch (err) {
      toast("" + (err.message || t("minutes.aiErr", "Falha ao melhorar texto com IA.")));
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = t("minutes.aiBtn", "Melhorar o texto com IA ▾"); }
    }
  }

  function openHistoryModal() {
    const ctx = getActiveContext();
    if (!ctx?.minute) return;
    const list = Array.isArray(ctx.minute.versions) ? ctx.minute.versions : [];
    const listEl = $("#pm-historyList");
    const prevBody = $("#pm-histPrevBody");
    const prevTitle = $("#pm-histPrevTitle");
    const restoreBtn = $("#btnPmHistRestore");
    selectedHistoryIdx = list.length ? 0 : -1;

    const renderList = () => {
      if (!list.length) {
        if (listEl) listEl.innerHTML = `<div class="muted small" style="padding:10px">Nenhuma versão anterior salva ainda. Versões são criadas automaticamente ao usar a IA ou ao restaurar.</div>`;
        if (prevTitle) prevTitle.textContent = "Sem histórico";
        if (prevBody) prevBody.innerHTML = "";
        if (restoreBtn) restoreBtn.hidden = true;
        return;
      }
      if (listEl) {
        listEl.innerHTML = list.map((v, i) => `
          <button type="button" class="pm-hist-item${i === selectedHistoryIdx ? " active" : ""}" data-hist-i="${i}">
            <strong>${esc(v.label)}</strong>
            <small class="muted">${esc(fmtDateTimeBR(v.savedAt))}</small>
          </button>`).join("");
        listEl.querySelectorAll("[data-hist-i]").forEach(b => {
          b.onclick = () => {
            selectedHistoryIdx = parseInt(b.dataset.histI, 10);
            renderList();
          };
        });
      }
      const sel = list[selectedHistoryIdx];
      if (sel) {
        if (prevTitle) prevTitle.textContent = `${sel.label} · ${fmtDateTimeBR(sel.savedAt)}`;
        if (prevBody) prevBody.innerHTML = sel.html ? sanitizeMinuteHtml(sel.html) : "<p class='muted'>Vazio</p>";
        if (restoreBtn) restoreBtn.hidden = false;
      }
    };
    renderList();
    $("#proMinuteHistoryModal")?.showModal();
  }

  /* ---------- CONVERSÃO HTML -> BLOCOS OOXML & SLIDES CLEAN ---------- */
  function extractBlocksFromHtml(htmlStr) {
    const tmp = document.createElement("div");
    tmp.innerHTML = sanitizeMinuteHtml(htmlStr || "");
    const blocks = [];

    const parseRuns = (el) => {
      const runs = [];
      const walk = (node, style) => {
        if (node.nodeType === 3) {
          const t = node.nodeValue || "";
          if (t) runs.push({ text: t, ...style });
          return;
        }
        if (node.nodeType !== 1) return;
        const tag = node.tagName;
        if (tag === "BR") { runs.push({ text: "\n", ...style }); return; }
        const next = { ...style };
        if (tag === "B" || tag === "STRONG") next.bold = true;
        if (tag === "I" || tag === "EM") next.italic = true;
        if (tag === "U") next.underline = true;
        if (tag === "S" || tag === "STRIKE" || tag === "DEL") next.strike = true;
        node.childNodes.forEach(ch => walk(ch, next));
      };
      walk(el, {});
      return runs;
    };

    const walkBlock = (node) => {
      if (node.nodeType === 3) {
        const t = (node.nodeValue || "").trim();
        if (t) blocks.push({ type: "p", text: t });
        return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.tagName;
      if (tag === "H1" || tag === "H2" || tag === "H3") {
        const t = (node.innerText || "").trim();
        if (t) blocks.push({ type: tag.toLowerCase(), text: t, runs: parseRuns(node) });
      } else if (tag === "HR") {
        blocks.push({ type: "hr" });
      } else if (tag === "BLOCKQUOTE") {
        const t = (node.innerText || "").trim();
        if (t) blocks.push({ type: "quote", text: t, runs: parseRuns(node) });
      } else if (tag === "UL" || tag === "OL") {
        let idx = 1;
        node.querySelectorAll(":scope > li").forEach(li => {
          const chk = li.querySelector('input[type="checkbox"]');
          const t = (li.innerText || "").trim();
          if (!t) return;
          if (chk) blocks.push({ type: "task", checked: chk.checked, text: t, runs: parseRuns(li) });
          else blocks.push({ type: tag === "OL" ? "number" : "bullet", index: idx++, text: t, runs: parseRuns(li) });
        });
      } else if (tag === "TABLE") {
        const rows = [];
        node.querySelectorAll("tr").forEach(tr => {
          const cells = [...tr.querySelectorAll("th, td")].map(c => (c.innerText || "").trim());
          if (cells.length) rows.push(cells);
        });
        if (rows.length) blocks.push({ type: "table", rows });
      } else if (tag === "FIGURE" || tag === "IMG") {
        const img = tag === "IMG" ? node : node.querySelector("img");
        const capRaw = tag === "FIGURE" ? (node.querySelector("figcaption")?.innerText || "").trim() : "";
        const cap = /^(legenda da imagem|image caption) \((clique para editar|click to edit)\)$/i.test(capRaw) ? "" : capRaw;
        if (img && isExportableImgSrc(img.getAttribute("src"))) {
          blocks.push({ type: "image", dataUrl: img.getAttribute("src"), caption: cap });
        }
      } else if (tag === "P" || tag === "DIV") {
        const img = node.querySelector("img");
        if (img && isExportableImgSrc(img.getAttribute("src")) && !(node.innerText || "").trim()) {
          blocks.push({ type: "image", dataUrl: img.getAttribute("src"), caption: "" });
          return;
        }
        const t = (node.innerText || "").trim();
        if (t) blocks.push({ type: "p", text: t, runs: parseRuns(node) });
      } else {
        node.childNodes.forEach(walkBlock);
      }
    };
    tmp.childNodes.forEach(walkBlock);
    return blocks;
  }

  function buildDeterministicSlides(card, minute, scope = "simple") {
    const blocks = extractBlocksFromHtml(minute.html);
    const images = blocks.filter(b => b.type === "image").map(b => b.dataUrl);
    const topics = [];
    let cur = null;
    blocks.forEach(b => {
      if (b.type === "h1" || b.type === "h2" || b.type === "h3") {
        if (cur && cur.bullets.length) topics.push(cur);
        cur = { kind: "topic", title: b.text, bullets: [] };
      } else if (b.type === "bullet" || b.type === "number" || b.type === "task" || b.type === "p" || b.type === "quote") {
        const txt = String(b.text || "").trim();
        if (!txt) return;
        if (!cur) cur = { kind: "topic", title: "Pontos Principais", bullets: [] };
        cur.bullets.push(txt.slice(0, 180));
      } else if (b.type === "table" && b.rows?.length > 1) {
        if (!cur) cur = { kind: "topic", title: "Encaminhamentos", bullets: [] };
        b.rows.slice(1, 6).forEach(r => cur.bullets.push(r.filter(Boolean).join(" — ").slice(0, 180)));
      }
    });
    if (cur && cur.bullets.length) topics.push(cur);
    if (!topics.length) {
      topics.push({ kind: "topic", title: "Resumo da Reunião", bullets: ["Registre tópicos na ata para preencher automaticamente os slides."] });
    }
    if (scope === "full" && card) {
      topics.unshift({
        kind: "topic",
        title: "Visão Geral do Cartão",
        bullets: [
          card.columnTitle ? `Status / Lista: ${card.columnTitle}` : "",
          card.priority ? `Prioridade: ${card.priority}` : "",
          card.start ? `Período: ${fmtDateTimeBR(card.start)}${card.end && card.end !== card.start ? ` a ${fmtDateTimeBR(card.end)}` : ""}` : "",
          card.location ? `Localidade: ${card.location}` : "",
          card.assignee ? `Responsável: ${card.assignee}` : ""
        ].filter(Boolean)
      });
    }
    if (Array.isArray(minute.linkedActions) && minute.linkedActions.length) {
      topics.push({
        kind: "actions",
        title: "Decisões e Encaminhamentos",
        bullets: minute.linkedActions.slice(0, 8).map(a => a.text)
      });
    }
    // Anexar imagens da ata aos primeiros slides de tópico
    images.slice(0, 3).forEach((dataUrl, i) => {
      if (topics[i]) topics[i].imageDataUrl = dataUrl;
    });

    const partsTxt = Array.isArray(minute.participants) && minute.participants.length
      ? `Participantes: ${minute.participants.join(", ")}`
      : "";
    const cover = {
      kind: "cover",
      title: card?.name || minute.title || "Apresentação",
      subtitle: minute.title || "",
      metaLines: [
        minute.meetingDate ? `Data: ${fmtDateTimeBR(minute.meetingDate)}` : "",
        partsTxt
      ].filter(Boolean)
    };
    const agenda = {
      kind: "agenda",
      title: "Roteiro",
      bullets: topics.map(t => t.title)
    };
    return [cover, agenda, ...topics];
  }

  async function openSlidesModal() {
    const ctx = getActiveContext();
    if (!ctx?.minute) return;
    scheduleAutoSave(true);
    const btn = $("#btnPmSlides");
    if (btn) { btn.disabled = true; btn.textContent = "Gerando slides..."; }
    try {
      const plainText = ($("#pm-editor")?.innerText || "").trim();
      const aiRes = await window.FeriasApi.aiGenerateSlides({
        cardName: ctx.card.name,
        title: ctx.minute.title,
        meetingDate: fmtDateTimeBR(ctx.minute.meetingDate),
        participants: ctx.minute.participants,
        plainText,
        actions: ctx.minute.linkedActions || []
      });
      if (aiRes?.slides && Array.isArray(aiRes.slides) && aiRes.slides.length >= 2) {
        currentDeckSlides = aiRes.slides;
        // Preservar imagens inseridas na ata
        const imgs = extractBlocksFromHtml(ctx.minute.html).filter(b => b.type === "image").map(b => b.dataUrl);
        imgs.slice(0, 3).forEach((url, i) => {
          if (currentDeckSlides[i + 2]) currentDeckSlides[i + 2].imageDataUrl = url;
        });
      } else {
        currentDeckSlides = buildDeterministicSlides(ctx.card, ctx.minute, "simple");
      }
      activeSlideIdx = 0;
      renderSlidesPreview();
      $("#proMinuteSlidesModal")?.showModal();
      // Salvar e anexar automaticamente o arquivo .pptx na própria Ata (visível na Ata, em Documentos e no Google Drive)
      autoAttachPresentationToMinute(ctx, currentDeckSlides).catch(() => {});
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "Criar Apresentação"; }
    }
  }

  async function autoAttachPresentationToMinute(ctx, slides) {
    if (!ctx?.minute || !Array.isArray(slides) || !slides.length) return;
    if (!window.FeriasApi?.buildMinutesPptxBlob || !window.FeriasApi?.uploadAttachment) return;
    const rawTitle = (ctx.minute.title || ctx.card?.name || "Ata").trim();
    const safeBase = rawTitle.replace(/[^\wÀ-ÿ\- ]+/g, "").replace(/\s+/g, "_").slice(0, 60) || "Ata";
    const fileName = `Apresentacao_${safeBase}.pptx`;
    const blob = await window.FeriasApi.buildMinutesPptxBlob({
      title: rawTitle,
      fileName: `Apresentacao_${safeBase}`,
      slides
    });
    const pptxMime = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    const file = new File([blob], fileName, { type: pptxMime });
    const tripId = ctx.trip?.id || host.core?.getActiveTrip?.()?.id || "local";
    const cardId = ctx.card?.id || activeCardId || "minute";
    const up = await window.FeriasApi.uploadAttachment(tripId, cardId, file);
    if (!Array.isArray(ctx.minute.attachments)) ctx.minute.attachments = [];
    const newAtt = {
      ...up,
      fileName: up.fileName || fileName,
      size: up.size || file.size || 0,
      mimeType: up.mimeType || pptxMime,
      uploadedAt: up.uploadedAt || new Date().toISOString(),
      autoPresentation: true
    };
    const prevIdx = ctx.minute.attachments.findIndex(a => a && a.autoPresentation);
    if (prevIdx >= 0) {
      const oldAtt = ctx.minute.attachments[prevIdx];
      if (oldAtt?.driveFileId) newAtt.driveFileId = oldAtt.driveFileId;
      if (oldAtt?.id && oldAtt.id !== newAtt.id && window.FeriasApi?.deleteAttachment) {
        window.FeriasApi.deleteAttachment(oldAtt.id, { cardId: ctx.activity?.id || "" }).catch(() => {});
      }
      ctx.minute.attachments[prevIdx] = newAtt;
    } else {
      ctx.minute.attachments.push(newAtt);
    }
    renderMinuteAttachments(ctx.minute);
    scheduleAutoSave(true);
    toast(`Apresentação "${newAtt.fileName}" salva automaticamente nos anexos da Ata!`);
  }

  function renderSlidesPreview() {
    const rail = $("#pm-slidesRail");
    const canvas = $("#pm-slideCanvas");
    const edBar = $("#pm-slideEditorBar");
    if (!rail || !canvas) return;
    const sl = currentDeckSlides[activeSlideIdx] || currentDeckSlides[0];
    if (!sl) return;

    rail.innerHTML = currentDeckSlides.map((s, i) => `
      <button type="button" class="pm-slide-thumb${i === activeSlideIdx ? " active" : ""}" data-sl-i="${i}">
        <span class="pm-sl-num">${i + 1}</span>
        <strong>${esc(s.title || `Slide ${i + 1}`)}</strong>
      </button>`).join("");
    rail.querySelectorAll("[data-sl-i]").forEach(b => {
      b.onclick = () => { activeSlideIdx = parseInt(b.dataset.slI, 10); renderSlidesPreview(); };
    });

    if (sl.kind === "cover" || activeSlideIdx === 0) {
      canvas.innerHTML = `<div class="pm-clean-slide is-cover">
        <h1>${esc(sl.title)}</h1>
        ${sl.subtitle ? `<h3>${esc(sl.subtitle)}</h3>` : ""}
        ${(sl.metaLines || []).map(l => `<p class="pm-clean-meta">${esc(l)}</p>`).join("")}
      </div>`;
    } else {
      const bulletsHtml = (sl.bullets || []).map((b, bi) =>
        sl.kind === "agenda" ? `<li><b>${bi + 1}.</b> ${esc(b)}</li>` : `<li>${esc(b)}</li>`
      ).join("");
      canvas.innerHTML = `<div class="pm-clean-slide">
        <h2>${esc(sl.title)}</h2>
        <div class="pm-clean-slide-body${sl.imageDataUrl ? " has-img" : ""}">
          <ul class="${sl.kind === "agenda" ? "is-agenda" : ""}">${bulletsHtml}</ul>
          ${sl.imageDataUrl ? `<div class="pm-clean-slide-img"><img src="${sl.imageDataUrl}" alt="Imagem da ata"></div>` : ""}
        </div>
        <div class="pm-clean-slide-foot">${activeSlideIdx + 1} / ${currentDeckSlides.length}</div>
      </div>`;
    }

    if (edBar) {
      const isCover = sl.kind === "cover" || activeSlideIdx === 0;
      edBar.innerHTML = `
        <div class="form-grid" style="margin-top:8px">
          <label class="span2">Título do Slide ${activeSlideIdx + 1}
            <input type="text" id="pm-sl-ed-title" value="${esc(sl.title || "")}">
          </label>
          ${isCover
            ? `<label class="span2">Subtítulo<input type="text" id="pm-sl-ed-sub" value="${esc(sl.subtitle || "")}"></label>`
            : `<label class="span2">Tópicos (1 por linha)<textarea id="pm-sl-ed-bullets" rows="3">${esc((sl.bullets || []).join("\n"))}</textarea></label>`
          }
        </div>`;
      if ($("#pm-sl-ed-title")) {
        $("#pm-sl-ed-title").oninput = e => { sl.title = e.target.value; renderSlidesPreviewCanvasOnly(); };
      }
      if ($("#pm-sl-ed-sub")) {
        $("#pm-sl-ed-sub").oninput = e => { sl.subtitle = e.target.value; renderSlidesPreviewCanvasOnly(); };
      }
      if ($("#pm-sl-ed-bullets")) {
        $("#pm-sl-ed-bullets").oninput = e => {
          sl.bullets = e.target.value.split("\n").map(x => x.trim()).filter(Boolean);
          renderSlidesPreviewCanvasOnly();
        };
      }
    }
  }

  function renderSlidesPreviewCanvasOnly() {
    const sl = currentDeckSlides[activeSlideIdx];
    const canvas = $("#pm-slideCanvas");
    if (!sl || !canvas) return;
    const h = canvas.querySelector("h1, h2");
    if (h) h.textContent = sl.title || "";
    const sub = canvas.querySelector("h3");
    if (sub && sl.subtitle != null) sub.textContent = sl.subtitle;
    const ul = canvas.querySelector("ul");
    if (ul) {
      ul.innerHTML = (sl.bullets || []).map((b, bi) =>
        sl.kind === "agenda" ? `<li><b>${bi + 1}.</b> ${esc(b)}</li>` : `<li>${esc(b)}</li>`
      ).join("");
    }
  }

  function printSlidesCleanPdf(slides, title) {
    const pages = (slides || []).map((sl, idx) => {
      if (sl.kind === "cover" || idx === 0) {
        return `<section class="sl cover"><h1>${esc(sl.title)}</h1>${sl.subtitle ? `<h3>${esc(sl.subtitle)}</h3>` : ""}${(sl.metaLines || []).map(l => `<p class="meta">${esc(l)}</p>`).join("")}</section>`;
      }
      const ul = (sl.bullets || []).map((b, bi) => sl.kind === "agenda" ? `<li><b>${bi + 1}.</b> ${esc(b)}</li>` : `<li>${esc(b)}</li>`).join("");
      return `<section class="sl"><h2>${esc(sl.title)}</h2><div class="bd${sl.imageDataUrl ? " img" : ""}"><ul class="${sl.kind === "agenda" ? "ag" : ""}">${ul}</ul>${sl.imageDataUrl ? `<img src="${sl.imageDataUrl}">` : ""}</div><div class="ft">${idx + 1} / ${slides.length}</div></section>`;
    }).join("");
    const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(title || "Apresentação")}</title>
      <style>
        @page { size: landscape; margin: 0; }
        * { box-sizing: border-box; }
        body { margin: 0; font-family: Arial, Helvetica, sans-serif; background: #fff; color: #111; }
        .sl { width: 100vw; height: 100vh; padding: 48px 64px; page-break-after: always; display: flex; flex-direction: column; position: relative; background: #fff; }
        .sl.cover { justify-content: center; align-items: center; text-align: center; }
        .sl.cover h1 { font-size: 40px; margin: 0 0 14px; color: #111; }
        .sl.cover h3 { font-size: 20px; margin: 0 0 12px; color: #222; font-weight: 500; }
        .sl.cover .meta { font-size: 15px; color: #444; margin: 4px 0; }
        .sl h2 { font-size: 30px; margin: 0 0 18px; padding-bottom: 10px; border-bottom: 1.5px solid #e2e8f0; color: #111; }
        .bd { flex: 1; display: grid; grid-template-columns: 1fr; gap: 24px; align-items: start; }
        .bd.img { grid-template-columns: 1.2fr 0.8fr; }
        .bd img { max-width: 100%; max-height: 62vh; object-fit: contain; border: 1px solid #e2e8f0; border-radius: 6px; }
        ul { margin: 0; padding-left: 26px; font-size: 20px; line-height: 1.55; color: #111; }
        ul.ag { list-style: none; padding-left: 0; }
        li { margin-bottom: 10px; }
        .ft { position: absolute; right: 32px; bottom: 20px; font-size: 12px; color: #666; }
      </style></head><body>${pages}<script>window.onload=function(){window.print();};</script></body></html>`;
    const w = window.open("", "_blank");
    if (!w) return toast("Permita pop-ups para imprimir a apresentação.");
    w.document.open(); w.document.write(html); w.document.close();
  }

  /* ---------- EXPORTAÇÃO: ATA SIMPLES vs RELATÓRIO COMPLETO (DOCX / PDF / PPTX) ---------- */
  function buildDocBlocksForExport(card, minute, scope = "simple") {
    const blocks = [];
    if (scope === "full" && card) {
      blocks.push({ type: "h1", text: `Relatório Completo — ${card.name || "Cartão"}` });
      blocks.push({ type: "h2", text: "1. Dados do Cartão" });
      const infoRows = [
        ["Campo", "Informação"],
        ["Título do Cartão", card.name || "—"],
        ["Lista / Status", card.columnTitle || "—"],
        ["Prioridade", card.priority || "Média"],
        ["Datas do Evento", card.start ? `${fmtDateTimeBR(card.start)}${card.end && card.end !== card.start ? ` até ${fmtDateTimeBR(card.end)}` : ""}` : "—"],
        ["Localidade", card.location || "—"],
        ["Responsável(is)", Array.isArray(card.assigneesList) && card.assigneesList.length ? card.assigneesList.map(e => e.name).join(", ") : (card.assignee || "—")]
      ];
      if (card.client) infoRows.push(["Cliente", card.client]);
      if (Array.isArray(card.tags) && card.tags.length) infoRows.push(["Tags", card.tags.join(", ")]);
      blocks.push({ type: "table", rows: infoRows });

      if (Array.isArray(card.subtasks) && card.subtasks.length) {
        blocks.push({ type: "h3", text: "Checklist do Cartão" });
        card.subtasks.forEach(st => blocks.push({ type: "task", checked: Boolean(st.done), text: st.text }));
      }
      if (card.travelDetails && (card.travelDetails.transport || (card.travelDetails.segments || []).length)) {
        blocks.push({ type: "h3", text: "Resumo de Viagem / Financeiro" });
        const td = card.travelDetails;
        if (td.transport) blocks.push({ type: "p", text: `Modalidade de transporte: ${td.transport}${td.hasCost && td.costAmount ? ` · Custo: ${host.core.money(td.costAmount)}` : ""}` });
        (td.segments || []).forEach((s, i) => {
          blocks.push({ type: "bullet", text: `Trecho ${i + 1}: ${s.origin || "?"} → ${s.destination || "?"} (${fmtDateTimeBR(s.departAt)}) ${s.carrier || ""} ${s.flightNumber || ""} ${s.locator ? `Loc: ${s.locator}` : ""}` });
        });
      }
      blocks.push({ type: "hr" });
      blocks.push({ type: "h2", text: `2. Ata de Reunião — ${minute.title}` });
    } else {
      blocks.push({ type: "h1", text: minute.title || "Ata de Reunião" });
    }

    const hdrRows = [
      ["Cartão", card?.name || "—"],
      ["Data / Horário", fmtDateTimeBR(minute.meetingDate)],
      ["Local / Link", minute.location || "—"],
      ["Participantes", (minute.participants || []).join(", ") || "—"]
    ];
    blocks.push({ type: "table", rows: hdrRows });
    blocks.push({ type: "hr" });
    extractBlocksFromHtml(minute.html).forEach(b => blocks.push(b));

    if (scope === "full") {
      blocks.push({ type: "hr" });
      blocks.push({ type: "h2", text: "3. Anexos e Ações Vinculadas" });
      const allAtts = [
        ...(Array.isArray(minute.attachments) ? minute.attachments : []),
        ...(Array.isArray(card?.attachments) ? card.attachments : []),
        ...(Array.isArray(card?.travelDetails?.tickets) ? card.travelDetails.tickets : [])
      ];
      if (allAtts.length) {
        allAtts.forEach(a => blocks.push({ type: "bullet", text: `Anexo: ${a.fileName || a.name || "Documento"}` }));
      } else {
        blocks.push({ type: "p", text: "Nenhum anexo vinculado." });
      }
      if (Array.isArray(minute.linkedActions) && minute.linkedActions.length) {
        blocks.push({ type: "h3", text: "Ações / Cartões Criados a partir da Ata" });
        minute.linkedActions.forEach(la => {
          blocks.push({ type: "bullet", text: `[${la.kind === "new-card" ? "Novo Cartão" : (la.kind === "sys-check" ? "Checklist Geral" : "Checklist do Cartão")}] ${la.text}` });
        });
      }
    }
    return blocks;
  }

  function printMinutePdf(card, minute, scope = "simple") {
    const blocks = buildDocBlocksForExport(card, minute, scope);
    const bodyHtml = blocks.map(b => {
      if (b.type === "h1") return `<h1>${esc(b.text)}</h1>`;
      if (b.type === "h2") return `<h2>${esc(b.text)}</h2>`;
      if (b.type === "h3") return `<h3>${esc(b.text)}</h3>`;
      if (b.type === "hr") return `<hr>`;
      if (b.type === "quote") return `<blockquote>${esc(b.text)}</blockquote>`;
      if (b.type === "bullet") return `<div class="li">• ${esc(b.text)}</div>`;
      if (b.type === "number") return `<div class="li"><b>${b.index}.</b> ${esc(b.text)}</div>`;
      if (b.type === "task") return `<div class="li">${b.checked ? "" : "☐"} ${esc(b.text)}</div>`;
      if (b.type === "image") return `<figure><img src="${b.dataUrl}">${b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ""}</figure>`;
      if (b.type === "table") {
        const trs = b.rows.map((r, i) => `<tr>${r.map(c => i === 0 ? `<th>${esc(c)}</th>` : `<td>${esc(c)}</td>`).join("")}</tr>`).join("");
        return `<table><tbody>${trs}</tbody></table>`;
      }
      return `<p>${esc(b.text)}</p>`;
    }).join("");
    const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(minute.title)}</title>
      <style>
        @page { size: portrait; margin: 16mm 14mm; @bottom-right { content: "Página " counter(page) " de " counter(pages); font-size: 9pt; color: #64748b; } }
        * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        body { font-family: Calibri, Arial, sans-serif; color: #111; font-size: 11pt; line-height: 1.48; margin: 0; }
        h1 { font-size: 18pt; color: #0f172a; border-bottom: 2px solid #0284c7; padding-bottom: 6px; margin: 0 0 12px; }
        h2 { font-size: 13.5pt; color: #1e3a8a; margin: 16px 0 6px; break-after: avoid; }
        h3 { font-size: 11.5pt; color: #334155; margin: 12px 0 4px; break-after: avoid; }
        p { margin: 0 0 8px; }
        .li { padding-left: 16px; margin-bottom: 4px; }
        blockquote { border-left: 3px solid #2563eb; background: #f8fafc; padding: 6px 12px; margin: 8px 0; font-style: italic; break-inside: avoid; }
        hr { border: 0; border-top: 1px solid #cbd5e1; margin: 12px 0; }
        table { width: 100%; border-collapse: collapse; margin: 8px 0 12px; font-size: 10pt; break-inside: avoid; }
        th, td { border: 1px solid #cbd5e1; padding: 5px 8px; text-align: left; }
        th { background: #f1f5f9; font-weight: 700; }
        figure { text-align: center; margin: 10px 0; break-inside: avoid; }
        figure img { max-width: 90%; max-height: 360px; border-radius: 6px; }
        figcaption { font-size: 9pt; color: #64748b; margin-top: 4px; }
      </style></head><body>${bodyHtml}<script>window.onload=function(){window.print();};</script></body></html>`;
    const w = window.open("", "_blank");
    if (!w) return toast("Permita pop-ups para gerar o PDF.");
    w.document.open(); w.document.write(html); w.document.close();
  }

  async function exportMinute(card, minute, scope = "simple", format = "docx") {
    if (!minute) return;
    const prefix = scope === "full" ? "Relatorio_Completo" : "Ata_Reuniao";
    const safe = String(minute.title || card?.name || "Ata").replace(/[\\/:*?"<>|\s\u0000-\u001f]+/g, "_").slice(0, 60);
    try {
      if (format === "pdf") {
        printMinutePdf(card, minute, scope);
        return;
      }
      if (format === "docx") {
        const blocks = buildDocBlocksForExport(card, minute, scope);
        await window.FeriasApi.exportMinutesDocx({ title: minute.title, fileName: `${prefix}_${safe}`, blocks }, `${prefix}_${safe}.docx`);
        toast(`Word (.docx) baixado com sucesso!`);
        return;
      }
      if (format === "pptx") {
        const slides = buildDeterministicSlides(card, minute, scope);
        await window.FeriasApi.exportMinutesPptx({ title: minute.title, fileName: `${prefix}_${safe}`, slides }, `${prefix}_${safe}.pptx`);
        toast(`PowerPoint (.pptx) baixado com sucesso!`);
      }
    } catch (err) {
      toast("" + (err.message || "Falha ao exportar ata."));
    }
  }

  /* ---------- BINDING DE EVENTOS DO EDITOR ---------- */
  function bindEvents() {
    if (bound) return;
    bound = true;

    const closeDropdowns = () => {
      if ($("#pm-aiMenu")) $("#pm-aiMenu").hidden = true;
      if ($("#pm-exportMenu")) $("#pm-exportMenu").hidden = true;
    };

    if ($("#btnPmSave")) {
      $("#btnPmSave").onclick = () => {
        closeDropdowns();
        scheduleAutoSave(true, true);
      };
    }
    $("#pm-cardLinkModeSeg")?.querySelectorAll("button").forEach(b => {
      b.onclick = () => setStandaloneLinkMode(b.dataset.pmLinkMode);
    });
    if ($("#pm-linkCardSearch")) {
      $("#pm-linkCardSearch").oninput = e => populateStandaloneCardLinkUI(e.target.value);
    }
    if ($("#pm-linkCardSelect")) {
      $("#pm-linkCardSelect").onchange = () => {
        if ($("#pm-linkCardSelect").value && standaloneDraft) {
          ensureStandaloneLinked(false);
          scheduleAutoSave(true);
        }
      };
    }
    if ($("#btnPmClose")) {
      $("#btnPmClose").onclick = () => {
        if (activeCardId) scheduleAutoSave(true);
        closeDropdowns();
        $("#proMinuteEditorModal")?.close();
      };
    }
    if ($("#btnPmFocusMode")) {
      $("#btnPmFocusMode").onclick = () => {
        const dlg = $("#proMinuteEditorModal");
        if (!dlg) return;
        const on = dlg.classList.toggle("is-focus-mode");
        $("#btnPmFocusMode").textContent = on ? "Sair do Foco" : "Foco";
      };
    }

    // Cabeçalho + Templates
    ["#pm-title", "#pm-meetingDate", "#pm-location"].forEach(s => {
      if ($(s)) $(s).oninput = () => scheduleAutoSave();
    });
    const addPart = (name) => {
      const clean = String(name || "").trim();
      const ctx = getActiveContext();
      if (!clean || !ctx?.minute) return;
      if (!ctx.minute.participants.some(p => p.toLowerCase() === clean.toLowerCase())) {
        ctx.minute.participants.push(clean);
        renderParticipantsChips(ctx.minute);
        scheduleAutoSave();
      }
    };
    if ($("#pm-participantPick")) {
      $("#pm-participantPick").onchange = e => {
        if (e.target.value) { addPart(e.target.value); e.target.value = ""; }
      };
    }
    if ($("#btnPmAddParticipant")) {
      $("#btnPmAddParticipant").onclick = () => {
        const inp = $("#pm-participantExt");
        if (inp?.value.trim()) { addPart(inp.value); inp.value = ""; }
      };
    }
    if ($("#pm-participantExt")) {
      $("#pm-participantExt").onkeydown = e => {
        if (e.key === "Enter") { e.preventDefault(); $("#btnPmAddParticipant")?.click(); }
      };
    }
    $("#pm-templatesBar")?.querySelectorAll("[data-pm-tpl]").forEach(btn => {
      btn.onclick = e => {
        e.preventDefault();
        e.stopPropagation();
        const tpl = btn.dataset.pmTpl;
        const ed = $("#pm-editor");
        if (!ed || !TEMPLATES[tpl]) return;
        const curTxt = (ed.innerText || "").trim();
        if (curTxt && !confirm("Aplicar este modelo na ata? A versão atual será salva no Histórico antes de trocar.")) return;
        const ctx = getActiveContext();
        if (curTxt && ctx?.minute) pushVersionSnapshot(ctx.minute, "Antes de aplicar modelo");
        ed.innerHTML = TEMPLATES[tpl]();
        updateWordCount();
        scheduleAutoSave(true);
        toast("Modelo aplicado!");
      };
    });

    // Barra de Ferramentas estilo Word
    $("#pm-toolbar")?.querySelectorAll("[data-cmd]").forEach(btn => {
      btn.onmousedown = e => e.preventDefault();
      btn.onclick = () => {
        $("#pm-editor")?.focus();
        document.execCommand(btn.dataset.cmd, false, null);
        scheduleAutoSave();
      };
    });
    if ($("#pm-blockStyle")) {
      $("#pm-blockStyle").onchange = e => {
        $("#pm-editor")?.focus();
        document.execCommand("formatBlock", false, e.target.value);
        scheduleAutoSave();
      };
    }
    if ($("#pm-fontFamily")) {
      $("#pm-fontFamily").onchange = e => {
        $("#pm-editor")?.focus();
        document.execCommand("fontName", false, e.target.value);
        scheduleAutoSave();
      };
    }
    if ($("#pm-fontSize")) {
      $("#pm-fontSize").onchange = e => {
        $("#pm-editor")?.focus();
        document.execCommand("fontSize", false, e.target.value);
        scheduleAutoSave();
      };
    }
    if ($("#pm-foreColor")) {
      $("#pm-foreColor").oninput = e => {
        $("#pm-editor")?.focus();
        document.execCommand("foreColor", false, e.target.value);
        scheduleAutoSave();
      };
    }
    if ($("#pm-hiliteColor")) {
      $("#pm-hiliteColor").oninput = e => {
        $("#pm-editor")?.focus();
        document.execCommand("hiliteColor", false, e.target.value);
        scheduleAutoSave();
      };
    }
    if ($("#btnPmInsertTask")) {
      $("#btnPmInsertTask").onclick = () => {
        $("#pm-editor")?.focus();
        document.execCommand("insertHTML", false, `<ul><li class="pm-task-li"><input type="checkbox"> Tarefa da reunião</li></ul>`);
        scheduleAutoSave();
      };
    }
    if ($("#btnPmInsertTable")) {
      $("#btnPmInsertTable").onclick = () => {
        $("#pm-editor")?.focus();
        document.execCommand("insertHTML", false, `<table><thead><tr><th>Tópico / Ação</th><th>Responsável</th><th>Prazo</th></tr></thead><tbody><tr><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr></tbody></table><p><br></p>`);
        scheduleAutoSave();
      };
    }
    if ($("#btnPmTableAddRow")) {
      $("#btnPmTableAddRow").onclick = () => {
        const sel = window.getSelection();
        const tbl = sel?.anchorNode ? (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement)?.closest("table") : null;
        if (!tbl) return toast("Clique dentro de uma tabela para adicionar linha.");
        const cols = tbl.rows[0]?.cells?.length || 3;
        const tr = (tbl.tBodies[0] || tbl).insertRow();
        for (let i = 0; i < cols; i++) tr.insertCell().innerHTML = "&nbsp;";
        scheduleAutoSave();
      };
    }
    if ($("#btnPmTableAddCol")) {
      $("#btnPmTableAddCol").onclick = () => {
        const sel = window.getSelection();
        const tbl = sel?.anchorNode ? (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement)?.closest("table") : null;
        if (!tbl) return toast("Clique dentro de uma tabela para adicionar coluna.");
        [...tbl.rows].forEach((row, rIdx) => {
          const cell = document.createElement(rIdx === 0 ? "th" : "td");
          cell.innerHTML = rIdx === 0 ? "Coluna" : "&nbsp;";
          row.appendChild(cell);
        });
        scheduleAutoSave();
      };
    }
    if ($("#btnPmInsertQuote")) {
      $("#btnPmInsertQuote").onclick = () => {
        $("#pm-editor")?.focus();
        document.execCommand("formatBlock", false, "BLOCKQUOTE");
        scheduleAutoSave();
      };
    }
    if ($("#btnPmInsertLink")) {
      $("#btnPmInsertLink").onclick = async () => {
        const url = await window.myplanPromptDialog?.({
          title: "Inserir Link na Ata",
          label: "URL do link (https://...)",
          placeholder: "https://...",
          inputType: "url",
          submitLabel: "Inserir"
        });
        if (!url || !/^https?:\/\//i.test(url.trim())) return;
        $("#pm-editor")?.focus();
        document.execCommand("createLink", false, url.trim());
        scheduleAutoSave();
      };
    }
    if ($("#btnPmInsertImg")) $("#btnPmInsertImg").onclick = () => $("#pm-imgInput")?.click();
    if ($("#pm-imgInput")) {
      $("#pm-imgInput").onchange = e => {
        const f = e.target.files?.[0];
        if (f) insertImageFileIntoEditor(f);
        e.target.value = "";
      };
    }

    // Editor events: auto-save, paste image, drag-drop image, selection menus, clickable badges
    const ed = $("#pm-editor");
    if (ed) {
      ed.oninput = () => { updateWordCount(); scheduleAutoSave(); };
      ed.onmouseup = () => setTimeout(updateSelectionMenus, 10);
      ed.onkeyup = () => setTimeout(updateSelectionMenus, 10);
      ed.onpaste = e => {
        const items = [...(e.clipboardData?.items || [])];
        const imgItem = items.find(it => it.type.startsWith("image/"));
        if (imgItem) {
          e.preventDefault();
          insertImageFileIntoEditor(imgItem.getAsFile());
        }
      };
      ed.ondragover = e => e.preventDefault();
      ed.ondrop = e => {
        const f = [...(e.dataTransfer?.files || [])].find(x => x.type.startsWith("image/"));
        if (f) { e.preventDefault(); insertImageFileIntoEditor(f); }
      };
      ed.onclick = ev => {
        const badge = ev.target.closest("[data-pm-open-card]");
        if (badge && badge.dataset.pmOpenCard) {
          scheduleAutoSave(true);
          $("#proMinuteEditorModal")?.close();
          host.openCardModal?.(badge.dataset.pmOpenCard);
        }
      };
    }

    // Bubble Menu & Margin + Button
    $("#pm-bubbleMenu")?.querySelectorAll("[data-pm-act]").forEach(btn => {
      btn.onmousedown = e => e.preventDefault();
      btn.onclick = () => executeParagraphAction(btn.dataset.pmAct);
    });
    if ($("#pm-marginPlusBtn")) {
      $("#pm-marginPlusBtn").onmousedown = e => e.preventDefault();
      $("#pm-marginPlusBtn").onclick = () => {
        const bubble = $("#pm-bubbleMenu");
        const wrap = $("#pm-paperWrap");
        const plus = $("#pm-marginPlusBtn");
        if (!bubble || !wrap || !plus) return;
        bubble.hidden = !bubble.hidden;
        if (!bubble.hidden) {
          bubble.style.left = "36px";
          bubble.style.top = `${Math.max(6, parseInt(plus.style.top || "12", 10) - 6)}px`;
        }
      };
    }

    // Quick Card Modal submit
    if ($("#btnPmQcClose")) $("#btnPmQcClose").onclick = () => $("#proMinuteQuickCardModal")?.close();
    if ($("#btnPmQcCancel")) $("#btnPmQcCancel").onclick = () => $("#proMinuteQuickCardModal")?.close();
    if ($("#proMinuteQuickCardForm")) {
      $("#proMinuteQuickCardForm").onsubmit = async e => {
        e.preventDefault();
        const ctx = getActiveContext();
        if (!ctx?.minute) return;
        const title = ($("#pmqc-title")?.value || "").trim();
        if (!title) return;
        const newId = uid();
        const colId = $("#pmqc-col")?.value || ctx.card.columnId || "";
        const asg = $("#pmqc-assignee")?.value || "";
        const due = $("#pmqc-due")?.value || host.core.fmtISO(new Date());
        const prio = $("#pmqc-prio")?.value || "Média";
        const notes = $("#pmqc-notes")?.value || "";
        if (!Array.isArray(ctx.data.activities)) ctx.data.activities = [];
        ctx.data.activities.push({
          id: newId,
          name: title,
          type: "Tarefa",
          columnId: colId,
          start: due,
          end: due,
          priority: prio,
          progress: 0,
          assignee: asg,
          assigneesList: asg ? [{ name: asg, travels: false }] : [],
          notes,
          labels: [...(ctx.card.labels || [])],
          tags: [...(ctx.card.tags || [])]
        });
        ctx.minute.linkedActions.push({
          id: uid(), kind: "new-card", text: title, targetCardId: newId, targetCardName: title, createdAt: new Date().toISOString()
        });
        appendActionBadgeToBlock(pendingQuickCardBlock, "new-card", `Cartão Criado: #${title.slice(0, 32)}`, newId);
        $("#proMinuteQuickCardModal")?.close();
        scheduleAutoSave(true);
        toast(`Novo cartão "${title}" criado e vinculado à ata!`);
      };
    }

    // Anexos da Ata
    if ($("#btnPmAttachFile")) $("#btnPmAttachFile").onclick = () => $("#pm-attachInput")?.click();
    if ($("#pm-attachInput")) {
      $("#pm-attachInput").onchange = async e => {
        const files = [...(e.target.files || [])];
        e.target.value = "";
        const ctx = getActiveContext();
        if (!files.length || !ctx?.minute) return;
        for (const f of files) {
          try {
            const up = await window.FeriasApi.uploadAttachment(ctx.trip?.id || "local", ctx.card.id, f);
            ctx.minute.attachments.push({
              ...up,
              size: up.size || f.size || 0,
              mimeType: up.mimeType || f.type || "",
              uploadedAt: up.uploadedAt || new Date().toISOString()
            });
          } catch (err) {
            toast("" + (err.message || err));
          }
        }
        renderMinuteAttachments(ctx.minute);
        scheduleAutoSave(true);
        toast(`${files.length} documento(s) anexado(s) à ata!`);
      };
    }

    // Dropdown IA + Gravar Áudio + Histórico + Slides + Exportar
    if ($("#btnPmRecordAudio")) $("#btnPmRecordAudio").onclick = async () => {
      // v170: no computador, um menu pequeno pergunta de onde vem o som (o toque na opção já começa a gravar)
      const AS = window.MyPlanAudioSource;
      const m = AS ? await AS.choose($("#btnPmRecordAudio")) : "mic";
      if (m) startPmAudioRecording(m);
    };
    // v202: ata a partir de arquivos (áudio e/ou PowerPoint, PDF, Word, Excel, TXT, anotações)
    if ($("#btnPmAudioFile")) $("#btnPmAudioFile").onclick = () => openSourcesFlow();
    if ($("#btnPmNotebook")) {
      const sp = $("#btnPmNotebook span");
      if (sp) sp.textContent = t("nb.ataBtn", "Gravar com caderno em tela cheia");
      $("#btnPmNotebook").title = t("nb.ataTip", "Grava a reunião e abre o caderno em tela cheia: cada linha pode virar cartão, checklist ou ação. Ao concluir, uma nova ata é criada neste cartão.");
      $("#btnPmNotebook").onclick = () => startNotebookMeeting();
    }
    if ($("#btnPmAudioPause")) $("#btnPmAudioPause").onclick = () => togglePausePmAudio();
    if ($("#btnPmAudioAttach")) $("#btnPmAudioAttach").onclick = () => pickPmFiles();
    const pmBar = $("#pm-audioBar");
    if (pmBar && !pmBar.dataset.dropWired) {
      pmBar.dataset.dropWired = "1";
      pmBar.addEventListener("dragover", ev => { if ([...(ev.dataTransfer?.types || [])].includes("Files")) { ev.preventDefault(); pmBar.classList.add("is-drop"); } });
      pmBar.addEventListener("dragleave", () => pmBar.classList.remove("is-drop"));
      pmBar.addEventListener("drop", ev => { const fl = [...(ev.dataTransfer?.files || [])]; pmBar.classList.remove("is-drop"); if (!fl.length) return; ev.preventDefault(); uploadPmFiles(fl); });
    }
    if ($("#btnPmAudioCancel")) $("#btnPmAudioCancel").onclick = () => cancelPmAudioRecording(false);
    if ($("#btnPmAudioFinish")) $("#btnPmAudioFinish").onclick = () => finishPmAudioAndGenerate();
    $("#proMinuteEditorModal")?.addEventListener("close", () => cancelPmAudioRecording(true));
    if ($("#btnPmAiMenu")) {
      $("#btnPmAiMenu").onclick = e => {
        e.stopPropagation();
        const m = $("#pm-aiMenu");
        if ($("#pm-exportMenu")) $("#pm-exportMenu").hidden = true;
        if (m) m.hidden = !m.hidden;
      };
    }
    $("#pm-aiMenu")?.querySelectorAll("[data-pm-ai-style]").forEach(b => {
      b.onclick = () => runAiImproveMinute(b.dataset.pmAiStyle);
    });
    if ($("#btnPmHistory")) $("#btnPmHistory").onclick = () => { closeDropdowns(); openHistoryModal(); };
    if ($("#btnPmHistClose")) $("#btnPmHistClose").onclick = () => $("#proMinuteHistoryModal")?.close();
    if ($("#btnPmHistRestore")) {
      $("#btnPmHistRestore").onclick = () => {
        const ctx = getActiveContext();
        const sel = ctx?.minute?.versions?.[selectedHistoryIdx];
        if (!sel) return;
        pushVersionSnapshot(ctx.minute, "Antes de restaurar versão");
        if ($("#pm-editor")) $("#pm-editor").innerHTML = sanitizeMinuteHtml(sel.html || "<p><br></p>");
        updateWordCount();
        scheduleAutoSave(true);
        $("#proMinuteHistoryModal")?.close();
        toast("↺ Versão restaurada com sucesso!");
      };
    }

    if ($("#btnPmSlides")) $("#btnPmSlides").onclick = () => { closeDropdowns(); openSlidesModal(); };
    if ($("#btnPmSlidesClose")) $("#btnPmSlidesClose").onclick = () => $("#proMinuteSlidesModal")?.close();
    if ($("#btnPmSlidesCancel")) $("#btnPmSlidesCancel").onclick = () => $("#proMinuteSlidesModal")?.close();
    if ($("#btnPmSlidesPrintPdf")) {
      $("#btnPmSlidesPrintPdf").onclick = () => printSlidesCleanPdf(currentDeckSlides, getActiveContext()?.minute?.title || "Apresentação");
    }
    if ($("#btnPmSlidesDownloadPptx")) {
      $("#btnPmSlidesDownloadPptx").onclick = async () => {
        const ctx = getActiveContext();
        const safe = String(ctx?.minute?.title || "Apresentacao").replace(/[\\/:*?"<>|\s\u0000-\u001f]+/g, "_").slice(0, 60);
        try {
          await window.FeriasApi.exportMinutesPptx({ title: ctx?.minute?.title || "Apresentação", fileName: `Apresentacao_${safe}`, slides: currentDeckSlides }, `Apresentacao_${safe}.pptx`);
          toast("Apresentação PowerPoint (.pptx) baixada!");
        } catch (err) { toast("" + (err.message || err)); }
      };
    }

    if ($("#btnPmExportMenu")) {
      $("#btnPmExportMenu").onclick = e => {
        e.stopPropagation();
        const m = $("#pm-exportMenu");
        if ($("#pm-aiMenu")) $("#pm-aiMenu").hidden = true;
        if (m) m.hidden = !m.hidden;
      };
    }
    $("#pm-exportMenu")?.querySelectorAll("[data-pm-exp]").forEach(b => {
      b.onclick = () => {
        closeDropdowns();
        const ctx = getActiveContext();
        if (!ctx?.minute) return;
        scheduleAutoSave(true);
        const [scope, fmt] = b.dataset.pmExp.split(":");
        exportMinute(ctx.card, ctx.minute, scope, fmt);
      };
    });

    $("#proMinuteEditorModal")?.addEventListener("click", ev => {
      if (!ev.target.closest(".pm-dd-host")) closeDropdowns();
    });
  }

  window.MyPlanMinutes = {
    init(h) { host = h; bindEvents(); },
    normalizeMinute,
    minuteHtmlToText,
    mergeMeetingIntoCardNotes,
    renderCardMinutesList,
    createNewMinuteForCard,
    openStandaloneNewMinute,
    openMinuteEditor,
    exportMinute,
    // v202: ata a partir de arquivos (áudio e/ou documentos)
    minuteFromFiles,
    openSourcesFlow,
    personalMinuteFromFiles,
    isMinuteSource: f => isAudioFile(f) || isDocFile(f),
    isAudioFile
  };
  // botão da janela de ata do modo Pessoal (existe sempre no HTML)
  document.addEventListener("click", ev => {
    if (ev.target.closest?.("#btnPminFromFiles")) { ev.preventDefault(); personalMinuteFromFiles(); }
  });
})();
