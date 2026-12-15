/* ==========================================================================
   Ziza — Compartilhar cartão pelo WhatsApp (v160)
   Menu do ícone de WhatsApp no cartão (Modo Profissional e Pessoal):
   - Enviar resumo: título, situação, datas, responsáveis, prioridade, local,
     etiquetas, checklist, observações, anexos e o link do cartão;
   - Compartilhar link: só o título e o link direto do cartão;
   - Copiar link.
   ========================================================================== */
(function (root) {
  "use strict";
  if (root.MyPlanCardShare) return;
  const doc = root.document;
  const T = (k, fb, vars) => {
    const v = root.MyPlanI18n?.t ? root.MyPlanI18n.t(`cardShare.${k}`, vars || null, fb) : fb;
    const out = v && v !== `cardShare.${k}` ? v : fb;
    return String(out).replace(/\{(\w+)\}/g, (_, x) => (vars && vars[x] != null ? vars[x] : ""));
  };
  const ICO = {
    summary: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'
  };
  const svg = p => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function cardLink(trip, card, mode) {
    if (!trip?.id || !card?.id || String(trip.id).startsWith("local_")) return "";
    const q = new URLSearchParams({ project: trip.id, mode: mode === "professional" ? "professional" : "personal", card: card.id });
    return `${root.location.origin}/?${q.toString()}`;
  }
  function fmtDate(iso, time) {
    if (!/^\d{4}-\d{2}-\d{2}/.test(String(iso || ""))) return "";
    const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
    let out = "";
    try { out = new Date(y, m - 1, d).toLocaleDateString(root.MyPlanI18n?.getLang?.() || undefined, { weekday: "short", day: "2-digit", month: "short", year: "numeric" }); }
    catch { out = `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`; }
    return time ? `${out} ${time}` : out;
  }
  /** Texto completo do cartão para o WhatsApp (formatação *negrito* / _itálico_). */
  function buildSummary({ trip, card, mode, listName = "", done = false }) {
    const a = card || {};
    const L = [];
    L.push(`*${String(a.name || T("untitled", "Cartão")).trim()}*`);
    const meta = [a.type, listName].filter(Boolean).join(" · ");
    if (meta) L.push(`_${meta}_`);
    const info = [];
    info.push(`${T("status", "Situação")}: ${done ? T("done", "Concluído") : T("openStatus", "Em aberto")}${Number(a.progress) > 0 && Number(a.progress) < 100 ? ` (${Math.round(a.progress)}%)` : ""}`);
    const s = fmtDate(a.start, a.startTime), e = fmtDate(a.end, a.endTime);
    if (s && e && (a.end !== a.start || (a.endTime && a.endTime !== a.startTime))) info.push(`${T("when", "Quando")}: ${s} → ${e}`);
    else if (s) info.push(`${T("when", "Quando")}: ${s}`);
    if (a.assignee) info.push(`${T("assignee", "Responsável")}: ${a.assignee}`);
    if (a.priority) info.push(`${T("priority", "Prioridade")}: ${a.priority}`);
    if (a.location) info.push(`${T("location", "Local")}: ${a.location}`);
    if (a.meetUrl || a.meetingUrl) info.push(`${T("meeting", "Reunião")}: ${a.meetUrl || a.meetingUrl}`);
    const tags = (Array.isArray(a.tags) ? a.tags : []).filter(Boolean);
    if (tags.length) info.push(`${T("tags", "Etiquetas")}: ${tags.join(", ")}`);
    L.push(info.join("\n"));
    const subs = Array.isArray(a.subtasks) ? a.subtasks.filter(Boolean) : [];
    if (subs.length) {
      const doneN = subs.filter(x => x.done || x.completed).length;
      const lines = subs.slice(0, 12).map(x => `${x.done || x.completed ? "[x]" : "[ ]"} ${String(x.text || x.title || x.name || "").trim()}`);
      if (subs.length > 12) lines.push(T("more", "… e mais {n}", { n: subs.length - 12 }));
      L.push(`*${T("checklist", "Checklist")}* (${doneN}/${subs.length})\n${lines.join("\n")}`);
    }
    const notes = String(a.notes || "").replace(/\n{3,}/g, "\n\n").trim();
    if (notes) L.push(`*${T("notes", "Observações")}*\n${notes.length > 900 ? notes.slice(0, 900).trimEnd() + "…" : notes}`);
    const atts = (Array.isArray(a.attachments) ? a.attachments.length : 0) + (Array.isArray(a.tickets) ? a.tickets.filter(t => t && (t.fileName || t.url)).length : 0);
    if (atts) L.push(T("attachments", "{n} anexo(s) no cartão", { n: atts }));
    const link = cardLink(trip, a, mode);
    if (link) L.push(`${T("open", "Abrir no Ziza")}: ${link}`);
    return L.filter(Boolean).join("\n\n");
  }
  function buildLinkText({ trip, card, mode }) {
    const link = cardLink(trip, card, mode);
    return [`*${String(card?.name || T("untitled", "Cartão")).trim()}*`, link || ""].filter(Boolean).join("\n");
  }
  function openWa(text) {
    if (root.MyPlanUtils?.openWhatsApp) return root.MyPlanUtils.openWhatsApp(text);
    root.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  }
  async function copy(text) {
    try { await root.navigator.clipboard.writeText(text); return true; }
    catch {
      const ta = doc.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      doc.body.appendChild(ta); ta.select();
      let ok = false; try { ok = doc.execCommand("copy"); } catch {}
      ta.remove(); return ok;
    }
  }

  let menu = null;
  function close() {
    if (!menu) return;
    try { menu.hidePopover?.(); } catch {}
    menu.remove();
    menu = null;
    doc.removeEventListener("pointerdown", outside, true);
    doc.removeEventListener("keydown", onKey, true);
  }
  function outside(e) { if (menu && !menu.contains(e.target)) close(); }
  function onKey(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } }

  /** Abre o menu junto ao botão. getInfo() devolve { trip, card, mode, listName, done } na hora do clique. */
  function open(anchor, getInfo) {
    close();
    const info = typeof getInfo === "function" ? getInfo() : getInfo;
    if (!info || !info.card) return;
    const hasLink = Boolean(cardLink(info.trip, info.card, info.mode));
    menu = doc.createElement("div");
    menu.className = "card-share-menu";
    menu.setAttribute("role", "menu");
    const hostDlg = anchor.closest?.("dialog[open]") || null;
    if (!hostDlg && "showPopover" in HTMLElement.prototype) menu.setAttribute("popover", "manual");
    menu.innerHTML = `
      <button type="button" role="menuitem" data-cs="summary">${svg(ICO.summary)}<span><b>${esc(T("sendSummary", "Enviar resumo"))}</b><small>${esc(T("sendSummaryHint", "Todos os detalhes do cartão e o link"))}</small></span></button>
      <button type="button" role="menuitem" data-cs="link" ${hasLink ? "" : "disabled"}>${svg(ICO.link)}<span><b>${esc(T("shareLink", "Compartilhar link"))}</b><small>${esc(hasLink ? T("shareLinkHint", "Só o título e o link do cartão") : T("needSave", "Salve o cartão para gerar o link"))}</small></span></button>
      <button type="button" role="menuitem" data-cs="copy" ${hasLink ? "" : "disabled"}>${svg(ICO.copy)}<span><b>${esc(T("copyLink", "Copiar link"))}</b></span></button>`;
    (hostDlg || doc.body).appendChild(menu);
    if (!hostDlg) { try { menu.showPopover?.(); } catch {} }
    const r = anchor.getBoundingClientRect();
    const w = Math.min(280, root.innerWidth - 16);
    menu.style.width = w + "px";
    const left = Math.max(8, Math.min(root.innerWidth - w - 8, r.right - w));
    const h = menu.offsetHeight || 160;
    const top = r.bottom + 6 + h > root.innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6;
    menu.style.left = left + "px";
    menu.style.top = top + "px";
    // dentro de uma janela com transform, "fixed" é relativo à janela: corrige a posição medida
    const got = menu.getBoundingClientRect();
    if (Math.abs(got.left - left) > 1 || Math.abs(got.top - top) > 1) {
      menu.style.left = (2 * left - got.left) + "px";
      menu.style.top = (2 * top - got.top) + "px";
    }
    menu.querySelector("button:not([disabled])")?.focus();
    menu.addEventListener("click", async e => {
      const b = e.target.closest("[data-cs]");
      if (!b || b.disabled) return;
      const fresh = typeof getInfo === "function" ? getInfo() : info;
      const act = b.dataset.cs;
      close();
      if (act === "summary") openWa(buildSummary(fresh));
      else if (act === "link") openWa(buildLinkText(fresh));
      else if (act === "copy") {
        const ok = await copy(cardLink(fresh.trip, fresh.card, fresh.mode));
        if (typeof root.toast === "function") root.toast(ok ? T("copied", "Link copiado.") : T("copyFail", "Não foi possível copiar."));
      }
    });
    setTimeout(() => {
      doc.addEventListener("pointerdown", outside, true);
      doc.addEventListener("keydown", onKey, true);
    }, 0);
  }

  root.MyPlanCardShare = { open, close, buildSummary, buildLinkText, cardLink };
  if (typeof module !== "undefined" && module.exports) module.exports = root.MyPlanCardShare;
})(typeof window !== "undefined" ? window : globalThis);
