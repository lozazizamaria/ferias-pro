/* ==========================================================================
   Ziza — "Ziza", a IA dentro do app (v167)
   Botão flutuante redondo (estilo app de mensagens, com ícone de IA) que abre
   uma conversa com a mesma IA do Copiloto do WhatsApp: busca, cria e edita
   cartões, resume projetos e gera arquivos. Usa os mesmos créditos de IA.
   - Saldo e custo sempre visíveis; "sem custo" com a chave Gemini própria.
   - Sabe o projeto (e o cartão) abertos na tela.
   - Links viram botões que abrem o projeto/cartão no próprio app.
   - Ações perigosas pedem confirmação com botões.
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
  const svg = (inner, size = 20) => `<svg class="zc-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  // balão redondo de conversa (com "rabinho") + brilhos de IA
  const ICO_BOT = '<path d="M12 3.2a8.6 8.6 0 0 0-7.4 13l-1.3 4.6 4.7-1.2A8.6 8.6 0 1 0 12 3.2z"/><path d="M12 7.6l.95 2.4 2.4.95-2.4.95L12 14.3l-.95-2.4-2.4-.95 2.4-.95z"/><path d="M16.3 6.4v1.6M15.5 7.2h1.6"/>';
  const I = {
    bot: ICO_BOT,
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    open: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    down: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.5-.9-1.6-1.4-2.8-1.4-1.6 0-2.7.8-2.7 2s1.1 1.7 2.7 2.1 2.9.9 2.9 2.2-1.3 2.1-2.9 2.1c-1.3 0-2.5-.6-2.9-1.6M12 6.3v1.5M12 16.2v1.5"/>',
    check: '<path d="M20 6 9 17l-5-5"/>'
  };
  const S = { open: false, busy: false, loaded: false, msgs: [], bal: null, err: "" };
  let fab = null, panel = null;

  /* ---------- servidor ---------- */
  async function call(method, body) {
    const lang = root.MyPlanI18n?.getLang?.() || "";
    const res = await fetch("/api/whatsapp/app-chat", {
      method, credentials: "same-origin", cache: "no-store",
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(lang ? { "X-MyPlan-Lang": lang } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    let data = null;
    try { data = await res.json(); } catch {}
    return { ok: res.ok, status: res.status, data: data || {} };
  }
  function keepBalance(d) {
    if (d && typeof d.balance === "number") S.bal = { balance: d.balance, exempt: d.exempt, byok: d.byok, ai: d.ai, costs: d.costs || { text: 20, media: 40 } };
  }
  async function load() {
    try {
      const r = await call("GET");
      if (r.ok) {
        keepBalance(r.data);
        if (!S.msgs.length) S.msgs = (r.data.history || []).map(h => ({ role: h.role, text: h.text }));
        S.loaded = true;
      }
    } catch {}
    paint();
  }
  async function sendText(text) {
    const t = String(text || "").trim();
    if (!t || S.busy) return;
    S.msgs.forEach(m => { m.confirm = false; });
    S.msgs.push({ role: "user", text: t });
    S.busy = true;
    S.err = "";
    paint(true);
    try {
      const ctx = root.MyPlanAgendaHost?.context?.() || {};
      const lang = root.MyPlanI18n?.getLang?.() || "";
      const r = await call("POST", { text: t, lang, context: ctx });
      if (r.status === 429) S.err = T("aiChat.errRate", "Muitas mensagens seguidas. Aguarde alguns minutos.");
      else if (!r.ok) S.err = T("aiChat.errAi", "A IA não conseguiu responder agora. Tente de novo.");
      else {
        keepBalance(r.data);
        S.msgs.push({ role: "model", text: r.data.reply || "", files: r.data.files || [], confirm: Boolean(r.data.confirm), paywall: r.data.status === "paywall", charged: r.data.charged || 0 });
        if ((r.data.changed || []).length) { try { await root.FeriasApi?.syncNow?.(); } catch {} }
      }
    } catch {
      S.err = T("aiChat.errNet", "Não foi possível falar com a Ziza. Verifique a conexão e tente de novo.");
    }
    S.busy = false;
    paint(true);
  }

  /* ---------- texto da IA → HTML seguro (negrito, quebras, links do app viram botões) ---------- */
  const APP_HOSTS = ["zizaplan.com", "www.zizaplan.com", "myplan.digitalinpulse.com.br"];
  function appLink(u) {
    try {
      const url = new URL(u);
      if (url.host !== root.location.host && !APP_HOSTS.includes(url.host)) return null;
      const project = url.searchParams.get("project");
      if (!project) return null;
      return { project, mode: url.searchParams.get("mode") || "", card: url.searchParams.get("card") || "" };
    } catch { return null; }
  }
  function richText(text) {
    const urlRe = /(https?:\/\/[^\s<>"')\]]+)/g;
    return String(text || "").split("\n").map(line => {
      let html = "";
      let last = 0;
      line.replace(urlRe, (m, u, at) => {
        html += fmt(line.slice(last, at));
        const ln = appLink(u);
        html += ln
          ? `<button type="button" class="zc-link" data-zc-open="${esc(ln.project)}|${esc(ln.mode)}|${esc(ln.card)}">${svg(I.open, 15)}<span>${esc(ln.card ? T("aiChat.openCard", "Abrir cartão") : T("aiChat.openProject", "Abrir projeto"))}</span></button>`
          : `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u)}</a>`;
        last = at + m.length;
        return m;
      });
      html += fmt(line.slice(last));
      return html;
    }).join("<br>");
  }
  const fmt = s => esc(s).replace(/\*([^*\n]{1,200})\*/g, "<b>$1</b>").replace(/(^|\s)_([^_\n]{1,200})_(?=\s|$)/g, "$1<i>$2</i>");

  /* ---------- tela ---------- */
  function balanceChip() {
    const b = S.bal;
    if (!b) return "";
    const label = b.exempt ? T("aiChat.exempt", "Créditos ilimitados") : b.byok ? T("aiChat.byok", "Sua chave Gemini: sem custo") : T("aiChat.balance", "{n} créditos", { n: Number(b.balance).toLocaleString(root.MyPlanI18n?.getLang?.() || undefined) });
    return `<span class="zc-bal ${!b.exempt && !b.byok && b.balance < (b.costs?.text || 20) ? "is-low" : ""}" title="${esc(T("aiChat.balanceTip", "Saldo de créditos de IA"))}">${svg(I.coin, 14)}<span>${esc(label)}</span></span>`;
  }
  function msgHtml(m) {
    if (m.role === "user") return `<div class="zc-msg zc-me"><div class="zc-bubble">${esc(m.text).replace(/\n/g, "<br>")}</div></div>`;
    const files = (m.files || []).map(f => f.tooLarge
      ? `<span class="zc-file is-off">${svg(I.down, 15)}<span>${esc(f.name)} · ${esc(T("aiChat.tooLarge", "grande demais para baixar aqui"))}</span></span>`
      : `<a class="zc-file" href="${esc(f.url || f.dataUrl)}" download="${esc(f.name)}" target="_blank" rel="noopener">${svg(I.down, 15)}<span>${esc(f.name)}</span></a>`).join("");
    const acts = m.confirm
      ? `<div class="zc-acts"><button type="button" class="zc-chip zc-yes" data-zc-say="${esc(T("aiChat.confirmYesMsg", "Sim, pode fazer."))}">${svg(I.check, 15)}<span>${esc(T("aiChat.confirmYes", "Sim, pode fazer"))}</span></button><button type="button" class="zc-chip" data-zc-say="${esc(T("aiChat.confirmNoMsg", "Não, cancele."))}">${esc(T("aiChat.confirmNo", "Cancelar"))}</button></div>`
      : m.paywall ? `<div class="zc-acts"><button type="button" class="zc-chip zc-yes" data-zc-buy>${svg(I.coin, 15)}<span>${esc(T("aiChat.buy", "Comprar créditos"))}</span></button></div>` : "";
    const meta = m.charged ? `<small class="zc-meta">${esc(T("aiChat.charged", "{n} créditos usados", { n: m.charged }))}</small>` : "";
    return `<div class="zc-msg zc-ai"><span class="zc-av">${svg(I.bot, 16)}</span><div class="zc-col"><div class="zc-bubble">${richText(m.text)}${files ? `<div class="zc-files">${files}</div>` : ""}</div>${acts}${meta}</div></div>`;
  }
  function suggestions() {
    const has = Boolean(root.MyPlanAgendaHost?.context?.().tripId);
    const list = [
      [T("aiChat.s1", "O que vence hoje?"), true],
      [T("aiChat.s3", "Quais cartões estão atrasados?"), true],
      ...(has ? [[T("aiChat.s2", "Faça um resumo deste projeto"), true]] : []),
      [T("aiChat.s4", "Crie uma tarefa para amanhã: "), false]
    ];
    return `<div class="zc-sugs">${list.map(([t, send]) => `<button type="button" class="zc-chip" ${send ? `data-zc-say="${esc(t)}"` : `data-zc-fill="${esc(t)}"`}>${esc(t)}</button>`).join("")}</div>`;
  }
  function paint(scroll) {
    if (!panel) return;
    const b = S.bal;
    const cost = b && !b.exempt && !b.byok ? T("aiChat.cost", "Cada mensagem usa a partir de {n} créditos", { n: b.costs?.text || 20 }) : "";
    const body = panel.querySelector(".zc-body");
    const head = panel.querySelector(".zc-sub");
    if (head) head.innerHTML = balanceChip() || esc(T("aiChat.subtitle", "Assistente de IA"));
    body.innerHTML = `<div class="zc-msg zc-ai"><span class="zc-av">${svg(I.bot, 16)}</span><div class="zc-col"><div class="zc-bubble">${esc(T("aiChat.hello", "Olá! Sou a Ziza, a IA do app. Posso buscar, criar e editar cartões, resumir projetos e gerar calendários e relatórios. O que você precisa?"))}</div></div></div>`
      + (S.msgs.length ? "" : suggestions())
      + S.msgs.map(msgHtml).join("")
      + (S.busy ? `<div class="zc-msg zc-ai"><span class="zc-av">${svg(I.bot, 16)}</span><div class="zc-bubble zc-typing" aria-label="${esc(T("aiChat.typing", "Ziza está pensando…"))}"><i></i><i></i><i></i></div></div>` : "")
      + (S.err ? `<div class="zc-err" role="alert">${esc(S.err)}</div>` : "");
    const note = panel.querySelector(".zc-note");
    if (note) note.textContent = cost;
    const sendBtn = panel.querySelector("[data-zc-send]");
    if (sendBtn) sendBtn.disabled = S.busy;
    if (scroll !== false) body.scrollTop = body.scrollHeight;
  }

  function build() {
    if (fab) return;
    fab = doc.createElement("button");
    fab.type = "button";
    fab.className = "zc-fab";
    fab.hidden = true;
    fab.setAttribute("aria-label", T("aiChat.open", "Conversar com a Ziza (IA)"));
    fab.title = T("aiChat.open", "Conversar com a Ziza (IA)");
    fab.innerHTML = svg(I.bot, 28);
    fab.onclick = () => toggle(true);
    doc.body.appendChild(fab);

    panel = doc.createElement("section");
    panel.className = "zc-panel";
    panel.hidden = true;
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", T("aiChat.name", "Ziza"));
    panel.innerHTML = `
      <header class="zc-head">
        <span class="zc-logo">${svg(I.bot, 22)}</span>
        <div class="zc-title"><b>${esc(T("aiChat.name", "Ziza"))}</b><span class="zc-sub"></span></div>
        <button type="button" class="zc-hbtn" data-zc-new title="${esc(T("aiChat.newChat", "Nova conversa"))}" aria-label="${esc(T("aiChat.newChat", "Nova conversa"))}">${svg(I.plus, 18)}</button>
        <button type="button" class="zc-hbtn" data-zc-close title="${esc(T("aiChat.close", "Fechar"))}" aria-label="${esc(T("aiChat.close", "Fechar"))}">${svg(I.x, 18)}</button>
      </header>
      <div class="zc-body" aria-live="polite"></div>
      <footer class="zc-foot">
        <div class="zc-input">
          <textarea rows="1" maxlength="4000" placeholder="${esc(T("aiChat.placeholder", "Pergunte ou peça algo…"))}" aria-label="${esc(T("aiChat.placeholder", "Pergunte ou peça algo…"))}"></textarea>
          <button type="button" class="zc-send" data-zc-send aria-label="${esc(T("aiChat.send", "Enviar"))}" title="${esc(T("aiChat.send", "Enviar"))}">${svg(I.send, 18)}</button>
        </div>
        <small class="zc-note"></small>
      </footer>`;
    doc.body.appendChild(panel);
    const ta = panel.querySelector("textarea");
    const grow = () => { ta.style.height = "auto"; ta.style.height = `${Math.min(140, ta.scrollHeight)}px`; };
    const submit = () => { const v = ta.value; if (!v.trim() || S.busy) return; ta.value = ""; grow(); sendText(v); };
    ta.addEventListener("input", grow);
    ta.addEventListener("keydown", ev => {
      if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing && !root.matchMedia?.("(pointer: coarse)").matches) { ev.preventDefault(); submit(); }
      if (ev.key === "Escape") toggle(false);
    });
    panel.addEventListener("click", async ev => {
      const t = ev.target;
      if (t.closest("[data-zc-close]")) return toggle(false);
      if (t.closest("[data-zc-send]")) return submit();
      if (t.closest("[data-zc-new]")) {
        if (S.busy || (S.msgs.length && !root.confirm(T("aiChat.newConfirm", "Começar uma nova conversa? A atual será apagada.")))) return;
        S.msgs = []; S.err = ""; paint();
        try { await call("DELETE"); } catch {}
        return;
      }
      const say = t.closest("[data-zc-say]");
      if (say) return sendText(say.dataset.zcSay);
      const fill = t.closest("[data-zc-fill]");
      if (fill) { ta.value = fill.dataset.zcFill; grow(); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); return; }
      if (t.closest("[data-zc-buy]")) { if (root.innerWidth < 760) toggle(false); return root.MyPlanBilling?.open ? root.MyPlanBilling.open() : (root.location.href = "/?billing=1"); }
      const op = t.closest("[data-zc-open]");
      if (op) {
        const [project, mode, card] = op.dataset.zcOpen.split("|");
        if (root.innerWidth < 760) toggle(false);
        const H = root.MyPlanAgendaHost;
        if (H?.openLink) { try { await H.openLink(project, mode, card); } catch {} }
        else root.location.href = `/?project=${encodeURIComponent(project)}&mode=${encodeURIComponent(mode)}`;
      }
    });
  }
  function toggle(on) {
    build();
    S.open = Boolean(on);
    panel.hidden = !S.open;
    fab.classList.toggle("is-open", S.open);
    doc.body.classList.toggle("zc-open", S.open);
    if (S.open) {
      paint();
      if (!S.loaded) load();
      if (!root.matchMedia?.("(pointer: coarse)").matches) setTimeout(() => panel.querySelector("textarea")?.focus(), 60);
    }
  }

  /* o botão só aparece com o app aberto (depois do login) e some no Caderno de Reunião */
  function syncVisible() {
    build();
    const shell = doc.getElementById("appShell");
    const show = Boolean(shell && !shell.hidden && root.FeriasApi?.getUser?.() && !doc.body.classList.contains("nb-open"));
    fab.hidden = !show;
    if (!show && S.open) toggle(false);
  }
  function init() {
    syncVisible();
    const mo = new MutationObserver(syncVisible);
    const shell = doc.getElementById("appShell");
    if (shell) mo.observe(shell, { attributes: true, attributeFilter: ["hidden"] });
    mo.observe(doc.body, { attributes: true, attributeFilter: ["class"] });
    root.addEventListener("myplan:langchange", () => { if (fab) { fab.remove(); panel.remove(); fab = panel = null; syncVisible(); } });
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init); else init();

  root.MyPlanAiChat = { open: () => toggle(true), close: () => toggle(false), send: sendText, _state: S };
})(typeof window !== "undefined" ? window : this);
