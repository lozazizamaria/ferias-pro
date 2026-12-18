/* ==========================================================================
   Ziza — Super Admin: Ícone, prévia de links e kit de identidade (v149 / v208)
   Troca o símbolo usado no favicon, nos ícones do app instalado (PWA,
   Android, iPhone), no cabeçalho, na landing e na prévia de links
   (WhatsApp/redes). O servidor gera todos os tamanhos (/api/admin/brand-icon).
   v208: edita o texto da prévia em pt-BR e en-US (com tradução automática
   para o inglês) em /api/admin/brand-share, e baixa o kit completo em
   /api/admin/brand-kit.
   ========================================================================== */
(function (root) {
  "use strict";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const T = (k, fb, vars) => (root.MyPlanI18n?.t ? root.MyPlanI18n.t(`brandAdm.${k}`, vars || null, fb) : fb);
  const SVG = (inner, sz = 15) => `<svg class="mp-ico" viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  const ICO = {
    check: '<polyline points="20 6 9 17 4 12"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    globe: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    reset: '<path d="M3 12a9 9 0 1 0 3-6.7"/><polyline points="3 3 3 9 9 9"/>',
    palette: '<circle cx="13.5" cy="6.5" r="1.5"/><circle cx="17.5" cy="10.5" r="1.5"/><circle cx="8.5" cy="7.5" r="1.5"/><circle cx="6.5" cy="12.5" r="1.5"/><path d="M12 2a10 10 0 0 0 0 20 2 2 0 0 0 2-2v-.5a2 2 0 0 1 2-2h1.5A4.5 4.5 0 0 0 22 13 10 10 0 0 0 12 2z"/>'
  };
  const presetName = p => T("p_" + String(p.id || "").replace(/-/g, "_"), p.name);
  const SHARE_FIELDS = ["title", "description", "brand", "tagline1", "tagline2", "domain"];
  const SHARE_FB = { title: "Título", description: "Descrição", brand: "Palavra grande na imagem", tagline1: "Linha 1 do slogan", tagline2: "Linha 2 do slogan", domain: "Domínio" };
  let host = null;
  let state = null;
  let busy = false;
  let shareState = null;   // { share, defaults, limits, rsvg }
  let shareDraft = null;   // { pt: {...}, en: {...} } — o que está no formulário
  let shareLang = "pt";
  let shareBusy = false;

  async function call(method, body) {
    const r = await fetch("/api/admin/brand-icon", {
      method,
      credentials: "same-origin",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) throw new Error(j.error || `HTTP ${r.status}`);
    return j;
  }

  async function callShare(method, body) {
    const r = await fetch("/api/admin/brand-share", {
      method,
      credentials: "same-origin",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) throw new Error(j.error || `HTTP ${r.status}`);
    return j;
  }

  function toast(msg) {
    if (typeof root.toast === "function") root.toast(msg);
    else if (root.MyPlanSaveFeedback?.showToast) root.MyPlanSaveFeedback.showToast(msg);
  }

  /** Atualiza favicon e logos já abertos na página, sem recarregar. */
  function refreshPageIcons() {
    const bust = `t=${Date.now()}`;
    const fav = document.getElementById("appFaviconLink");
    if (fav && /\/icons\/icon\.svg/.test(fav.getAttribute("href") || "")) fav.setAttribute("href", `/icons/icon.svg?${bust}`);
    document.querySelectorAll('img[src*="icons/icon.svg"]').forEach(img => {
      img.src = img.getAttribute("src").replace(/\?.*$/, "") + `?${bust}`;
    });
    const apple = document.querySelector('link[rel="apple-touch-icon"]');
    if (apple) apple.setAttribute("href", `/icons/apple-touch-icon.png?${bust}`);
  }

  /** Guarda o que foi digitado no formulário de prévia (idioma atual). */
  function captureDraft() {
    if (!host || !shareDraft) return;
    const fields = host.querySelectorAll("[data-share-field]");
    if (!fields.length) return;
    fields.forEach(el => { shareDraft[shareLang][el.dataset.shareField] = el.value; });
  }

  function fieldLabel(k) { return T("sf_" + k, SHARE_FB[k]); }

  function renderShare() {
    if (!shareState || !shareDraft) return "";
    const L = shareLang;
    const d = shareDraft[L];
    const lim = shareState.limits || {};
    const bust = encodeURIComponent(shareState.share.updatedAt || "0");
    const fields = SHARE_FIELDS.map(k => {
      const input = k === "description"
        ? `<textarea rows="3" data-share-field="${k}" maxlength="${lim[k] || 220}">${esc(d[k])}</textarea>`
        : `<input type="text" data-share-field="${k}" value="${esc(d[k])}" maxlength="${lim[k] || 40}">`;
      return `<label class="brand-adm-field${k === "description" ? " is-wide" : ""}"><span>${esc(fieldLabel(k))}</span>${input}</label>`;
    }).join("");
    const autoNote = L === "en" && shareState.share.enAuto
      ? `<small class="muted">${esc(T("shareAutoNote", "Tradução gerada automaticamente. Revise antes de salvar, se quiser."))}</small>`
      : "";
    return `
        <h4>${esc(T("shareHeading", "Prévia do WhatsApp e redes"))}</h4>
        <p class="muted small">${esc(T("shareLead", "Título, descrição e imagem que aparecem quando alguém compartilha o Ziza. Edite em português e em inglês; o inglês pode ser traduzido automaticamente."))}</p>
        <div class="brand-adm-langs" role="tablist">
          <button type="button" role="tab" class="brand-adm-lang${L === "pt" ? " is-active" : ""}" data-share-lang="pt" aria-selected="${L === "pt"}">${esc(T("shareLangPt", "Português (Brasil)"))}</button>
          <button type="button" role="tab" class="brand-adm-lang${L === "en" ? " is-active" : ""}" data-share-lang="en" aria-selected="${L === "en"}">${esc(T("shareLangEn", "English (US)"))}</button>
        </div>
        <div class="brand-adm-share-form">${fields}</div>
        <div class="brand-adm-share-actions">
          ${L === "en" ? `<button type="button" class="btn ghost small" data-share-auto>${SVG(ICO.globe)} ${esc(T("shareAuto", "Traduzir do português automaticamente"))}</button>` : ""}
          <button type="button" class="btn primary small" data-share-save>${SVG(ICO.check)} ${esc(T("shareSave", "Salvar prévia"))}</button>
          ${autoNote}
        </div>
        <div class="brand-adm-share-preview">
          <div class="brand-adm-card-preview" aria-label="${esc(T("previewLabel", "Como aparece ao compartilhar"))}">
            <img src="/icons/${L === "en" ? "og-image-en.png" : "og-image.png"}?b=${bust}" alt="" data-share-img>
            <div class="brand-adm-card-body">
              <strong data-share-live="title">${esc(d.title)}</strong>
              <span data-share-live="description">${esc(d.description)}</span>
              <small data-share-live="domain">${esc(d.domain)}</small>
            </div>
          </div>
          <p class="muted small">${esc(T("previewHint", "A imagem muda ao salvar. O texto acima mostra o que você está editando."))}</p>
        </div>

        <h4>${esc(T("kitHeading", "Kit de identidade visual"))}</h4>
        <p class="muted small">${esc(T("kitLead", "Baixe um ZIP com ícones em SVG e PNG de alta resolução, favicon.ico, prévias de link, cores (JSON e CSS) e os textos da marca em português e inglês."))}</p>
        <div class="brand-adm-foot">
          <button type="button" class="btn primary small" data-kit-download ${shareState.rsvg ? "" : "disabled"}>${SVG(ICO.download)} ${esc(T("kitButton", "Baixar kit completo (ZIP)"))}</button>
        </div>
        ${shareState.rsvg ? "" : `<p class="brand-adm-warn small">${esc(T("kitNoRsvg", "O kit em alta resolução precisa do conversor de imagens (rsvg-convert) neste servidor."))}</p>`}`;
  }

  /** opts.capture: guarda o formulário antes de redesenhar (padrão: sim). */
  function render(opts = {}) {
    if (!host || !state) return;
    if (opts.capture !== false) captureDraft();
    const meta = state.meta;
    const bust = meta?.updatedAt ? encodeURIComponent(meta.updatedAt) : Date.now();
    const curPreset = meta ? (meta.mode === "preset" ? meta.preset : "") : state.defaultPreset;
    const cur = meta?.colors || (state.presets.find(p => p.id === state.defaultPreset) || state.presets[0]);
    const status = !meta
      ? T("statusDefault", "Usando o ícone padrão do Ziza.")
      : meta.mode === "upload"
        ? T("statusUpload", "Usando a imagem enviada: {name}", { name: meta.fileName || "—" })
        : meta.mode === "preset"
          ? T("statusPreset", "Usando o modelo: {name}", { name: presetName(state.presets.find(p => p.id === meta.preset) || { id: meta.preset, name: meta.preset }) })
          : T("statusColors", "Usando cores personalizadas.");
    host.innerHTML = `
      <div class="brand-adm">
        <div class="brand-adm-head">
          <div>
            <h3>${SVG(ICO.palette, 17)} <span>${esc(T("title", "Ícone e favicon do app"))}</span></h3>
            <p class="muted small">${esc(T("lead", "Vale para o favicon do navegador, o ícone do app instalado (Android e iPhone), o cabeçalho, a página inicial e a imagem de prévia de links no WhatsApp e nas redes."))}</p>
          </div>
        </div>

        <div class="brand-adm-preview">
          <figure><img src="/icons/icon.svg?b=${bust}" width="64" height="64" alt=""><figcaption>${esc(T("favicon", "Favicon"))}</figcaption></figure>
          <figure><img src="/icons/icon-192.png?b=${bust}" width="64" height="64" alt=""><figcaption>${esc(T("appIcon", "Ícone do app"))}</figcaption></figure>
          <figure><img src="/icons/icon-maskable-192.png?b=${bust}" width="64" height="64" alt="" class="brand-adm-round"><figcaption>Android</figcaption></figure>
          <figure class="brand-adm-og"><img src="/icons/og-image.png?b=${bust}" width="240" height="126" alt=""><figcaption>${esc(T("linkPreview", "Prévia de links"))}</figcaption></figure>
        </div>
        <p class="muted small brand-adm-status">${esc(status)}</p>
        ${state.rsvg ? "" : `<p class="brand-adm-warn small">${esc(T("noRsvg", "Este servidor não gera PNG (falta o rsvg-convert): só o favicon SVG muda. Envie um PNG de 512×512 para trocar também os ícones do app."))}</p>`}

        <h4>${esc(T("presets", "Modelos prontos"))}</h4>
        <div class="brand-adm-presets" role="list">
          ${state.presets.map(p => `<button type="button" class="brand-adm-preset${p.id === curPreset ? " is-active" : ""}" data-brand-preset="${esc(p.id)}" role="listitem" aria-pressed="${p.id === curPreset}">
            <span class="brand-adm-swatch" style="background:linear-gradient(135deg, ${esc(p.from)}, ${esc(p.to)})"><i style="background:${esc(p.accent)}"></i></span>
            <span>${esc(presetName(p))}</span>${p.id === state.defaultPreset ? `<small class="muted">${esc(T("default", "padrão"))}</small>` : ""}
          </button>`).join("")}
        </div>

        <h4>${esc(T("custom", "Cores personalizadas"))}</h4>
        <div class="brand-adm-colors">
          <label>${esc(T("from", "Início do degradê"))}<input type="color" data-brand-c="from" value="${esc(cur.from)}"></label>
          <label>${esc(T("to", "Fim do degradê"))}<input type="color" data-brand-c="to" value="${esc(cur.to)}"></label>
          <label>${esc(T("accent", "Ponto de destaque"))}<input type="color" data-brand-c="accent" value="${esc(cur.accent)}"></label>
          <button type="button" class="btn primary small" data-brand-apply-colors>${SVG(ICO.check)} ${esc(T("applyColors", "Aplicar cores"))}</button>
        </div>

        <h4>${esc(T("upload", "Enviar imagem própria"))}</h4>
        <div class="brand-adm-upload">
          <label class="btn ghost small">${SVG(ICO.upload)} <span>${esc(T("chooseFile", "Escolher PNG ou SVG"))}</span><input type="file" accept="image/png,image/svg+xml,.svg,.png" data-brand-file hidden></label>
          <p class="muted small">${esc(T("uploadHint", "Use uma imagem quadrada, de preferência PNG 512×512 ou SVG, com até 2 MB."))}</p>
        </div>

        <div class="brand-adm-foot">
          <button type="button" class="btn ghost small" data-brand-reset ${meta ? "" : "disabled"}>${SVG(ICO.reset)} ${esc(T("reset", "Restaurar ícone padrão"))}</button>
        </div>

        ${renderShare()}
      </div>`;
    bind();
  }

  async function apply(method, body, okMsg) {
    if (busy) return;
    busy = true;
    host.querySelector(".brand-adm")?.classList.add("is-busy");
    try {
      state = await call(method, body);
      render();
      refreshPageIcons();
      toast(okMsg);
    } catch (err) {
      toast(T("error", "Não foi possível alterar o ícone: {msg}", { msg: err.message || String(err) }));
      host.querySelector(".brand-adm")?.classList.remove("is-busy");
    } finally {
      busy = false;
    }
  }

  /** Salva a prévia; auto = true pede a tradução automática do português para o inglês. */
  async function saveShare(auto) {
    if (shareBusy) return;
    shareBusy = true;
    captureDraft();
    host.querySelectorAll("[data-share-save],[data-share-auto]").forEach(b => { b.disabled = true; });
    try {
      const res = await callShare("PUT", { pt: shareDraft.pt, en: shareDraft.en, autoEn: !!auto });
      shareState = { ...shareState, share: res.share, limits: res.limits || shareState.limits, rsvg: res.rsvg };
      shareDraft = { pt: { ...res.share.pt }, en: { ...res.share.en } };
      render({ capture: false });
      const notes = Array.isArray(res.notes) ? res.notes : [];
      toast(notes.length ? notes.join(" ") : (auto ? T("shareAutoDone", "Tradução para inglês feita e salva.") : T("shareSaved", "Prévia salva e aplicada.")));
    } catch (err) {
      toast(T("shareError", "Não foi possível salvar a prévia: {msg}", { msg: err.message || String(err) }));
      host.querySelectorAll("[data-share-save],[data-share-auto]").forEach(b => { b.disabled = false; });
    } finally {
      shareBusy = false;
    }
  }

  async function downloadKit(btn) {
    if (btn) btn.disabled = true;
    toast(T("kitBusy", "Gerando o kit em alta resolução. Isso pode levar alguns segundos…"));
    try {
      const r = await fetch("/api/admin/brand-kit", { credentials: "same-origin" });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j.error || `HTTP ${r.status}`);
      }
      const blob = await r.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "ziza-kit-identidade.zip";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast(T("kitDone", "Kit baixado."));
    } catch (err) {
      toast(T("kitError", "Não foi possível gerar o kit: {msg}", { msg: err.message || String(err) }));
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function bind() {
    host.querySelectorAll("[data-brand-preset]").forEach(b => {
      b.onclick = () => apply("PUT", { mode: "preset", preset: b.dataset.brandPreset }, T("saved", "Ícone atualizado em todo o app."));
    });
    host.querySelector("[data-brand-apply-colors]")?.addEventListener("click", () => {
      const v = k => host.querySelector(`[data-brand-c="${k}"]`)?.value || "";
      apply("PUT", { mode: "colors", from: v("from"), to: v("to"), accent: v("accent") }, T("saved", "Ícone atualizado em todo o app."));
    });
    host.querySelector("[data-brand-file]")?.addEventListener("change", e => {
      const f = e.target.files?.[0];
      if (!f) return;
      if (f.size > 2 * 1024 * 1024) { toast(T("tooBig", "Arquivo muito grande (máximo 2 MB).")); return; }
      const rd = new FileReader();
      rd.onload = () => apply("PUT", { mode: "upload", fileName: f.name, dataBase64: String(rd.result || "") }, T("saved", "Ícone atualizado em todo o app."));
      rd.readAsDataURL(f);
    });
    host.querySelector("[data-brand-reset]")?.addEventListener("click", () => {
      if (!root.confirm(T("resetConfirm", "Voltar ao ícone padrão do Ziza?"))) return;
      apply("DELETE", null, T("resetDone", "Ícone padrão restaurado."));
    });

    // v208: prévia de links
    host.querySelectorAll("[data-share-lang]").forEach(b => {
      b.onclick = () => {
        captureDraft();
        shareLang = b.dataset.shareLang === "en" ? "en" : "pt";
        render({ capture: false });
      };
    });
    host.querySelectorAll("[data-share-field]").forEach(inp => {
      inp.addEventListener("input", () => {
        const k = inp.dataset.shareField;
        const live = host.querySelector(`[data-share-live="${k}"]`);
        if (live) live.textContent = inp.value;
      });
    });
    host.querySelector("[data-share-save]")?.addEventListener("click", () => saveShare(false));
    host.querySelector("[data-share-auto]")?.addEventListener("click", () => saveShare(true));
    host.querySelectorAll("[data-share-img]").forEach(img => {
      img.addEventListener("error", () => {
        if (img.dataset.fb) return;
        img.dataset.fb = "1";
        img.src = "/icons/og-image.png";
      });
    });
    host.querySelector("[data-kit-download]")?.addEventListener("click", e => downloadKit(e.currentTarget));
  }

  async function load(el) {
    host = el;
    if (!host) return;
    host.innerHTML = `<p class="muted small">${esc(T("loading", "Carregando…"))}</p>`;
    try {
      const [icon, share] = await Promise.all([call("GET"), callShare("GET")]);
      state = icon;
      shareState = share;
      shareDraft = { pt: { ...share.share.pt }, en: { ...share.share.en } };
      render({ capture: false });
    } catch (err) {
      host.innerHTML = `<p class="brand-adm-warn">${esc(T("error", "Não foi possível alterar o ícone: {msg}", { msg: err.message || String(err) }))}</p>`;
    }
  }

  root.MyPlanBrandAdmin = { load };
})(window);
