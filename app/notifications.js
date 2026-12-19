/* ==========================================================================
   Ziza — Central de Notificações ("Sininho de Aviso") (v79)
   Atualizações do Software (Changelog) + Avisos Bidirecionais Compartilhados
   + Deep-Linking Direto (Desktop Popover / Mobile Drawer)
   ========================================================================== */
(function () {
  "use strict";

  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => window.MyPlanUtils?.esc ? window.MyPlanUtils.esc(s) : String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const ico = (name, sz = 15) => window.MyPlanIcons?.icon ? window.MyPlanIcons.icon(name, sz) : "";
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

  let notifications = [];
  let unreadCount = 0;
  let activeFilter = "all"; // 'all' | 'share' | 'update'
  let panelOpen = false;
  let pollTimer = null;
  let hostApi = null;

  function formatRelativeTime(ts) {
    const diffMs = Math.max(0, Date.now() - (Number(ts) || Date.now()));
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return t("notif.time_now", "agora");
    if (mins < 60) return t("notif.time_min", "há {n} min", { n: mins });
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return t("notif.time_hour", "há {n} h", { n: hrs });
    const days = Math.floor(hrs / 24);
    if (days === 1) return t("notif.time_yesterday", "ontem");
    if (days < 30) return t("notif.time_days", "há {n} d", { n: days });
    try {
      return new Date(ts).toLocaleDateString(window.MyPlanI18n?.getLang?.() || "pt-BR", { day: "2-digit", month: "short" });
    } catch {
      return "";
    }
  }

  function actionIconName(n) {
    if (n.kind === "update") return "sparkles";
    switch (n.actionKey) {
      case "card_created": return "plus";
      case "card_deleted": return "trash";
      case "card_completed": return "checkCircle";
      case "card_moved": return "kanban";
      case "card_checklist_added":
      case "card_checklist_updated": return "checkSquare";
      case "card_action_added": return "fileText";
      case "card_meet_updated": return "video";
      case "card_attachment_updated": return "paperclip";
      case "minute_created":
      case "minute_edited": return "fileText";
      case "splitwise_expense_added":
      case "splitwise_settled":
      case "splitwise_updated":
      case "splitwise_guest_expense":
      case "splitwise_guest_settled":
      case "splitwise_guest_participant": return "wallet";
      case "share_accepted": return "checkCircle";
      case "diagram_received": return "users";
      case "share_declined":
      case "share_left": return "users";
      case "email_card_created":
      case "email_card_rejected": return "mail";
      case "doc_created":
      case "doc_edited": return "fileText";
      case "deletion_requested":
      case "deletion_accepted":
      case "deletion_rejected": return "trash";
      case "user_associated": return "link";
      case "merge_suggestion": return "users";
      case "settings_updated": return "settings";
      default: return "edit";
    }
  }

  function renderShareSentence(n) {
    const actor = `<strong>${esc(n.actorName || t("notif.collaborator", "Colaborador"))}</strong>`;
    const entity = `<strong>'${esc(n.entityTitle || n.projectTitle || "")}'</strong>`;
    const project = `<strong>'${esc(n.projectTitle || "")}'</strong>`;
    const map = {
      card_created: t("notif.act_card_created", "{actor} criou o cartão {entity}"),
      card_edited: t("notif.act_card_edited", "{actor} editou o cartão {entity}"),
      card_deleted: t("notif.act_card_deleted", "{actor} excluiu o cartão {entity}"),
      card_moved: t("notif.act_card_moved", "{actor} moveu o cartão {entity}"),
      card_completed: t("notif.act_card_completed", "{actor} concluiu o cartão {entity}"),
      card_checklist_added: t("notif.act_checklist_added", "{actor} inseriu um item de checklist no cartão {entity}"),
      card_checklist_updated: t("notif.act_checklist_updated", "{actor} atualizou o checklist do cartão {entity}"),
      card_action_added: t("notif.act_action_added", "{actor} registrou uma ação no cartão {entity}"),
      card_meet_updated: t("notif.act_meet_updated", "{actor} atualizou o link de reunião no cartão {entity}"),
      card_attachment_updated: t("notif.act_attachment_updated", "{actor} atualizou anexos no cartão {entity}"),
      minute_created: t("notif.act_minute_created", "{actor} criou a ata {entity}"),
      minute_edited: t("notif.act_minute_edited", "{actor} editou a ata {entity}"),
      doc_created: t("notif.act_doc_created", "{actor} criou o documento {entity}"),
      doc_edited: t("notif.act_doc_edited", "{actor} editou o documento {entity}"),
      splitwise_expense_added: t("notif.act_splitwise_added", "{actor} adicionou uma despesa em {project}"),
      splitwise_settled: t("notif.act_splitwise_settled", "{actor} registrou um acerto de contas em {project}"),
      splitwise_updated: t("notif.act_splitwise_updated", "{actor} atualizou a divisão de despesas em {project}"),
      splitwise_guest_expense: t("notif.act_splitwise_guest_expense", "{actor} (link externo) registrou a despesa {entity} em {project}"),
      splitwise_guest_settled: t("notif.act_splitwise_guest_settled", "{actor} (link externo) confirmou um pagamento em {project}"),
      splitwise_guest_participant: t("notif.act_splitwise_guest_participant", "{actor} (link externo) atualizou participantes em {project}"),
      share_accepted: t("notif.act_share_accepted", "{actor} aceitou o convite e entrou no projeto {project}"),
      share_declined: t("notif.act_share_declined", "{actor} recusou o convite para o projeto {project}"),
      share_left: t("notif.act_share_left", "{actor} saiu do projeto compartilhado {project}"),
      email_card_created: t("notif.act_email_card_created", "Novo cartão recebido por e-mail: {entity} (de {actor})"),
      email_card_rejected: t("notif.act_email_card_rejected", "E-mail de {actor} bloqueado no projeto {project}: remetente não autorizado. Libere-o em Configurações > Integrações > Email-to-Card."),
      deletion_requested: t("notif.act_deletion_requested", "{actor} solicitou a exclusão do projeto {project} (prazo de 10 dias)"),
      deletion_accepted: t("notif.act_deletion_accepted", "{actor} aprovou a exclusão do projeto {project}"),
      deletion_rejected: t("notif.act_deletion_rejected", "{actor} recusou a exclusão e manteve o projeto {project}"),
      user_associated: t("notif.act_user_associated", "{actor} associou {count} cartões/registros existentes à sua conta no projeto {project}"),
      merge_suggestion: t("notif.act_merge_suggestion", "{actor} entrou no projeto {project}. Encontramos o responsável {entity} ({count} cartões). Clique para associar."),
      diagram_received: t("notif.act_diagram_received", "{actor} enviou para você uma cópia de {entity}. Abra para importar no seu projeto."),
      settings_updated: t("notif.act_settings_updated", "{actor} alterou configurações do planejamento {project}"),
      cards_bulk_updated: t("notif.act_cards_bulk_updated", "{actor} atualizou {count} cartões de uma vez no projeto {project}")
    };
    const tpl = map[n.actionKey] || t("notif.act_generic", "{actor} atualizou o planejamento {project}");
    return tpl
      .replaceAll("{actor}", actor)
      .replaceAll("{entity}", entity)
      .replaceAll("{project}", project)
      .replaceAll("{count}", `<strong>${esc(String(n.extraCount ?? n.entityTitle ?? 0))}</strong>`);
  }

  function updateBadge() {
    const badge = $("#notifBadge");
    if (!badge) return;
    if (unreadCount > 0) {
      badge.hidden = false;
      badge.textContent = unreadCount > 99 ? "99+" : String(unreadCount);
    } else {
      badge.hidden = true;
      badge.textContent = "0";
    }
  }

  function renderPanel() {
    const listEl = $("#notifList");
    if (!listEl) return;

    // Atualizar estado dos botões de filtro
    document.querySelectorAll("[data-notif-filter]").forEach(btn => {
      const act = btn.dataset.notifFilter === activeFilter;
      btn.classList.toggle("active", act);
      btn.setAttribute("aria-selected", String(act));
    });

    const filtered = notifications.filter(n => {
      if (activeFilter === "share") return n.kind === "share";
      if (activeFilter === "update") return n.kind === "update";
      return true;
    });

    if (!filtered.length) {
      listEl.innerHTML = `<div class="notif-empty">${ico("bell", 24)}<p>${esc(t("notif.empty", "Nenhum aviso por aqui no momento."))}</p></div>`;
      return;
    }

    listEl.innerHTML = filtered.map(n => {
      const relTime = formatRelativeTime(n.createdAt);
      const isUnread = !n.readAt;
      if (n.kind === "update") {
        const title = t(n.titleKey, n.version || "Atualização");
        const body = t(n.bodyKey, "");
        return `<article class="notif-item is-update${isUnread ? " is-unread" : ""}">
          <div class="notif-ico is-update">${ico("sparkles", 15)}</div>
          <div class="notif-body">
            <div class="notif-head-row">
              <strong class="notif-title">${esc(title)}</strong>
              <span class="notif-ver">${esc(n.version || "")}</span>
            </div>
            <p class="notif-desc">${esc(body)}</p>
            <span class="notif-time">${esc(n.releaseDate || relTime)}</span>
          </div>
        </article>`;
      }

      const sentenceHtml = renderShareSentence(n);
      const projMeta = n.projectTitle ? `<span class="notif-proj-tag">${esc(n.projectTitle)}</span>` : "";
      return `<button type="button" class="notif-item is-share${isUnread ? " is-unread" : ""}" data-notif-open="${esc(n.id)}">
        <div class="notif-ico">${ico(actionIconName(n), 15)}</div>
        <div class="notif-body">
          <div class="notif-sentence">${sentenceHtml}</div>
          <div class="notif-meta-row">${projMeta}<span class="notif-time">${esc(relTime)}</span></div>
        </div>
      </button>`;
    }).join("");

    listEl.querySelectorAll("[data-notif-open]").forEach(btn => {
      btn.onclick = () => {
        const item = notifications.find(x => x.id === btn.dataset.notifOpen);
        if (item) handleNotificationClick(item);
      };
    });
  }

  async function fetchNotifications() {
    try {
      const res = await fetch("/api/notifications", { credentials: "same-origin" });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.ok) {
        notifications = Array.isArray(data.notifications) ? data.notifications : [];
        unreadCount = Number(data.unreadCount || 0);
        updateBadge();
        if (panelOpen) renderPanel();
      }
    } catch {}
  }

  async function markAllAsReadImmediately() {
    if (unreadCount <= 0) return;
    unreadCount = 0;
    const now = Date.now();
    notifications.forEach(n => { if (!n.readAt) n.readAt = now; });
    updateBadge();
    try {
      await fetch("/api/notifications/mark-read", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: "{}"
      });
    } catch {}
  }

  function closePanel() {
    panelOpen = false;
    const panel = $("#notifPanel");
    const backdrop = $("#notifBackdrop");
    const btn = $("#btnNotifBell");
    if (panel) panel.hidden = true;
    if (backdrop) backdrop.hidden = true;
    if (btn) btn.setAttribute("aria-expanded", "false");
  }

  async function openPanel() {
    panelOpen = true;
    const panel = $("#notifPanel");
    const backdrop = $("#notifBackdrop");
    const btn = $("#btnNotifBell");
    if (panel) panel.hidden = false;
    if (backdrop) backdrop.hidden = false;
    if (btn) btn.setAttribute("aria-expanded", "true");
    // Limpeza imediata da bolinha vermelha ao clicar no sininho!
    markAllAsReadImmediately();
    renderPanel();
    await fetchNotifications();
    if (unreadCount > 0) markAllAsReadImmediately();
  }

  function togglePanel() {
    if (panelOpen) closePanel();
    else openPanel();
  }

  async function handleNotificationClick(n) {
    closePanel();
    if (!hostApi) return;
    try {
      await hostApi.navigateFromNotification(n);
    } catch {
      window.MyPlanUtils?.toast?.(t("notif.item_gone", "Este item não existe mais"));
    }
  }

  function init(api) {
    hostApi = api;
    const btn = $("#btnNotifBell");
    const closeBtn = $("#btnNotifClose");
    const backdrop = $("#notifBackdrop");
    const panel = $("#notifPanel");

    if (btn && !btn.dataset.notifBound) {
      btn.dataset.notifBound = "1";
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        togglePanel();
      });
    }
    if (closeBtn && !closeBtn.dataset.notifBound) {
      closeBtn.dataset.notifBound = "1";
      closeBtn.addEventListener("click", closePanel);
    }
    if (backdrop && !backdrop.dataset.notifBound) {
      backdrop.dataset.notifBound = "1";
      backdrop.addEventListener("click", closePanel);
    }

    document.querySelectorAll("[data-notif-filter]").forEach(fb => {
      if (fb.dataset.notifBound) return;
      fb.dataset.notifBound = "1";
      fb.addEventListener("click", () => {
        activeFilter = fb.dataset.notifFilter || "all";
        renderPanel();
      });
    });

    if (!document.documentElement.dataset.notifDocBound) {
      document.documentElement.dataset.notifDocBound = "1";
      document.addEventListener("click", (e) => {
        if (!panelOpen) return;
        if (panel && !panel.contains(e.target) && btn && !btn.contains(e.target)) {
          closePanel();
        }
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && panelOpen) closePanel();
      });
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") fetchNotifications();
      });
      window.addEventListener("focus", () => fetchNotifications());
      window.addEventListener("myplan:langchange", () => {
        if (panelOpen) renderPanel();
      });
    }

    fetchNotifications();
    startLiveChannel();
  }

  /* E4: canal em tempo real (SSE). Com SSE ativo o polling vira só uma rede de segurança
     (5 min); sem SSE (proxy, navegador antigo, offline) volta ao polling de 30 s. */
  const POLL_FAST_MS = 30000;
  const POLL_SLOW_MS = 300000;
  let eventSource = null;
  let sseRetryTimer = null;
  let sseFailures = 0;

  function setPollInterval(ms) {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(fetchNotifications, ms);
  }

  function startLiveChannel() {
    setPollInterval(POLL_FAST_MS);
    if (typeof window.EventSource !== "function" || eventSource) return;
    try {
      eventSource = new EventSource("/api/notifications/stream", { withCredentials: true });
    } catch {
      eventSource = null;
      return;
    }
    let debounce = null;
    eventSource.addEventListener("ready", () => {
      sseFailures = 0;
      setPollInterval(POLL_SLOW_MS);
    });
    eventSource.addEventListener("notify", () => {
      clearTimeout(debounce);
      debounce = setTimeout(fetchNotifications, 250);
    });
    eventSource.onerror = () => {
      // Fecha e tenta de novo com backoff; enquanto isso o polling rápido cobre
      setPollInterval(POLL_FAST_MS);
      if (eventSource) { try { eventSource.close(); } catch {} }
      eventSource = null;
      sseFailures++;
      if (sseFailures > 6) return; // desiste do SSE nesta sessão: fica no polling
      clearTimeout(sseRetryTimer);
      sseRetryTimer = setTimeout(startLiveChannel, Math.min(60000, 3000 * sseFailures));
    };
  }

  function stopLiveChannel() {
    clearTimeout(sseRetryTimer);
    sseRetryTimer = null;
    if (eventSource) { try { eventSource.close(); } catch {} }
    eventSource = null;
    sseFailures = 0;
  }

  function stop() {
    stopLiveChannel();
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    closePanel();
    notifications = [];
    unreadCount = 0;
    updateBadge();
  }

  window.MyPlanNotifications = {
    init,
    stop,
    refresh: fetchNotifications,
    close: closePanel
  };
})();
