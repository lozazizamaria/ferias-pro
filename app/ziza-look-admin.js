/* ==========================================================================
   Ziza — Super Admin: Aparência da Ziza, a IA do app (v202)
   Símbolo (modelos prontos ou imagem própria), cores do degradê, nome,
   saudação, lado da tela e tamanho do botão. Prévia ao vivo antes de salvar.
   Rotas: GET/PUT/DELETE /api/admin/ziza-look
   ========================================================================== */
(function (root) {
  "use strict";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const T = (k, fb, vars) => {
    const v = root.MyPlanI18n?.t ? root.MyPlanI18n.t(`zizaLook.${k}`, vars || null, fb) : fb;
    const out = v && v !== `zizaLook.${k}` ? v : fb;
    return vars ? String(out).replace(/\{(\w+)\}/g, (m, n) => (vars[n] ?? m)) : out;
  };
  const SVG = (inner, sz = 15) => `<svg class="mp-ico" viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  const ICO = {
    check: '<polyline points="20 6 9 17 4 12"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
    reset: '<path d="M3 12a9 9 0 1 0 3-6.7"/><polyline points="3 3 3 9 9 9"/>',
    spark: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>'
  };
  const ICON_NAMES = {
    "spark-bubble": ["iSparkBubble", "Balão com brilho (padrão)"],
    sparkles: ["iSparkles", "Brilhos"],
    robot: ["iRobot", "Robô"],
    brain: ["iBrain", "Cérebro"],
    wand: ["iWand", "Varinha"],
    star: ["iStar", "Estrela"],
    chat: ["iChat", "Balão de conversa"],
    headset: ["iHeadset", "Atendimento"]
  };
  const PALETTES = [
    ["#8b6cff", "#6a4bff", "#19b39a"],
    ["#38bdf8", "#2563eb", "#1e3a8a"],
    ["#34d399", "#059669", "#0f766e"],
    ["#fb923c", "#ea580c", "#be123c"],
    ["#f472b6", "#db2777", "#7c3aed"],
    ["#94a3b8", "#334155", "#0f172a"]
  ];
  let host = null;
  let state = null;   // resposta do servidor
  let draft = null;   // o que está sendo editado
  let busy = false;

  function toast(msg) {
    if (typeof root.toast === "function") root.toast(msg);
    else if (root.MyPlanSaveFeedback?.showToast) root.MyPlanSaveFeedback.showToast(msg);
  }
  async function call(method, body) {
    const r = await fetch("/api/admin/ziza-look", {
      method, credentials: "same-origin", cache: "no-store",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) throw new Error(j.error || `HTTP ${r.status}`);
    return j;
  }
  const iconSvg = (id, sz) => root.MyPlanAiChat?.iconSvg ? root.MyPlanAiChat.iconSvg(id, sz) : SVG(ICO.spark, sz);
  const iconOf = (d, sz) => d.icon === "custom" && d.image ? `<img src="${esc(d.image)}" width="${sz}" height="${sz}" alt="" class="zla-img">` : iconSvg(d.icon, sz);

  function previewHtml(d) {
    const st = `--zc-c1:${esc(d.c1)};--zc-c2:${esc(d.c2)};--zc-c3:${esc(d.c3)}`;
    const name = d.name || "Ziza";
    const hello = d.greeting || T("helloDefault", "Olá! Sou a Ziza, a IA do app. Posso buscar, criar e editar cartões, resumir projetos e gerar calendários e relatórios. O que você precisa?");
    const fabSz = d.size === "l" ? 66 : d.size === "s" ? 48 : 58;
    return `<div class="zla-prev ${d.position === "left" ? "is-left" : ""}" style="${st}">
        <div class="zla-prev-panel">
          <div class="zla-prev-head"><span class="zla-prev-logo">${iconOf(d, 20)}</span><b>${esc(name)}</b></div>
          <div class="zla-prev-body"><span class="zla-prev-av">${iconOf(d, 14)}</span><div class="zla-prev-bubble">${esc(hello)}</div></div>
        </div>
        <span class="zla-prev-fab" style="width:${fabSz}px;height:${fabSz}px">${iconOf(d, Math.round(fabSz * 0.48))}</span>
      </div>`;
  }
  function render() {
    if (!host || !draft) return;
    const d = draft;
    const icons = (state?.icons || Object.keys(ICON_NAMES));
    host.innerHTML = `
      <div class="zla ${busy ? "is-busy" : ""}">
        <div class="zla-head">
          <h3>${SVG(ICO.spark, 17)} <span>${esc(T("title", "Aparência da Ziza (IA do app)"))}</span></h3>
          <p class="muted small">${esc(T("lead", "Muda o botão redondo da IA e a janela de conversa para todos os usuários. A prévia mostra o resultado antes de salvar."))}</p>
        </div>
        <div class="zla-grid">
          <div class="zla-form">
            <fieldset class="zla-set"><legend>${esc(T("symbol", "Símbolo"))}</legend>
              <div class="zla-icons">
                ${icons.map(id => `<button type="button" class="zla-icon ${d.icon === id ? "is-on" : ""}" data-zla-icon="${esc(id)}" title="${esc(T(ICON_NAMES[id]?.[0] || id, ICON_NAMES[id]?.[1] || id))}" aria-label="${esc(T(ICON_NAMES[id]?.[0] || id, ICON_NAMES[id]?.[1] || id))}" aria-pressed="${d.icon === id}" style="--zc-c1:${esc(d.c1)};--zc-c2:${esc(d.c2)};--zc-c3:${esc(d.c3)}">${iconSvg(id, 22)}</button>`).join("")}
                <label class="zla-icon zla-upload ${d.icon === "custom" ? "is-on" : ""}" title="${esc(T("upload", "Enviar imagem própria (PNG, JPEG, WEBP ou SVG até 200 KB)"))}">
                  ${d.icon === "custom" && d.image ? `<img src="${esc(d.image)}" width="26" height="26" alt="" class="zla-img">` : SVG(ICO.upload, 20)}
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg" data-zla-file hidden>
                </label>
              </div>
            </fieldset>
            <fieldset class="zla-set"><legend>${esc(T("colors", "Cores do degradê"))}</legend>
              <div class="zla-pals">${PALETTES.map((p, i) => `<button type="button" class="zla-pal" data-zla-pal="${i}" style="background:linear-gradient(135deg,${p[0]},${p[1]} 50%,${p[2]})" aria-label="${esc(T("palette", "Paleta {n}", { n: i + 1 }))}"></button>`).join("")}</div>
              <div class="zla-colors">
                ${["c1", "c2", "c3"].map((k, i) => `<label><span>${esc(T("color" + (i + 1), ["Cor clara", "Cor principal", "Cor de destaque"][i]))}</span><input type="color" value="${esc(d[k])}" data-zla-c="${k}"></label>`).join("")}
              </div>
            </fieldset>
            <label class="zla-field"><span>${esc(T("name", "Nome da IA"))}</span><input type="text" maxlength="30" value="${esc(d.name)}" placeholder="Ziza" data-zla-name></label>
            <label class="zla-field"><span>${esc(T("greeting", "Mensagem de boas-vindas"))}</span><textarea rows="3" maxlength="400" data-zla-greet placeholder="${esc(T("greetingPh", "Deixe em branco para usar a saudação padrão, traduzida em todos os idiomas."))}">${esc(d.greeting)}</textarea></label>
            <div class="zla-row">
              <label class="zla-field"><span>${esc(T("position", "Lado da tela"))}</span><select data-zla-pos>
                <option value="right" ${d.position === "right" ? "selected" : ""}>${esc(T("right", "Direita"))}</option>
                <option value="left" ${d.position === "left" ? "selected" : ""}>${esc(T("left", "Esquerda"))}</option></select></label>
              <label class="zla-field"><span>${esc(T("size", "Tamanho do botão"))}</span><select data-zla-size>
                <option value="s" ${d.size === "s" ? "selected" : ""}>${esc(T("small", "Pequeno"))}</option>
                <option value="m" ${d.size === "m" ? "selected" : ""}>${esc(T("medium", "Médio"))}</option>
                <option value="l" ${d.size === "l" ? "selected" : ""}>${esc(T("large", "Grande"))}</option></select></label>
            </div>
            <div class="zla-acts">
              <button type="button" class="btn primary small" data-zla-save>${SVG(ICO.check)} ${esc(T("save", "Salvar para todos"))}</button>
              <button type="button" class="btn ghost small" data-zla-reset ${state?.look?.custom ? "" : "disabled"}>${SVG(ICO.reset)} ${esc(T("reset", "Voltar ao padrão"))}</button>
            </div>
            <p class="muted small">${esc(state?.look?.custom ? T("statusCustom", "Usando uma aparência personalizada.") : T("statusDefault", "Usando a aparência padrão da Ziza."))}</p>
          </div>
          <div class="zla-side"><span class="muted small">${esc(T("preview", "Prévia"))}</span><div data-zla-prev>${previewHtml(d)}</div></div>
        </div>
      </div>`;
    bind();
  }
  const repaintPreview = () => { const p = host?.querySelector("[data-zla-prev]"); if (p) p.innerHTML = previewHtml(draft); };
  function bind() {
    host.querySelectorAll("[data-zla-icon]").forEach(b => { b.onclick = () => { draft.icon = b.dataset.zlaIcon; draft.image = ""; render(); }; });
    host.querySelectorAll("[data-zla-pal]").forEach(b => { b.onclick = () => { const p = PALETTES[Number(b.dataset.zlaPal)]; [draft.c1, draft.c2, draft.c3] = p; render(); }; });
    host.querySelectorAll("[data-zla-c]").forEach(inp => { inp.oninput = () => { draft[inp.dataset.zlaC] = inp.value; repaintPreview(); }; });
    const nm = host.querySelector("[data-zla-name]"); if (nm) nm.oninput = () => { draft.name = nm.value; repaintPreview(); };
    const gr = host.querySelector("[data-zla-greet]"); if (gr) gr.oninput = () => { draft.greeting = gr.value; repaintPreview(); };
    const ps = host.querySelector("[data-zla-pos]"); if (ps) ps.onchange = () => { draft.position = ps.value; repaintPreview(); };
    const sz = host.querySelector("[data-zla-size]"); if (sz) sz.onchange = () => { draft.size = sz.value; repaintPreview(); };
    const f = host.querySelector("[data-zla-file]");
    if (f) f.onchange = () => {
      const file = f.files && f.files[0];
      f.value = "";
      if (!file) return;
      if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) return toast(T("badType", "Use uma imagem PNG, JPEG, WEBP ou SVG."));
      if (file.size > 200 * 1024) return toast(T("tooBig", "A imagem passa de 200 KB. Use uma menor."));
      const rd = new FileReader();
      rd.onload = () => { draft.icon = "custom"; draft.image = String(rd.result || ""); render(); };
      rd.readAsDataURL(file);
    };
    host.querySelector("[data-zla-save]").onclick = () => apply("PUT", draft, T("saved", "Aparência da Ziza salva para todos os usuários."));
    host.querySelector("[data-zla-reset]").onclick = () => { if (confirm(T("resetConfirm", "Voltar a Ziza para a aparência padrão?"))) apply("DELETE", null, T("resetDone", "A Ziza voltou à aparência padrão.")); };
  }
  async function apply(method, body, okMsg) {
    if (busy) return;
    busy = true;
    host.querySelector(".zla")?.classList.add("is-busy");
    try {
      state = await call(method, body);
      draft = { ...state.look };
      root.MyPlanAiChat?.setLook?.(state.look);
      toast(okMsg);
    } catch (err) {
      toast(T("error", "Não foi possível salvar: {msg}", { msg: err.message || String(err) }));
    } finally {
      busy = false;
      render();
    }
  }
  async function load(el) {
    host = el;
    if (!host) return;
    host.innerHTML = `<p class="muted small">${esc(T("loading", "Carregando…"))}</p>`;
    try {
      state = await call("GET");
      draft = { ...state.look };
      render();
    } catch (err) {
      host.innerHTML = `<p class="muted small">${esc(T("error", "Não foi possível salvar: {msg}", { msg: err.message || String(err) }))}</p>`;
    }
  }
  root.MyPlanZizaLookAdmin = { load };
})(typeof window !== "undefined" ? window : this);
