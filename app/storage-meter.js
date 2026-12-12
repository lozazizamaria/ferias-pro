/* ===== My Plan v132 — Barra de armazenamento do projeto (Documentos e Gestão) =====
 * Barra discreta: largura = limite do plano do dono do projeto; segmentos coloridos por tipo
 * (documentos, imagens, áudio/vídeo, outros arquivos, cartões, documentos ricos, demais dados,
 * outros projetos da conta). Mostra MB/GB e porcentagem.
 */
(function (root) {
  "use strict";
  const MOUNTS = [
    { view: "view-pro-docs", place: "top" },
    { view: "view-pro-hub", place: "top" }
  ];
  const CATS = [
    { key: "documents", color: "#2563eb", label: ["storage.documents", "Documentos (PDF, Office)"] },
    { key: "images", color: "#16a34a", label: ["storage.images", "Imagens"] },
    { key: "media", color: "#db2777", label: ["storage.media", "Áudio e vídeo"] },
    { key: "files", color: "#f59e0b", label: ["storage.files", "Outros arquivos"] },
    { key: "cards", color: "#7c3aed", label: ["storage.cards", "Cartões"] },
    { key: "docs", color: "#0891b2", label: ["storage.docs", "Editor de documentos"] },
    { key: "data", color: "#64748b", label: ["storage.data", "Demais dados"] },
    { key: "other", color: "#cbd5e1", label: ["storage.otherProjects", "Outros projetos da conta"] }
  ];
  const cache = new Map(); // tripId -> { at, data }
  const TTL = 60000;

  const T = (k, fb, vars) => {
    const v = root.MyPlanI18n?.t ? root.MyPlanI18n.t(k, vars || null, fb) : fb;
    const out = v && v !== k ? v : fb;
    return vars ? String(out).replace(/\{(\w+)\}/g, (m, n) => (vars[n] ?? m)) : out;
  };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function fmtBytes(n) {
    const b = Math.max(0, Number(n) || 0);
    if (b >= 1073741824) return `${(b / 1073741824).toFixed(b >= 10737418240 ? 1 : 2)} GB`;
    if (b >= 1048576) return `${(b / 1048576).toFixed(b >= 104857600 ? 0 : 1)} MB`;
    if (b >= 1024) return `${Math.round(b / 1024)} KB`;
    return `${b} B`;
  }

  function activeTrip() {
    try { return root.MyPlanActiveTrip?.() || root.MyPlanHubCore?.getActiveTrip?.() || null; } catch { return null; }
  }

  async function load(tripId, force) {
    const hit = cache.get(tripId);
    if (!force && hit && Date.now() - hit.at < TTL) return hit.data;
    const r = await root.fetch(`/api/billing/storage?tripId=${encodeURIComponent(tripId)}`, { credentials: "same-origin" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = await r.json();
    cache.set(tripId, { at: Date.now(), data });
    return data;
  }

  function html(d) {
    const vals = { ...d.categories, other: d.otherProjectsBytes || 0 };
    const total = d.accountBytes || 0;
    const cap = d.unlimited ? Math.max(total, 1) : Math.max(d.limitBytes, 1);
    const pct = d.unlimited ? 0 : Math.min(100, (total / cap) * 100);
    const level = d.unlimited ? "" : pct >= (d.warn?.alertPct || 90) ? " is-alert" : pct >= (d.warn?.warnPct || 70) ? " is-warn" : "";
    const segs = CATS.map(c => {
      const v = vals[c.key] || 0;
      if (!v) return "";
      const w = Math.max(0.4, (v / cap) * 100);
      const lbl = T(c.label[0], c.label[1]);
      return `<span class="sm-seg" style="width:${w.toFixed(3)}%;background:${c.color}" title="${esc(lbl)}: ${esc(fmtBytes(v))}"></span>`;
    }).join("");
    const legend = CATS.filter(c => vals[c.key]).map(c =>
      `<span class="sm-leg"><i style="background:${c.color}"></i>${esc(T(c.label[0], c.label[1]))} <b>${esc(fmtBytes(vals[c.key]))}</b></span>`
    ).join("");
    const head = d.unlimited
      ? T("storage.summaryUnlimited", "{used} usados · ilimitado", { used: fmtBytes(total) })
      : T("storage.summary", "{used} de {limit} ({pct}%)", { used: fmtBytes(total), limit: fmtBytes(d.limitBytes), pct: pct < 1 && total > 0 ? "<1" : Math.round(pct) });
    const projLine = T("storage.thisProject", "Este projeto: {size}", { size: fmtBytes(d.projectBytes) });
    return `
      <div class="sm-row">
        <span class="sm-title"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5"/><path d="M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/></svg>${esc(T("storage.title", "Armazenamento"))}${d.planName ? ` <span class="sm-plan">${esc(d.planName)}</span>` : ""}</span>
        <span class="sm-figs${level}">${esc(head)}</span>
        <span class="sm-proj">${esc(projLine)}</span>
        <button type="button" class="sm-toggle" aria-expanded="false" aria-label="${esc(T("storage.details", "Detalhes"))}" title="${esc(T("storage.details", "Detalhes"))}"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg></button>
      </div>
      <div class="sm-bar${level}" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}" aria-label="${esc(T("storage.title", "Armazenamento"))}">${segs}</div>
      <div class="sm-legend" hidden>${legend}</div>`;
  }

  function ensureHost(section) {
    let host = section.querySelector(":scope > .storage-meter");
    if (!host) {
      host = document.createElement("div");
      host.className = "storage-meter";
      host.setAttribute("aria-live", "polite");
      section.insertBefore(host, section.firstChild);
    } else if (host !== section.firstElementChild) {
      section.insertBefore(host, section.firstChild);
    }
    return host;
  }

  async function renderInto(section, force) {
    const trip = activeTrip();
    if (!trip || !trip.id) { section.querySelector(":scope > .storage-meter")?.remove(); return; }
    const host = ensureHost(section);
    host.dataset.trip = trip.id;
    try {
      const d = await load(trip.id, force);
      if (host.dataset.trip !== trip.id) return;
      const open = host.querySelector(".sm-legend") && !host.querySelector(".sm-legend").hidden;
      host.innerHTML = html(d);
      const btn = host.querySelector(".sm-toggle");
      const leg = host.querySelector(".sm-legend");
      if (open) { leg.hidden = false; btn.setAttribute("aria-expanded", "true"); host.classList.add("is-open"); }
      btn.onclick = () => {
        const nx = leg.hidden;
        leg.hidden = !nx;
        btn.setAttribute("aria-expanded", String(nx));
        host.classList.toggle("is-open", nx);
      };
    } catch {
      host.remove();
    }
  }

  function refreshVisible(force) {
    for (const m of MOUNTS) {
      const sec = document.getElementById(m.view);
      if (sec && sec.classList.contains("active")) renderInto(sec, force);
    }
  }

  function setup() {
    for (const m of MOUNTS) {
      const sec = document.getElementById(m.view);
      if (!sec) continue;
      new MutationObserver(muts => {
        if (!sec.classList.contains("active")) return;
        const classChange = muts.some(x => x.type === "attributes");
        const lostHost = !sec.querySelector(":scope > .storage-meter");
        if (classChange || lostHost) renderInto(sec, false);
      }).observe(sec, { attributes: true, attributeFilter: ["class"], childList: true });
    }
    // Uploads e exclusões mudam o uso: recarrega ao voltar o foco e a cada 2 min com a aba visível
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshVisible(true); });
    setInterval(() => { if (!document.hidden) refreshVisible(true); }, 120000);
    refreshVisible(false);
  }

  root.MyPlanStorageMeter = { refresh: () => refreshVisible(true), fmtBytes, _html: html };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setup);
  else setup();
})(window);
