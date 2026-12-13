/* ==========================================================================
   Ziza — Super Admin: Ícone e favicon do app (v149)
   Troca o símbolo usado no favicon, nos ícones do app instalado (PWA,
   Android, iPhone), no cabeçalho, na landing e na prévia de links
   (WhatsApp/redes). O servidor gera todos os tamanhos (/api/admin/brand-icon).
   ========================================================================== */
(function (root) {
  "use strict";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const T = (k, fb, vars) => (root.MyPlanI18n?.t ? root.MyPlanI18n.t(`brandAdm.${k}`, vars || null, fb) : fb);
  const SVG = (inner, sz = 15) => `<svg class="mp-ico" viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  const ICO = {
    check: '<polyline points="20 6 9 17 4 12"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
    reset: '<path d="M3 12a9 9 0 1 0 3-6.7"/><polyline points="3 3 3 9 9 9"/>',
    palette: '<circle cx="13.5" cy="6.5" r="1.5"/><circle cx="17.5" cy="10.5" r="1.5"/><circle cx="8.5" cy="7.5" r="1.5"/><circle cx="6.5" cy="12.5" r="1.5"/><path d="M12 2a10 10 0 0 0 0 20 2 2 0 0 0 2-2v-.5a2 2 0 0 1 2-2h1.5A4.5 4.5 0 0 0 22 13 10 10 0 0 0 12 2z"/>'
  };
  const presetName = p => T("p_" + String(p.id || "").replace(/-/g, "_"), p.name);
  let host = null;
  let state = null;
  let busy = false;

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

  function render() {
    if (!host || !state) return;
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
  }

  async function load(el) {
    host = el;
    if (!host) return;
    host.innerHTML = `<p class="muted small">${esc(T("loading", "Carregando…"))}</p>`;
    try {
      state = await call("GET");
      render();
    } catch (err) {
      host.innerHTML = `<p class="brand-adm-warn">${esc(T("error", "Não foi possível alterar o ícone: {msg}", { msg: err.message || String(err) }))}</p>`;
    }
  }

  root.MyPlanBrandAdmin = { load };
})(window);
