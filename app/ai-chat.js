/* ==========================================================================
   Ziza — "Ziza", a IA dentro do app (v167 · v202)
   Botão flutuante redondo (estilo app de mensagens, com ícone de IA) que abre
   uma conversa com a mesma IA do Copiloto do WhatsApp: busca, cria e edita
   cartões, resume projetos e gera arquivos. Usa os mesmos créditos de IA.
   - Saldo e custo sempre visíveis; "sem custo" com a chave Gemini própria.
   - Sabe o projeto (e o cartão) abertos na tela.
   - Links viram botões que abrem o projeto/cartão no próprio app.
   - Ações perigosas pedem confirmação com botões.
   v202:
   - Clipe: um arquivo por mensagem (imagem, PDF e áudio a IA lê; os outros ela anexa a um cartão).
   - Microfone: ditado pelo reconhecimento de voz do navegador (sem custo); onde não existe,
     grava e manda o áudio para a IA.
   - Arquivo de áudio ou documento anexado: botões para gerar a ata (reduzida, média, super completa).
   - Aparência (símbolo, cores, nome, saudação, lado e tamanho) definida pelo Super Admin.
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
  /* símbolos que o Super Admin pode escolher (mesmo estilo de traço) */
  const ICONS = {
    "spark-bubble": ICO_BOT,
    sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/><path d="M5 3v4M3 5h4M19 17v4M17 19h4"/>',
    robot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V5"/><circle cx="12" cy="3.6" r="1.2"/><path d="M9 13.5v1M15 13.5v1"/><path d="M10 17.2h4"/><path d="M2 13v3M22 13v3"/>',
    brain: '<path d="M12 5a3 3 0 0 0-5.6-1.5A3 3 0 0 0 3.5 8a3 3 0 0 0 .5 5.5A3.5 3.5 0 0 0 8 19a3 3 0 0 0 4 1.5V5z"/><path d="M12 5a3 3 0 0 1 5.6-1.5A3 3 0 0 1 20.5 8a3 3 0 0 1-.5 5.5A3.5 3.5 0 0 1 16 19a3 3 0 0 1-4 1.5"/><path d="M8.5 9.5c1 0 1.8.6 2 1.5M15.5 9.5c-1 0-1.8.6-2 1.5"/>',
    wand: '<path d="m14.5 9.5-11 11"/><path d="m13 8 3 3"/><path d="M15 2v3M20 7h-3M18.5 3.5l-2 2M9 3v2M8 4h2M20 13v2M19 14h2"/>',
    star: '<path d="m12 2.8 2.8 5.7 6.3.9-4.6 4.4 1.1 6.3L12 17.1l-5.6 3 1.1-6.3L2.9 9.4l6.3-.9z"/>',
    chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/>',
    headset: '<path d="M3 14v-2a9 9 0 0 1 18 0v2"/><path d="M21 15a2 2 0 0 1-2 2h-1v-6h1a2 2 0 0 1 2 2z"/><path d="M3 15a2 2 0 0 0 2 2h1v-6H5a2 2 0 0 0-2 2z"/><path d="M19 17a4 4 0 0 1-4 4h-2"/>'
  };
  const I = {
    bot: ICO_BOT,
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    open: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    down: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.5-.9-1.6-1.4-2.8-1.4-1.6 0-2.7.8-2.7 2s1.1 1.7 2.7 2.1 2.9.9 2.9 2.2-1.3 2.1-2.9 2.1c-1.3 0-2.5-.6-2.9-1.6M12 6.3v1.5M12 16.2v1.5"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    clip: '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
    mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><path d="M12 17v4"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
    minute: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8M16 17H8M10 9H8"/>'
  };
  const CHAT_FILE_MAX = 15 * 1024 * 1024; // o mesmo limite do servidor
  const FILE_ACCEPT = "image/*,audio/*,.pdf,.txt,.csv,.md,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.mp3,.m4a,.wav,.ogg,.webm,.aac,.flac";
  const S = { open: false, busy: false, loaded: false, msgs: [], bal: null, err: "", file: null, voice: null, look: null };
  let fab = null, panel = null, fileInput = null;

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
  const fileToDataUrl = f => new Promise((resolve, reject) => { const rd = new FileReader(); rd.onload = () => resolve(String(rd.result || "")); rd.onerror = reject; rd.readAsDataURL(f); });
  const fmtSize = n => n >= 1073741824 ? `${(n / 1073741824).toFixed(1)} GB` : n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
  async function sendText(text, opts = {}) {
    let t = String(text || "").trim();
    const file = opts.file !== undefined ? opts.file : S.file;
    if ((!t && !file) || S.busy) return;
    if (file && file.size > CHAT_FILE_MAX) {
      S.err = T("aiChat.fileTooBig", "O arquivo passa de {n} MB e não cabe numa mensagem. Para gerar uma ata, use os botões de ata acima.", { n: Math.round(CHAT_FILE_MAX / 1048576) });
      paint();
      return;
    }
    stopVoice(true);
    S.msgs.forEach(m => { m.confirm = false; });
    S.msgs.push({ role: "user", text: t, fileName: file ? file.name : "" });
    S.file = null;
    S.busy = true;
    S.err = "";
    paint(true);
    try {
      const ctx = root.MyPlanAgendaHost?.context?.() || {};
      const lang = root.MyPlanI18n?.getLang?.() || "";
      const body = { text: t, lang, context: ctx };
      if (file) body.file = { fileName: file.name || "arquivo", mimeType: file.type || "application/octet-stream", dataBase64: await fileToDataUrl(file) };
      const r = await call("POST", body);
      if (r.status === 429) S.err = T("aiChat.errRate", "Muitas mensagens seguidas. Aguarde alguns minutos.");
      else if (r.status === 413) S.err = T("aiChat.fileTooBig", "O arquivo passa de {n} MB e não cabe numa mensagem. Para gerar uma ata, use os botões de ata acima.", { n: Math.round(CHAT_FILE_MAX / 1048576) });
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

  /* ---------- anexo ---------- */
  function pickFile() {
    if (!fileInput) {
      fileInput = doc.createElement("input");
      fileInput.type = "file";
      fileInput.accept = FILE_ACCEPT;
      fileInput.hidden = true;
      fileInput.onchange = () => { const f = fileInput.files && fileInput.files[0]; fileInput.value = ""; if (f) setFile(f); };
      doc.body.appendChild(fileInput);
    }
    fileInput.click();
  }
  function setFile(f) {
    if (!f || !f.size) return;
    S.file = f;
    S.err = "";
    paint(false);
    panel?.querySelector("textarea")?.focus();
  }
  const canMinute = f => Boolean(f && root.MyPlanMinutes?.minuteFromFiles && root.MyPlanMinutes.isMinuteSource?.(f));
  function attachHtml() {
    const f = S.file;
    if (!f) return "";
    const big = f.size > CHAT_FILE_MAX;
    const min = canMinute(f)
      ? `<div class="zc-mins"><span>${svg(I.minute, 14)} ${esc(T("aiChat.minuteFrom", "Gerar ata deste arquivo:"))}</span>
          <button type="button" class="zc-chip" data-zc-minute="summary">${esc(T("minutes.af.sumName", "Reduzida"))}</button>
          <button type="button" class="zc-chip" data-zc-minute="standard">${esc(T("minutes.af.stdName", "Média"))}</button>
          <button type="button" class="zc-chip" data-zc-minute="complete">${esc(T("minutes.af.cplName", "Super completa"))}</button></div>`
      : "";
    return `<div class="zc-att">
        <div class="zc-att-row">${svg(I.file, 16)}<span class="zc-att-nm">${esc(f.name || "arquivo")}</span><small>${esc(fmtSize(f.size))}</small>
          <button type="button" class="zc-att-x" data-zc-unfile aria-label="${esc(T("aiChat.removeFile", "Remover arquivo"))}" title="${esc(T("aiChat.removeFile", "Remover arquivo"))}">${svg(I.x, 15)}</button></div>
        ${big ? `<small class="zc-att-warn">${esc(T("aiChat.fileTooBigShort", "Grande demais para enviar à Ziza (até {n} MB).", { n: Math.round(CHAT_FILE_MAX / 1048576) }))}</small>` : ""}
        ${min}
      </div>`;
  }
  function minuteFromAttached(detail) {
    const f = S.file;
    if (!canMinute(f)) return;
    const ctx = root.MyPlanAgendaHost?.context?.() || {};
    S.file = null;
    const label = { summary: T("minutes.af.sumName", "Reduzida"), standard: T("minutes.af.stdName", "Média"), complete: T("minutes.af.cplName", "Super completa") }[detail] || "";
    S.msgs.push({ role: "user", text: T("aiChat.minuteAsk", "Gerar ata {tipo} a partir de \"{f}\"", { tipo: label.toLowerCase(), f: f.name }), fileName: f.name });
    S.msgs.push({ role: "model", text: T("aiChat.minuteStarted", "Combinado! A ata está sendo gerada e abre no editor de atas{card}. A super completa pode levar de 5 a 15 minutos; dá para continuar usando o app.", { card: ctx.cardId ? T("aiChat.minuteInCard", " do cartão aberto") : "" }) });
    paint(true);
    if (root.innerWidth < 760) toggle(false);
    root.MyPlanMinutes.minuteFromFiles({ cardId: ctx.cardId || "", files: [f], detail });
  }

  /* ---------- voz ---------- */
  const SR = root.SpeechRecognition || root.webkitSpeechRecognition || null;
  const canRecord = () => Boolean(root.navigator?.mediaDevices?.getUserMedia && root.MediaRecorder);
  const SR_LANG = { "pt-BR": "pt-BR", "en-US": "en-US", es: "es-ES", fr: "fr-FR", it: "it-IT", de: "de-DE", "zh-CN": "zh-CN" };
  function startVoice() {
    if (S.voice || S.busy) return;
    const ta = panel?.querySelector("textarea");
    if (!ta) return;
    if (SR) {
      const rec = new SR();
      rec.lang = SR_LANG[root.MyPlanI18n?.getLang?.() || ""] || root.navigator?.language || "pt-BR";
      rec.continuous = true;
      rec.interimResults = true;
      const base = ta.value.trim();
      const v = { rec, base, finals: "" };
      rec.onresult = ev => {
        let interim = "";
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const r = ev.results[i];
          if (r.isFinal) v.finals += (v.finals ? " " : "") + r[0].transcript.trim();
          else interim += r[0].transcript;
        }
        ta.value = [v.base, v.finals, interim.trim()].filter(Boolean).join(" ");
        grow(ta);
      };
      rec.onerror = ev => {
        if (ev.error === "not-allowed" || ev.error === "service-not-allowed") S.err = T("aiChat.micDenied", "O navegador não liberou o microfone. Permita o acesso e tente de novo.");
        stopVoice(true);
      };
      rec.onend = () => { if (S.voice === v) stopVoice(true); };
      S.voice = v;
      try { rec.start(); } catch { S.voice = null; }
      paintFoot();
      return;
    }
    if (!canRecord()) { S.err = T("aiChat.micNone", "Este navegador não tem ditado por voz."); paint(false); return; }
    // sem ditado no navegador: grava e manda o áudio para a IA (usa créditos como mensagem com arquivo)
    root.navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
      const chunks = [];
      const mr = new MediaRecorder(stream);
      const v = { mr, stream, chunks, send: true };
      mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      mr.onstop = () => {
        try { stream.getTracks().forEach(tr => tr.stop()); } catch {}
        const type = mr.mimeType || "audio/webm";
        const blob = new Blob(chunks, { type });
        if (v.send && blob.size > 1200) {
          const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
          const file = new File([blob], `${T("aiChat.voiceName", "mensagem-de-voz")}.${ext}`, { type: type.split(";")[0] });
          sendText(panel?.querySelector("textarea")?.value || "", { file });
          const ta2 = panel?.querySelector("textarea");
          if (ta2) { ta2.value = ""; grow(ta2); }
        }
      };
      S.voice = v;
      mr.start();
      paintFoot();
    }).catch(() => { S.err = T("aiChat.micDenied", "O navegador não liberou o microfone. Permita o acesso e tente de novo."); paint(false); });
  }
  function stopVoice(silent) {
    const v = S.voice;
    if (!v) return;
    S.voice = null;
    if (v.rec) { try { v.rec.stop(); } catch {} }
    if (v.mr) { v.send = !silent; try { v.mr.state !== "inactive" && v.mr.stop(); } catch {} }
    paintFoot();
  }
  const grow = ta => { ta.style.height = "auto"; ta.style.height = `${Math.min(140, ta.scrollHeight)}px`; };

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

  /* ---------- aparência (Super Admin) ---------- */
  const LOOK_DEF = { icon: "spark-bubble", image: "", c1: "#8b6cff", c2: "#6a4bff", c3: "#19b39a", name: "", greeting: "", position: "right", size: "m" };
  const look = () => ({ ...LOOK_DEF, ...(S.look || {}) });
  const zizaName = () => look().name || T("aiChat.name", "Ziza");
  function iconHtml(size) {
    const L = look();
    if (L.icon === "custom" && /^data:image\//.test(L.image)) return `<img class="zc-ico zc-img" src="${esc(L.image)}" width="${size}" height="${size}" alt="">`;
    return svg(ICONS[L.icon] || ICO_BOT, size);
  }
  function applyLook() {
    const L = look();
    [fab, panel].forEach(el => {
      if (!el) return;
      el.style.setProperty("--zc-c1", L.c1);
      el.style.setProperty("--zc-c2", L.c2);
      el.style.setProperty("--zc-c3", L.c3);
      el.classList.toggle("zc-left", L.position === "left");
    });
    if (fab) {
      fab.classList.toggle("zc-s", L.size === "s");
      fab.classList.toggle("zc-l", L.size === "l");
      fab.innerHTML = iconHtml(L.size === "l" ? 32 : L.size === "s" ? 24 : 28);
      fab.setAttribute("aria-label", T("aiChat.openNamed", "Conversar com {name} (IA)", { name: zizaName() }));
      fab.title = fab.getAttribute("aria-label");
    }
    if (panel) {
      panel.classList.toggle("zc-pl", L.size === "l");
      panel.classList.toggle("zc-ps", L.size === "s");
      const logo = panel.querySelector(".zc-logo");
      if (logo) logo.innerHTML = iconHtml(22);
      const nm = panel.querySelector(".zc-title b");
      if (nm) nm.textContent = zizaName();
      panel.setAttribute("aria-label", zizaName());
    }
    placeSide();
  }
  /* à esquerda, no computador: depois da barra lateral (que pode recolher) */
  let sideObs = null;
  function placeSide() {
    const left = look().position === "left";
    const nav = doc.getElementById("appNavShell");
    let x = "";
    if (left && nav && root.innerWidth > 768) {
      const r = nav.getBoundingClientRect();
      if (r.height > root.innerHeight * 0.6 && r.left < 40 && r.width < root.innerWidth / 2) x = `${Math.round(r.right + 16)}px`;
    }
    [fab, panel].forEach(el => { if (el) el.style.left = left ? x : ""; });
    if (left && nav && !sideObs && root.ResizeObserver) { sideObs = new ResizeObserver(placeSide); sideObs.observe(nav); }
  }
  root.addEventListener("resize", () => { if (look().position === "left") placeSide(); });
  async function loadLook() {
    try {
      const r = await fetch("/api/ziza-look", { credentials: "same-origin", cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      if (j && j.look) { S.look = j.look; applyLook(); if (S.open) paint(false); }
    } catch {}
  }

  /* ---------- tela ---------- */
  function balanceChip() {
    const b = S.bal;
    if (!b) return "";
    const label = b.exempt ? T("aiChat.exempt", "Créditos ilimitados") : b.byok ? T("aiChat.byok", "Sua chave Gemini: sem custo") : T("aiChat.balance", "{n} créditos", { n: Number(b.balance).toLocaleString(root.MyPlanI18n?.getLang?.() || undefined) });
    return `<span class="zc-bal ${!b.exempt && !b.byok && b.balance < (b.costs?.text || 20) ? "is-low" : ""}" title="${esc(T("aiChat.balanceTip", "Saldo de créditos de IA"))}">${svg(I.coin, 14)}<span>${esc(label)}</span></span>`;
  }
  const avatar = () => `<span class="zc-av">${iconHtml(16)}</span>`;
  function msgHtml(m) {
    if (m.role === "user") {
      const fileTag = m.fileName ? `<span class="zc-ufile">${svg(I.clip, 13)}<span>${esc(m.fileName)}</span></span>` : "";
      const txt = m.text && !(m.fileName && m.text === `[${m.fileName}]`) ? esc(m.text).replace(/\n/g, "<br>") : "";
      return `<div class="zc-msg zc-me"><div class="zc-bubble">${fileTag}${txt}</div></div>`;
    }
    const files = (m.files || []).map(f => f.tooLarge
      ? `<span class="zc-file is-off">${svg(I.down, 15)}<span>${esc(f.name)} · ${esc(T("aiChat.tooLarge", "grande demais para baixar aqui"))}</span></span>`
      : `<a class="zc-file" href="${esc(f.url || f.dataUrl)}" download="${esc(f.name)}" target="_blank" rel="noopener">${svg(I.down, 15)}<span>${esc(f.name)}</span></a>`).join("");
    const acts = m.confirm
      ? `<div class="zc-acts"><button type="button" class="zc-chip zc-yes" data-zc-say="${esc(T("aiChat.confirmYesMsg", "Sim, pode fazer."))}">${svg(I.check, 15)}<span>${esc(T("aiChat.confirmYes", "Sim, pode fazer"))}</span></button><button type="button" class="zc-chip" data-zc-say="${esc(T("aiChat.confirmNoMsg", "Não, cancele."))}">${esc(T("aiChat.confirmNo", "Cancelar"))}</button></div>`
      : m.paywall ? `<div class="zc-acts"><button type="button" class="zc-chip zc-yes" data-zc-buy>${svg(I.coin, 15)}<span>${esc(T("aiChat.buy", "Comprar créditos"))}</span></button></div>` : "";
    const meta = m.charged ? `<small class="zc-meta">${esc(T("aiChat.charged", "{n} créditos usados", { n: m.charged }))}</small>` : "";
    return `<div class="zc-msg zc-ai">${avatar()}<div class="zc-col"><div class="zc-bubble">${richText(m.text)}${files ? `<div class="zc-files">${files}</div>` : ""}</div>${acts}${meta}</div></div>`;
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
  function paintFoot() {
    if (!panel) return;
    const mic = panel.querySelector("[data-zc-mic]");
    if (mic) {
      const on = Boolean(S.voice);
      mic.classList.toggle("is-on", on);
      mic.innerHTML = svg(on ? I.stop : I.mic, 18);
      const lbl = on ? T("aiChat.micStop", "Parar de ouvir") : T("aiChat.mic", "Falar (digitação por voz)");
      mic.title = lbl;
      mic.setAttribute("aria-label", lbl);
      mic.setAttribute("aria-pressed", on ? "true" : "false");
    }
    const att = panel.querySelector(".zc-attbox");
    if (att) att.innerHTML = attachHtml();
    const note = panel.querySelector(".zc-note");
    if (note) {
      const b = S.bal;
      const cost = b && !b.exempt && !b.byok
        ? (S.file ? T("aiChat.costFile", "Mensagem com arquivo usa a partir de {n} créditos", { n: b.costs?.media || 40 }) : T("aiChat.cost", "Cada mensagem usa a partir de {n} créditos", { n: b.costs?.text || 20 }))
        : "";
      note.textContent = S.voice ? T("aiChat.listening", "Ouvindo… fale e toque no quadrado para parar.") : cost;
    }
    const sendBtn = panel.querySelector("[data-zc-send]");
    if (sendBtn) sendBtn.disabled = S.busy;
  }
  function paint(scroll) {
    if (!panel) return;
    const body = panel.querySelector(".zc-body");
    const head = panel.querySelector(".zc-sub");
    if (head) head.innerHTML = balanceChip() || esc(T("aiChat.subtitle", "Assistente de IA"));
    const hello = look().greeting || T("aiChat.hello", "Olá! Sou a Ziza, a IA do app. Posso buscar, criar e editar cartões, resumir projetos e gerar calendários e relatórios. O que você precisa?");
    body.innerHTML = `<div class="zc-msg zc-ai">${avatar()}<div class="zc-col"><div class="zc-bubble">${esc(hello)}</div></div></div>`
      + (S.msgs.length ? "" : suggestions())
      + S.msgs.map(msgHtml).join("")
      + (S.busy ? `<div class="zc-msg zc-ai">${avatar()}<div class="zc-bubble zc-typing" aria-label="${esc(T("aiChat.typingNamed", "{name} está pensando…", { name: zizaName() }))}"><i></i><i></i><i></i></div></div>` : "")
      + (S.err ? `<div class="zc-err" role="alert">${esc(S.err)}</div>` : "");
    paintFoot();
    if (scroll !== false) body.scrollTop = body.scrollHeight;
  }

  function build() {
    if (fab) return;
    fab = doc.createElement("button");
    fab.type = "button";
    fab.className = "zc-fab ai-chat-fab";
    fab.hidden = true;
    fab.onclick = () => toggle(true);
    doc.body.appendChild(fab);

    panel = doc.createElement("section");
    panel.className = "zc-panel";
    panel.hidden = true;
    panel.setAttribute("role", "dialog");
    panel.innerHTML = `
      <header class="zc-head">
        <span class="zc-logo"></span>
        <div class="zc-title"><b></b><span class="zc-sub"></span></div>
        <button type="button" class="zc-hbtn" data-zc-new title="${esc(T("aiChat.newChat", "Nova conversa"))}" aria-label="${esc(T("aiChat.newChat", "Nova conversa"))}">${svg(I.plus, 18)}</button>
        <button type="button" class="zc-hbtn" data-zc-close title="${esc(T("aiChat.close", "Fechar"))}" aria-label="${esc(T("aiChat.close", "Fechar"))}">${svg(I.x, 18)}</button>
      </header>
      <div class="zc-body" aria-live="polite"></div>
      <footer class="zc-foot">
        <div class="zc-attbox"></div>
        <div class="zc-input">
          <button type="button" class="zc-tool" data-zc-clip title="${esc(T("aiChat.attach", "Anexar arquivo"))}" aria-label="${esc(T("aiChat.attach", "Anexar arquivo"))}">${svg(I.clip, 18)}</button>
          <textarea rows="1" maxlength="4000" placeholder="${esc(T("aiChat.placeholder", "Pergunte ou peça algo…"))}" aria-label="${esc(T("aiChat.placeholder", "Pergunte ou peça algo…"))}"></textarea>
          <button type="button" class="zc-tool" data-zc-mic></button>
          <button type="button" class="zc-send" data-zc-send aria-label="${esc(T("aiChat.send", "Enviar"))}" title="${esc(T("aiChat.send", "Enviar"))}">${svg(I.send, 18)}</button>
        </div>
        <small class="zc-note"></small>
      </footer>`;
    doc.body.appendChild(panel);
    applyLook();
    const ta = panel.querySelector("textarea");
    const submit = () => { const v = ta.value; if ((!v.trim() && !S.file) || S.busy) return; ta.value = ""; grow(ta); sendText(v); };
    ta.addEventListener("input", () => grow(ta));
    ta.addEventListener("keydown", ev => {
      if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing && !root.matchMedia?.("(pointer: coarse)").matches) { ev.preventDefault(); submit(); }
      if (ev.key === "Escape") toggle(false);
    });
    ta.addEventListener("paste", ev => {
      const f = [...(ev.clipboardData?.files || [])][0];
      if (f) { ev.preventDefault(); setFile(f); }
    });
    panel.addEventListener("dragover", ev => { if ([...(ev.dataTransfer?.types || [])].includes("Files")) { ev.preventDefault(); panel.classList.add("is-drop"); } });
    panel.addEventListener("dragleave", ev => { if (!panel.contains(ev.relatedTarget)) panel.classList.remove("is-drop"); });
    panel.addEventListener("drop", ev => {
      panel.classList.remove("is-drop");
      const f = ev.dataTransfer?.files?.[0];
      if (f) { ev.preventDefault(); ev.stopPropagation(); setFile(f); }
    });
    panel.addEventListener("click", async ev => {
      const t = ev.target;
      if (t.closest("[data-zc-close]")) return toggle(false);
      if (t.closest("[data-zc-send]")) return submit();
      if (t.closest("[data-zc-clip]")) return pickFile();
      if (t.closest("[data-zc-mic]")) return S.voice ? stopVoice(false) : startVoice();
      if (t.closest("[data-zc-unfile]")) { S.file = null; S.err = ""; return paint(false); }
      const mn = t.closest("[data-zc-minute]");
      if (mn) return minuteFromAttached(mn.dataset.zcMinute);
      if (t.closest("[data-zc-new]")) {
        if (S.busy || (S.msgs.length && !root.confirm(T("aiChat.newConfirm", "Começar uma nova conversa? A atual será apagada.")))) return;
        S.msgs = []; S.err = ""; S.file = null; paint();
        try { await call("DELETE"); } catch {}
        return;
      }
      const say = t.closest("[data-zc-say]");
      if (say) return sendText(say.dataset.zcSay, { file: null });
      const fill = t.closest("[data-zc-fill]");
      if (fill) { ta.value = fill.dataset.zcFill; grow(ta); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); return; }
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
    if (!S.open) stopVoice(true);
    if (S.open) {
      paint();
      if (!S.loaded) load();
      if (!root.matchMedia?.("(pointer: coarse)").matches) setTimeout(() => panel.querySelector("textarea")?.focus(), 60);
    }
  }

  /* o botão só aparece com o app aberto (depois do login) e some no Caderno de Reunião */
  let lookLoaded = false;
  function syncVisible() {
    build();
    const shell = doc.getElementById("appShell");
    const show = Boolean(shell && !shell.hidden && root.FeriasApi?.getUser?.() && !doc.body.classList.contains("nb-open"));
    fab.hidden = !show;
    if (show && !lookLoaded) { lookLoaded = true; loadLook(); }
    if (!show && S.open) toggle(false);
  }
  function init() {
    syncVisible();
    const mo = new MutationObserver(syncVisible);
    const shell = doc.getElementById("appShell");
    if (shell) mo.observe(shell, { attributes: true, attributeFilter: ["hidden"] });
    mo.observe(doc.body, { attributes: true, attributeFilter: ["class"] });
    root.addEventListener("myplan:langchange", () => { if (fab) { stopVoice(true); fab.remove(); panel.remove(); fab = panel = null; syncVisible(); } });
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init); else init();

  root.MyPlanAiChat = {
    open: () => toggle(true), close: () => toggle(false), send: sendText, _state: S,
    ICONS, LOOK_DEFAULTS: LOOK_DEF,
    /* o painel do Super Admin chama depois de salvar, e a prévia usa a mesma regra */
    setLook(l) { S.look = l ? { ...l } : null; applyLook(); if (S.open) paint(false); },
    iconSvg: (id, size = 24) => svg(ICONS[id] || ICO_BOT, size)
  };
})(typeof window !== "undefined" ? window : this);
