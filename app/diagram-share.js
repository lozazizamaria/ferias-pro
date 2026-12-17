/* ==========================================================================
   Ziza — Enviar cópia de Visage (Bizagi) / Mapa Mental para outro usuário (v192)
   - send({ kind, item }): pede o e-mail e envia uma CÓPIA independente;
   - mountInbox(container, kind, onImport): mostra os recebidos pendentes com
     "Importar neste projeto" / "Recusar".
   Edição em conjunto continua sendo pelo compartilhamento do projeto inteiro.
   ========================================================================== */
(function (root) {
  "use strict";
  if (root.MyPlanDiagramShare) return;
  const T = (k, vars, fb) => (root.MyPlanI18n && typeof root.MyPlanI18n.t === "function") ? root.MyPlanI18n.t(k, vars || null, fb) : String(fb || k).replace(/\{(\w+)\}/g, (_, n) => (vars && vars[n] != null ? vars[n] : ""));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = m => { if (typeof root.toast === "function") root.toast(m); else root.MyPlanUtils?.toast?.(m); };
  const svg = p => `<svg class="mp-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const ICO = {
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'
  };

  async function api(path, method = "GET", body) {
    const res = await fetch(path, {
      method, credentials: "same-origin",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined
    });
    let data = null;
    try { data = await res.json(); } catch {}
    if (!res.ok || !data || !data.ok) throw new Error((data && data.error) || T("dshare.err", null, "Não foi possível concluir o envio."));
    return data;
  }

  /** Pergunta o e-mail e envia a cópia. */
  async function send({ kind, item }) {
    if (!item) return false;
    const ask = root.myplanPromptDialog;
    const label = kind === "bizagi"
      ? T("dshare.labelBz", null, "E-mail da pessoa (conta do Ziza). Ela recebe uma cópia só dela: o que ela mudar não altera o seu fluxo.")
      : T("dshare.labelMm", null, "E-mail da pessoa (conta do Ziza). Ela recebe uma cópia só dela: o que ela mudar não altera o seu mapa.");
    const email = typeof ask === "function"
      ? await ask({ title: T("dshare.title", null, "Enviar cópia"), label, inputType: "email", placeholder: "nome@exemplo.com", submitLabel: T("dshare.send", null, "Enviar cópia") })
      : root.prompt(label);
    if (!email || !String(email).trim()) return false;
    try {
      const r = await api("/api/diagram-shares", "POST", { kind, email: String(email).trim(), item });
      toast(T("dshare.sent", { name: r.toName || String(email).trim() }, "Cópia enviada para {name}. Ela aparece em \"Recebidos\" para a pessoa importar."));
      return true;
    } catch (err) {
      toast(err.message);
      return false;
    }
  }

  /** Lista os recebidos pendentes no topo de `container`. onImport(item) grava no projeto atual. */
  async function mountInbox(container, kind, onImport, opts = {}) {
    if (!container) return;
    let items = [];
    try { items = (await api(`/api/diagram-shares?kind=${encodeURIComponent(kind)}`)).items || []; } catch { return; }
    const old = container.querySelector(".dsh-inbox");
    if (old) old.remove();
    if (!items.length || !container.isConnected) return;
    const canImport = !opts.readOnly;
    const box = document.createElement("section");
    box.className = "dsh-inbox";
    box.innerHTML = `
      <div class="dsh-head">${svg(ICO.inbox)}<b>${esc(T("dshare.inbox", { n: items.length }, "Recebidos ({n})"))}</b>
        <span class="muted small">${esc(kind === "bizagi" ? T("dshare.inboxHintBz", null, "Fluxos que outras pessoas enviaram para você.") : T("dshare.inboxHintMm", null, "Mapas mentais que outras pessoas enviaram para você."))}</span></div>
      <ul class="dsh-list">${items.map(it => `<li data-dsh="${esc(it.id)}">
        <span class="dsh-name"><b>${esc(it.title)}</b><small class="muted">${esc(T("dshare.from", { name: it.fromName }, "de {name}"))}</small></span>
        <span class="dsh-actions">
          <button type="button" class="btn primary small" data-dsh-accept="${esc(it.id)}" ${canImport ? "" : "disabled"}>${svg(ICO.check)} ${esc(T("dshare.import", null, "Importar neste projeto"))}</button>
          <button type="button" class="btn ghost small" data-dsh-decline="${esc(it.id)}">${svg(ICO.x)} ${esc(T("dshare.decline", null, "Recusar"))}</button>
        </span></li>`).join("")}</ul>`;
    container.prepend(box);
    const done = li => { li.remove(); if (!box.querySelector("li")) box.remove(); };
    box.querySelectorAll("[data-dsh-accept]").forEach(b => {
      b.onclick = async () => {
        b.disabled = true;
        try {
          const r = await api(`/api/diagram-shares/${encodeURIComponent(b.dataset.dshAccept)}/accept`, "POST", {});
          if (r.item) await onImport(r.item);
          done(b.closest("li"));
        } catch (err) { toast(err.message); b.disabled = false; }
      };
    });
    box.querySelectorAll("[data-dsh-decline]").forEach(b => {
      b.onclick = async () => {
        b.disabled = true;
        try {
          await api(`/api/diagram-shares/${encodeURIComponent(b.dataset.dshDecline)}/decline`, "POST", {});
          toast(T("dshare.declined", null, "Envio recusado."));
          done(b.closest("li"));
        } catch (err) { toast(err.message); b.disabled = false; }
      };
    });
  }

  root.MyPlanDiagramShare = { send, mountInbox };
})(typeof window !== "undefined" ? window : globalThis);
