/* ==========================================================================
   Ziza — Agenda: botões do cartão e aba "Agenda" da Gestão (v161)
   - No cartão: adicionar ao Google Agenda, ao Outlook ou baixar .ics.
   - Na Gestão > Agenda: sincronização automática com o Google Agenda,
     importação de agendas por link ICS (uma vez ou mantendo atualizado)
     e os próximos compromissos do projeto.
   ========================================================================== */
(function (root) {
  "use strict";
  if (root.MyPlanCalendarLinks) return;
  const doc = root.document;
  const T = (k, fb, vars) => {
    const v = root.MyPlanI18n?.t ? root.MyPlanI18n.t(`calx.${k}`, vars || null, fb) : fb;
    const out = v && v !== `calx.${k}` ? v : fb;
    return String(out).replace(/\{(\w+)\}/g, (_, x) => (vars && vars[x] != null ? vars[x] : ""));
  };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const svg = p => `<svg class="mp-ico" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const ICO = {
    cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    down: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    sync: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/><path d="M3 21v-5h5"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>'
  };
  const lang = () => root.MyPlanI18n?.getLang?.() || "pt-BR";
  const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo";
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
  const toast = m => (typeof root.toast === "function" ? root.toast(m) : null);
  const errText = code => ({
    ICS_URL_INVALID: T("errUrl", "Cole um link que comece com https:// ou webcal://."),
    ICS_URL_BLOCKED: T("errBlocked", "Este endereço não pode ser acessado pelo servidor."),
    ICS_NOT_FOUND: T("errNotFound", "A agenda não foi encontrada nesse link. Confira se copiou o endereço completo."),
    ICS_INVALID: T("errInvalid", "O link não devolveu uma agenda no formato iCal (.ics)."),
    ICS_TOO_LARGE: T("errLarge", "A agenda é grande demais para importar (mais de 5 MB)."),
    ICS_TOO_MANY_FEEDS: T("errMany", "Este projeto já tem 10 agendas assinadas."),
    READ_ONLY_PROJECT: T("errReadOnly", "Você só pode importar em projetos que pode editar."),
    RATE_LIMITED: T("errRate", "Muitas importações seguidas. Aguarde um pouco.")
  })[code] || T("errGeneric", "Não foi possível importar a agenda agora.");

  /* ---------- Botões no cartão ---------- */
  function outlookUrl(a) {
    const st = a.startTime && /^\d{2}:\d{2}/.test(a.startTime) ? `T${a.startTime.slice(0, 5)}:00` : "";
    const et = a.endTime && /^\d{2}:\d{2}/.test(a.endTime) ? `T${a.endTime.slice(0, 5)}:00` : "";
    const q = new URLSearchParams({
      path: "/calendar/action/compose", rru: "addevent", subject: a.name || "Ziza",
      startdt: `${a.start}${st}`, enddt: `${a.end || a.start}${et || st}`, body: String(a.notes || "").slice(0, 1500), location: a.location || ""
    });
    if (!st) q.set("allday", "true");
    return `https://outlook.live.com/calendar/0/deeplink/compose?${q.toString()}`;
  }
  function mountCardButtons(host, getCard, projectTitle) {
    if (!host) return;
    host.innerHTML = `<div class="pm-cal-row">
      <span class="pm-cal-lbl">${svg(ICO.cal)} ${esc(T("addTo", "Adicionar à agenda"))}</span>
      <button type="button" class="btn ghost small" data-calx="google">Google</button>
      <button type="button" class="btn ghost small" data-calx="outlook">Outlook</button>
      <button type="button" class="btn ghost small" data-calx="ics">${svg(ICO.down)} .ics</button>
    </div>`;
    host.querySelectorAll("[data-calx]").forEach(b => {
      b.onclick = () => {
        const a = typeof getCard === "function" ? getCard() : getCard;
        if (!a || !a.start) return toast(T("needDate", "Defina a data do cartão primeiro."));
        const kind = b.dataset.calx;
        if (kind === "google") root.open(root.FeriasCalendar?.buildGoogleCalendarTemplateUrl?.(a, projectTitle, "professional") || "https://calendar.google.com", "_blank", "noopener");
        else if (kind === "outlook") root.open(outlookUrl(a), "_blank", "noopener");
        else root.FeriasCalendar?.downloadIcs?.([a], a.name || projectTitle, "09:00", "card", "professional");
      };
    });
  }

  /* ---------- Aba "Agenda" da Gestão ---------- */
  const fmtWhen = ms => (ms ? new Date(ms).toLocaleString(lang(), { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
  function upcomingHtml(hub) {
    const today = root.MyPlanUtils?.todayIso?.() || new Date().toISOString().slice(0, 10);
    const cards = (hub.getCards({ raw: true }) || []).filter(c => c && c.start && (c.end || c.start) >= today && !hub.isDone(c))
      .sort((x, y) => (x.start + (x.startTime || "")).localeCompare(y.start + (y.startTime || ""))).slice(0, 25);
    if (!cards.length) return `<p class="muted small">${esc(T("noUpcoming", "Nenhum compromisso nos próximos dias."))}</p>`;
    return `<ul class="pm-cal-list">${cards.map(c => `<li><button type="button" class="link-btn" data-calx-open="${esc(c.id)}">${esc(c.name || "—")}</button>
      <span class="muted small">${esc(hub.fmtDate(c.start))}${c.startTime ? " " + esc(c.startTime) : ""}${c.source === "ics" ? " · " + esc((c.tags || [])[0] || T("imported", "Importado")) : ""}</span>
      ${c.meetingLink ? `<a class="btn ghost small" href="${esc(c.meetingLink)}" target="_blank" rel="noopener">${esc(T("join", "Entrar"))}</a>` : ""}</li>`).join("")}</ul>`;
  }
  async function renderHub(panel, hub) {
    const trip = hub.getTrip();
    const tripId = trip?.id || "";
    const online = root.FeriasApi?.isServer?.() && tripId && !String(tripId).startsWith("local_");
    const viewer = hub.isViewer();
    panel.innerHTML = `<div class="pm-cal-hub">
      <section class="pm-cal-card">
        <h3>${svg(ICO.sync)} ${esc(T("googleTitle", "Google Agenda"))}</h3>
        <div id="pmCalGcal" class="gcal-auto-host">${online ? "" : `<p class="muted small">${esc(T("needServer", "Disponível em projetos salvos na nuvem."))}</p>`}</div>
      </section>
      <section class="pm-cal-card">
        <h3>${svg(ICO.down)} ${esc(T("importTitle", "Importar outra agenda"))}</h3>
        <p class="muted small">${esc(T("importLead", "Traga os compromissos do Google Agenda, Outlook ou iCloud para este projeto. Cada evento vira um cartão."))}</p>
        ${online && !viewer ? `<form class="pm-cal-form" id="pmCalImportForm">
          <label>${esc(T("urlLabel", "Link da agenda (iCal / .ics)"))}<input type="url" name="url" required inputmode="url" autocomplete="off" placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"></label>
          <label>${esc(T("labelLabel", "Etiqueta dos cartões"))}<input type="text" name="label" maxlength="40" placeholder="${esc(T("labelPh", "ex.: Agenda pessoal"))}"></label>
          <label class="pm-cal-check"><input type="checkbox" name="subscribe" checked> <span>${esc(T("subscribe", "Manter atualizado (reimporta a cada 30 minutos)"))}</span></label>
          <div class="pm-cal-actions"><button type="submit" class="btn primary small">${svg(ICO.plus)} ${esc(T("importBtn", "Importar"))}</button></div>
        </form>
        <details class="pm-cal-help"><summary>${svg(ICO.help)} ${esc(T("howTitle", "Onde encontro o link no Google Agenda?"))}</summary>
          <ol><li>${esc(T("how1", "Abra calendar.google.com no computador."))}</li><li>${esc(T("how2", "Em \"Minhas agendas\", passe o mouse na agenda, clique nos três pontos e em \"Configurações e compartilhamento\"."))}</li>
          <li>${esc(T("how3", "Role até \"Integrar agenda\" e copie o \"Endereço secreto no formato iCal\"."))}</li><li>${esc(T("how4", "Cole aqui. O link fica guardado com criptografia e só serve para leitura."))}</li></ol></details>
        <div id="pmCalFeeds"></div>` : `<p class="muted small">${esc(viewer ? T("errReadOnly", "Você só pode importar em projetos que pode editar.") : T("needServer", "Disponível em projetos salvos na nuvem."))}</p>`}
      </section>
      <section class="pm-cal-card">
        <h3>${svg(ICO.cal)} ${esc(T("upcomingTitle", "Próximos compromissos"))}</h3>
        ${upcomingHtml(hub)}
      </section>
    </div>`;
    panel.querySelectorAll("[data-calx-open]").forEach(b => { b.onclick = () => hub.openCard(b.dataset.calxOpen); });
    if (!online) return;
    try { root.MyPlanGcalAuto?.render?.(panel.querySelector("#pmCalGcal"), tripId); } catch {}
    const feedsHost = panel.querySelector("#pmCalFeeds");
    const reloadTrip = async () => {
      try { await root.FeriasApi?.refreshTrip?.(tripId); } catch {}
    };
    async function paintFeeds() {
      if (!feedsHost) return;
      const r = await call(`/api/calendar/feeds?trip=${encodeURIComponent(tripId)}`);
      const feeds = r.ok ? r.data.feeds || [] : [];
      feedsHost.innerHTML = feeds.length ? `<h4>${esc(T("feedsTitle", "Agendas assinadas"))}</h4><ul class="pm-cal-feeds">${feeds.map(f => `<li>
        <span><b>${esc(f.label)}</b><small class="muted">${esc(f.host)} · ${esc(T("events", "{n} eventos", { n: f.count }))}${f.lastSyncAt ? " · " + esc(T("updated", "atualizada {when}", { when: fmtWhen(f.lastSyncAt) })) : ""}</small>
        ${f.lastError ? `<small class="pm-cal-err">${esc(errText(f.lastError))}</small>` : ""}</span>
        <span class="pm-cal-actions"><button type="button" class="btn ghost small" data-feed-sync="${esc(f.id)}" title="${esc(T("syncNow", "Atualizar agora"))}" aria-label="${esc(T("syncNow", "Atualizar agora"))}">${svg(ICO.sync)}</button>
        <button type="button" class="btn ghost small" data-feed-del="${esc(f.id)}" title="${esc(T("remove", "Parar de assinar"))}" aria-label="${esc(T("remove", "Parar de assinar"))}">${svg(ICO.trash)}</button></span></li>`).join("")}</ul>` : "";
      feedsHost.querySelectorAll("[data-feed-sync]").forEach(b => {
        b.onclick = async () => {
          b.disabled = true;
          const x = await call(`/api/calendar/feeds/${encodeURIComponent(b.dataset.feedSync)}/sync`, { method: "POST", body: {} });
          if (x.ok) { toast(T("doneToast", "{c} novos, {u} atualizados, {r} removidos.", { c: x.data.created || 0, u: x.data.updated || 0, r: x.data.removed || 0 })); await reloadTrip(); }
          else toast(errText(x.data.error));
          paintFeeds();
        };
      });
      feedsHost.querySelectorAll("[data-feed-del]").forEach(b => {
        b.onclick = async () => {
          if (!root.confirm(T("removeConfirm", "Parar de assinar esta agenda? Os cartões já importados continuam no projeto."))) return;
          await call(`/api/calendar/feeds/${encodeURIComponent(b.dataset.feedDel)}`, { method: "DELETE" });
          paintFeeds();
        };
      });
    }
    paintFeeds();
    const form = panel.querySelector("#pmCalImportForm");
    if (form) {
      form.onsubmit = async e => {
        e.preventDefault();
        const btn = form.querySelector("[type=submit]");
        const fd = new FormData(form);
        btn.disabled = true;
        btn.setAttribute("aria-busy", "true");
        try {
          await root.FeriasApi?.flushPendingSaves?.();
          const r = await call("/api/calendar/import", { method: "POST", body: { tripId, url: String(fd.get("url") || "").trim(), label: String(fd.get("label") || "").trim(), subscribe: fd.get("subscribe") === "on", tz: tz() } });
          if (!r.ok) return toast(errText(r.data.error));
          toast(T("importedToast", "{n} eventos lidos: {c} cartões criados, {u} atualizados.", { n: r.data.total || 0, c: r.data.created || 0, u: r.data.updated || 0 }));
          form.reset();
          await reloadTrip();
          paintFeeds();
        } finally {
          btn.disabled = false;
          btn.removeAttribute("aria-busy");
        }
      };
    }
  }

  root.MyPlanCalendarLinks = { mountCardButtons, renderHub, outlookUrl };
})(typeof window !== "undefined" ? window : globalThis);
