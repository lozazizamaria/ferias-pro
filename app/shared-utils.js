/* ==========================================================================
   Ziza — Utilitários Compartilhados Zero-Dependências (v58)
   Browser (window.MyPlanUtils) + Node.js (module.exports p/ testes unitários)
   ========================================================================== */
(function (root) {
  // v218 (A-11): também escapa aspas simples (atributos entre ' ')
  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function safeCmpIso(a, b) {
    return String(a || "").localeCompare(String(b || ""));
  }

  /* v177: link do WhatsApp sem a página intermediária do wa.me:
     no computador abre direto o WhatsApp Web; no celular abre o aplicativo. */
  function isMobileDevice() {
    const ua = (typeof navigator !== "undefined" && navigator.userAgent) || "";
    return /Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(ua) || (/Macintosh/.test(ua) && typeof navigator !== "undefined" && navigator.maxTouchPoints > 1);
  }
  function waShareUrl(text, phone) {
    const t = encodeURIComponent(String(text || ""));
    const ph = String(phone || "").replace(/\D/g, "");
    if (isMobileDevice()) return `https://api.whatsapp.com/send?${ph ? `phone=${ph}&` : ""}text=${t}`;
    return `https://web.whatsapp.com/send?${ph ? `phone=${ph}&` : ""}text=${t}`;
  }
  /* abre por um link de verdade (funciona no app instalado, no celular e em janelas por cima) */
  function openWhatsApp(text, phone) {
    const url = waShareUrl(text, phone);
    try {
      const a = document.createElement("a");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.style.display = "none";
      (document.querySelector("dialog[open]") || document.body).appendChild(a);
      a.click();
      setTimeout(() => a.remove(), 0);
    } catch {
      try { window.open(url, "_blank", "noopener"); } catch { window.location.href = url; }
    }
    return url;
  }

  function fetchWithTimeout(url, options = {}, timeoutMs = 20000) {
    if (options && options.signal) return fetch(url, options);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(new Error(`Tempo limite excedido (${Math.round(timeoutMs / 1000)}s)`)), timeoutMs);
    return fetch(url, { ...options, signal: ctrl.signal }).finally(() => clearTimeout(timer));
  }

  function sanitizeStyleAttr(rawStyle) {
    const safeProps = new Set([
      "color", "background", "background-color", "font-weight", "font-style",
      "text-decoration", "text-align", "font-size", "font-family",
      "margin", "margin-top", "margin-bottom", "margin-left", "margin-right",
      "padding", "padding-top", "padding-bottom", "padding-left", "padding-right",
      "border", "border-collapse", "width", "max-width", "height"
    ]);
    const clean = [];
    String(rawStyle || "").split(";").forEach(decl => {
      const idx = decl.indexOf(":");
      if (idx <= 0) return;
      const prop = decl.slice(0, idx).trim().toLowerCase();
      const val = decl.slice(idx + 1).trim();
      if (!safeProps.has(prop) || !val) return;
      if (/url\s*\(|expression\s*\(|javascript:|vbscript:|@import|-moz-binding/i.test(val)) return;
      clean.push(`${prop}: ${val}`);
    });
    return clean.join("; ");
  }

  /**
   * v142: diz se um endereço em href/src/etc. de HTML rico é perigoso.
   * O navegador ignora espaços, tabs, quebras e caracteres de controle no esquema
   * ("java\tscript:" vira "javascript:"), então eles são removidos antes de conferir.
   * data: só é aceito em <img src> e apenas para imagens (dentro de <img> o SVG não executa script).
   */
  function isUnsafeRichUrl(rawValue, attrName = "href", tagName = "a") {
    const norm = String(rawValue ?? "")
      .replace(/[\x00-\x20\x7f-\x9f\xad\u200b-\u200f\u2028\u2029\ufeff]+/g, "")
      .toLowerCase();
    if (!norm) return false;
    if (/^(javascript|vbscript|livescript|mocha):/.test(norm)) return true;
    if (norm.startsWith("data:")) {
      const isImgSrc = String(attrName).toLowerCase() === "src" && String(tagName).toLowerCase() === "img";
      return !(isImgSrc && /^data:image\/(png|jpe?g|gif|webp|bmp|avif|heic|svg\+xml)[;,]/.test(norm));
    }
    return false;
  }

  const LEGACY_CAPTION_PLACEHOLDERS = new Set([
    "legenda da imagem (clique para editar)",
    "image caption (click to edit)"
  ]);

  function sanitizeMinuteHtml(rawHtml) {
    const fallback = "<p><br></p>";
    const str = String(rawHtml || "").trim();
    if (!str) return fallback;
    if (typeof DOMParser === "undefined") {
      // Fallback defensivo em ambiente sem DOM (ex: testes Node)
      return str
        .replace(/<\s*(script|style|iframe|object|embed|svg|math|form|button|textarea|select|option|link|meta|base|noscript|template)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
        .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
        .replace(/javascript\s*:/gi, "") || fallback;
    }

    const DROP_TAGS = new Set([
      "script", "style", "iframe", "object", "embed", "svg", "math",
      "form", "button", "textarea", "select", "option", "link", "meta",
      "base", "noscript", "template", "audio", "video", "source", "track",
      "frame", "frameset"
    ]);
    const ALLOW_TAGS = new Set([
      "p", "div", "br", "h1", "h2", "h3", "h4", "h5", "h6",
      "ul", "ol", "li", "b", "strong", "i", "em", "u", "s", "strike", "del",
      "blockquote", "pre", "code", "hr", "table", "thead", "tbody", "tfoot",
      "tr", "th", "td", "a", "span", "img", "sub", "sup", "font", "colgroup", "col", "input",
      "figure", "figcaption"
    ]);
    const doc = new DOMParser().parseFromString(`<div>${str}</div>`, "text/html");
    const rootEl = doc.body.firstElementChild;
    if (!rootEl) return fallback;

    const cleanNode = (node) => {
      const children = [...node.childNodes];
      for (const ch of children) {
        if (ch.nodeType === 8) { ch.remove(); continue; }
        if (ch.nodeType !== 1) continue;
        const tag = ch.tagName.toLowerCase();
        if (DROP_TAGS.has(tag)) { ch.remove(); continue; }
        if (tag === "input") {
          const tp = String(ch.getAttribute("type") || "").toLowerCase();
          if (tp !== "checkbox") { ch.remove(); continue; }
          const isChecked = ch.hasAttribute("checked");
          for (const a of [...ch.attributes]) ch.removeAttribute(a.name);
          ch.setAttribute("type", "checkbox");
          if (isChecked) ch.setAttribute("checked", "");
          continue;
        }
        if (!ALLOW_TAGS.has(tag)) {
          cleanNode(ch);
          while (ch.firstChild) node.insertBefore(ch.firstChild, ch);
          ch.remove();
          continue;
        }
        for (const attr of [...ch.attributes]) {
          const name = attr.name.toLowerCase();
          const val = attr.value;
          if (name.startsWith("on") || name === "srcdoc" || name === "formaction") {
            ch.removeAttribute(attr.name);
            continue;
          }
          if (name === "class") {
            const safeClass = String(val).replace(/[^a-zA-Z0-9_\- ]+/g, "").trim();
            if (safeClass) ch.setAttribute("class", safeClass);
            else ch.removeAttribute("class");
            continue;
          }
          if (name === "style") {
            const safeStyle = sanitizeStyleAttr(val);
            if (safeStyle) ch.setAttribute("style", safeStyle);
            else ch.removeAttribute("style");
            continue;
          }
          if (name === "data-pm-open-card" && (tag === "span" || tag === "a")) {
            const cid = String(val).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
            if (cid) ch.setAttribute("data-pm-open-card", cid);
            else ch.removeAttribute("data-pm-open-card");
            continue;
          }
          if (name === "dir" || name === "align" || name === "title") continue;
          // Q1: legenda de imagem editável com placeholder visual (data-ph), sem gravar texto falso
          if ((tag === "figcaption" || tag === "figure") && name === "contenteditable") {
            ch.setAttribute("contenteditable", val === "false" ? "false" : "true");
            continue;
          }
          if (tag === "figcaption" && name === "data-ph") {
            ch.setAttribute("data-ph", String(val).slice(0, 120));
            continue;
          }
          if (tag === "a" && name === "href") {
            const trimmed = String(val || "").trim();
            if (/^(https?:\/\/|mailto:|tel:|#)/i.test(trimmed)) ch.setAttribute("href", trimmed);
            else ch.removeAttribute("href");
            continue;
          }
          if (tag === "a" && name === "target") {
            if (val === "_blank") {
              ch.setAttribute("target", "_blank");
              ch.setAttribute("rel", "noopener noreferrer");
            } else {
              ch.removeAttribute("target");
            }
            continue;
          }
          if (tag === "img" && name === "src") {
            const trimmed = String(val || "").trim();
            if (/^(data:image\/(png|jpe?g|gif|webp);base64,|https?:\/\/|\/api\/attachments\/)/i.test(trimmed)) {
              ch.setAttribute("src", trimmed);
            } else {
              ch.removeAttribute("src");
            }
            continue;
          }
          if (tag === "img" && (name === "alt" || name === "width" || name === "height")) continue;
          if ((tag === "td" || tag === "th" || tag === "col") && (name === "colspan" || name === "rowspan" || name === "scope")) continue;
          if (tag === "font" && (name === "color" || name === "face" || name === "size")) continue;
          ch.removeAttribute(attr.name);
        }
        // Q1 (migração): legenda-placeholder antiga gravada como texto real vira legenda vazia
        if (tag === "figcaption" && LEGACY_CAPTION_PLACEHOLDERS.has(String(ch.textContent || "").trim().toLowerCase())) {
          ch.textContent = "";
        }
        cleanNode(ch);
      }
    };

    cleanNode(rootEl);
    return rootEl.innerHTML.trim() ? rootEl.innerHTML : fallback;
  }

  let promptPendingResolve = null;

  function myplanPromptDialog({
    title = "Informar valor",
    label = "Valor",
    value = "",
    placeholder = "",
    inputType = "text",
    required = true,
    secondLabel = "",
    secondValue = "",
    secondPlaceholder = "",
    submitLabel = "Confirmar",
    readOnly = false
  } = {}) {
    if (typeof document === "undefined") return Promise.resolve(null);
    const dlg = document.getElementById("myplanPromptModal");
    const form = document.getElementById("myplanPromptForm");
    const titleEl = document.getElementById("mpPromptTitle");
    const lbl1 = document.getElementById("mpPromptLabel1");
    const inp1 = document.getElementById("mpPromptInput1");
    const wrap2 = document.getElementById("mpPromptWrap2");
    const lbl2 = document.getElementById("mpPromptLabel2");
    const inp2 = document.getElementById("mpPromptInput2");
    const btnOk = document.getElementById("btnMpPromptOk");
    const btnCancel = document.getElementById("btnMpPromptCancel");
    const btnClose = document.getElementById("btnMpPromptClose");
    if (!dlg || !form || !inp1) return Promise.resolve(null);

    if (promptPendingResolve) {
      const prev = promptPendingResolve;
      promptPendingResolve = null;
      prev(null);
    }

    if (titleEl) titleEl.textContent = title;
    if (lbl1) lbl1.textContent = label;
    inp1.type = inputType || "text";
    inp1.value = String(value ?? "");
    inp1.placeholder = placeholder || "";
    inp1.required = Boolean(required);
    inp1.readOnly = Boolean(readOnly);

    const hasSecond = Boolean(secondLabel);
    if (wrap2) wrap2.hidden = !hasSecond;
    if (lbl2) lbl2.textContent = secondLabel || "";
    if (inp2) {
      inp2.value = String(secondValue ?? "");
      inp2.placeholder = secondPlaceholder || "";
      inp2.required = false;
    }
    if (btnOk) btnOk.textContent = submitLabel || "Confirmar";

    return new Promise(resolve => {
      promptPendingResolve = resolve;
      const finish = (val) => {
        if (promptPendingResolve !== resolve) return;
        promptPendingResolve = null;
        if (dlg.open) dlg.close();
        resolve(val);
      };

      form.onsubmit = e => {
        e.preventDefault();
        const v1 = inp1.value.trim();
        if (required && !v1) return;
        if (hasSecond) finish({ value: v1, secondValue: (inp2?.value || "").trim() });
        else finish(v1);
      };
      if (btnCancel) btnCancel.onclick = () => finish(null);
      if (btnClose) btnClose.onclick = () => finish(null);
      dlg.oncancel = e => { e.preventDefault(); finish(null); };

      if (!dlg.open) dlg.showModal();
      setTimeout(() => {
        inp1.focus();
        if (readOnly) inp1.select();
      }, 25);
    });
  }

  /* ---------- Catálogo de Ícones Minimalistas (Lucide-style outline, stroke-width 1.75) ---------- */
  const ICON_PATHS = {
    kanban: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/><path d="M15 3v12"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
    map: '<polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/>',
    plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
    clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6"/><path d="M9 16h6"/>',
    folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
    chart: '<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
    briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
    table: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/>',
    workflow: '<rect x="3" y="3" width="6" height="6" rx="1.5"/><rect x="15" y="15" width="6" height="6" rx="1.5"/><path d="M6 9v4a2 2 0 0 0 2 2h7"/><path d="m12 12 3 3-3 3"/><path d="M9 6h9a2 2 0 0 1 2 2v3"/>',
    mindmap: '<circle cx="12" cy="12" r="3"/><circle cx="4" cy="6" r="2"/><circle cx="20" cy="6" r="2"/><circle cx="4" cy="18" r="2"/><circle cx="20" cy="18" r="2"/><path d="M6 7l3.5 3"/><path d="M18 7l-3.5 3"/><path d="M6 17l3.5-3"/><path d="M18 17l-3.5-3"/>',
    agendaBook: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
    checkSquare: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m9 12 2 2 4-4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    printer: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c0-3.8 3.6-6 8-6s8 2.2 8 6"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="3.5"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.25a3.5 3.5 0 0 1 0 6.5"/>',
    shuffle: '<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
    archive: '<rect x="2" y="4" width="20" height="5" rx="1"/><path d="M4 9v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9"/><path d="M10 13h4"/>',
    cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
    message: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
    book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
    sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
    save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>',
    edit: '<path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
    globe: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    panelLeft: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    filter: '<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>',
    mapPin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    smartphone: '<rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    rotateCcw: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    fileText: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><line x1="10" y1="9" x2="8" y2="9"/>',
    palette: '<circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>',
    car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
    hotel: '<path d="M10 22v-6.57"/><path d="M12 11h.01"/><path d="M12 7h.01"/><path d="M14 15.43V22"/><path d="M15 16a5 5 0 0 0-6 0"/><path d="M16 11h.01"/><path d="M16 7h.01"/><path d="M8 11h.01"/><path d="M8 7h.01"/><rect x="4" y="2" width="16" height="20" rx="2"/>',
    utensils: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
    ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    paperclip: '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    pin: '<line x1="12" y1="17" x2="12" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"/>',
    checkCircle: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
    xCircle: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    alertTriangle: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    arrowUpRight: '<line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/>',
    mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/>',
    package: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    dollar: '<line x1="12" y1="2" x2="12" y2="22"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
    creditCard: '<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>',
    tag: '<path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z"/><path d="M7 7h.01"/>',
    moveVertical: '<polyline points="8 18 12 22 16 18"/><polyline points="8 6 12 2 16 6"/><line x1="12" y1="2" x2="12" y2="22"/>',
    key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    compass: '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
    flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>',
    fuel: '<line x1="3" y1="22" x2="15" y2="22"/><line x1="4" y1="9" x2="14" y2="9"/><path d="M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18"/><path d="M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V9.83a2 2 0 0 0-.59-1.42L18 5"/>',
    route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
    flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
    award: '<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    trendingUp: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
    pieChart: '<path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10z"/>',
    sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    video: '<polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/>',
    camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
    shoppingBag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>',
    building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01"/><path d="M16 6h.01"/><path d="M12 6h.01"/><path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M16 10h.01"/><path d="M16 14h.01"/><path d="M8 10h.01"/><path d="M8 14h.01"/>',
    helpCircle: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    presentation: '<path d="M2 3h20"/><path d="M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3"/><path d="m7 21 5-5 5 5"/>',
    gauge: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
    dot: '<circle cx="12" cy="12" r="5" fill="currentColor" stroke="none"/>'
  };

  function icon(name, size = 16, cls = "") {
    const inner = ICON_PATHS[name] || ICON_PATHS.list;
    const classAttr = cls ? ` class="mp-ico ${esc(cls)}"` : ' class="mp-ico"';
    return `<svg${classAttr} viewBox="0 0 24 24" width="${Number(size) || 16}" height="${Number(size) || 16}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  }

  const iconsApi = { icon, paths: ICON_PATHS };

  /* ---------- Deduplicação Determinística de Dias de Viagem & Conflitos de Localidade ---------- */
  function normalizeCityKey(raw) {
    return String(raw || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }

  function expandDateRangeDays(startIso, endIso) {
    const s = String(startIso || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return [];
    const eRaw = String(endIso || s).slice(0, 10);
    const e = /^\d{4}-\d{2}-\d{2}$/.test(eRaw) && eRaw >= s ? eRaw : s;
    const [sy, sm, sd] = s.split("-").map(Number);
    const [ey, em, ed] = e.split("-").map(Number);
    const dStart = new Date(Date.UTC(sy, sm - 1, sd));
    const dEnd = new Date(Date.UTC(ey, em - 1, ed));
    const span = Math.min(366, Math.max(1, Math.round((dEnd - dStart) / 86400000) + 1));
    const out = [];
    for (let i = 0; i < span; i++) {
      const dt = new Date(Date.UTC(sy, sm - 1, sd + i));
      const y = dt.getUTCFullYear();
      const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
      const d = String(dt.getUTCDate()).padStart(2, "0");
      out.push(`${y}-${m}-${d}`);
    }
    return out;
  }

  function computeUniqueDaysSet(entries, monthFilter = "") {
    const set = new Set();
    (entries || []).forEach(ent => {
      const start = ent?.start || ent?.card?.start || "";
      const end = ent?.end || ent?.card?.end || start;
      const days = expandDateRangeDays(start, end);
      for (const iso of days) {
        if (!monthFilter || iso.startsWith(monthFilter)) set.add(iso);
      }
    });
    return set;
  }

  function mergeOverlappingTripClusters(entries) {
    const list = Array.isArray(entries) ? entries : [];
    const uniqueDays = computeUniqueDaysSet(list).size;
    const byCity = new Map();
    let undatedCount = 0;

    list.forEach(ent => {
      const start = String(ent?.start || ent?.card?.start || "").slice(0, 10);
      const endRaw = String(ent?.end || ent?.card?.end || start).slice(0, 10);
      const end = endRaw && endRaw >= start ? endRaw : start;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) {
        undatedCount++;
        return;
      }
      const cKey = normalizeCityKey(ent?.city || ent?.location || "") || "__noloc__";
      if (!byCity.has(cKey)) byCity.set(cKey, []);
      byCity.get(cKey).push({ start, end, id: ent?.card?.id || ent?.id || "" });
    });

    let tripCount = undatedCount;
    const overlapCardIds = new Set();

    byCity.forEach(items => {
      items.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
      let curEnd = "";
      let curCluster = [];
      const flush = () => {
        if (!curCluster.length) return;
        tripCount++;
        if (curCluster.length > 1) {
          curCluster.forEach(x => { if (x.id) overlapCardIds.add(x.id); });
        }
        curCluster = [];
      };
      items.forEach(it => {
        if (!curCluster.length) {
          curCluster.push(it);
          curEnd = it.end;
        } else if (it.start <= curEnd) {
          curCluster.push(it);
          if (it.end > curEnd) curEnd = it.end;
        } else {
          flush();
          curCluster.push(it);
          curEnd = it.end;
        }
      });
      flush();
    });

    // Também marcar sobreposições entre cidades diferentes no conjunto de overlapCardIds
    const allDated = list
      .map(ent => ({
        start: String(ent?.start || ent?.card?.start || "").slice(0, 10),
        end: String(ent?.end || ent?.card?.end || ent?.start || ent?.card?.start || "").slice(0, 10),
        id: ent?.card?.id || ent?.id || ""
      }))
      .filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x.start))
      .sort((a, b) => a.start.localeCompare(b.start));
    for (let i = 0; i < allDated.length; i++) {
      for (let j = i + 1; j < allDated.length; j++) {
        if (allDated[j].start > (allDated[i].end || allDated[i].start)) break;
        if (allDated[i].id && allDated[j].id && allDated[i].id !== allDated[j].id) {
          overlapCardIds.add(allDated[i].id);
          overlapCardIds.add(allDated[j].id);
        }
      }
    }

    const avgDays = tripCount > 0 ? uniqueDays / tripCount : 0;
    return { tripCount, uniqueDays, avgDays, overlapCardIds };
  }

  function analyzeTravelOverlaps(entries) {
    const locationConflicts = [];
    const sameLocationOverlaps = [];
    const dated = (entries || [])
      .filter(e => /^\d{4}-\d{2}-\d{2}$/.test(String(e?.start || e?.card?.start || "").slice(0, 10)))
      .slice()
      .sort((a, b) => String(a.start || a.card?.start).localeCompare(String(b.start || b.card?.start)));

    for (let i = 0; i < dated.length; i++) {
      const A = dated[i];
      const aStart = String(A.start || A.card?.start).slice(0, 10);
      const aEndRaw = String(A.end || A.card?.end || aStart).slice(0, 10);
      const aEnd = aEndRaw >= aStart ? aEndRaw : aStart;
      const aId = A.card?.id || A.id || `idx_${i}`;
      const aCity = normalizeCityKey(A.city || A.location || "");

      for (let j = i + 1; j < dated.length; j++) {
        const B = dated[j];
        const bStart = String(B.start || B.card?.start).slice(0, 10);
        if (bStart > aEnd) break;
        const bId = B.card?.id || B.id || `idx_${j}`;
        if (aId === bId) continue;
        const bCity = normalizeCityKey(B.city || B.location || "");
        const bothNamed = Boolean(aCity && bCity && aCity !== "sem local definido" && bCity !== "sem local definido");
        if (bothNamed && aCity !== bCity) {
          locationConflicts.push({ a: A, b: B });
        } else {
          sameLocationOverlaps.push({ a: A, b: B });
        }
      }
    }
    return { locationConflicts, sameLocationOverlaps };
  }

  /* ---------- Condensação de Viagens Simultâneas no Mesmo Local (v79) ---------- */
  function condenseSameLocationTrips(entries) {
    const list = Array.isArray(entries) ? entries : [];
    const byCity = new Map();
    const undated = [];

    list.forEach(ent => {
      if (!ent) return;
      const start = String(ent.start || ent.card?.start || "").slice(0, 10);
      const endRaw = String(ent.end || ent.card?.end || start).slice(0, 10);
      const end = endRaw && endRaw >= start ? endRaw : start;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) {
        const cObj = ent.card || ent;
        undated.push({
          ...ent,
          cards: Array.isArray(ent.cards) ? ent.cards.slice() : [cObj],
          mergedCount: Array.isArray(ent.cards) ? ent.cards.length : 1,
          combinedTitle: ent.combinedTitle || cObj?.name || "Sem título",
          dur: Math.max(0, Number(ent.dur) || 0)
        });
        return;
      }
      const cKey = normalizeCityKey(ent.city || ent.location || ent.card?.location || "") || "__noloc__";
      if (!byCity.has(cKey)) byCity.set(cKey, []);
      byCity.get(cKey).push({ ...ent, start, end });
    });

    const condensed = [];

    byCity.forEach(items => {
      items.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
      let cluster = [];
      let curEnd = "";

      const flush = () => {
        if (!cluster.length) return;
        const first = cluster[0];
        const minStart = cluster.reduce((m, x) => (x.start < m ? x.start : m), first.start);
        const maxEnd = cluster.reduce((m, x) => (x.end > m ? x.end : m), first.end);
        const uniqueDays = computeUniqueDaysSet(cluster).size;

        const cardsSeen = new Set();
        const cards = [];
        const travelersSet = new Set();
        const coTravelersSet = new Set();
        let bestCity = first.city || first.location || "";
        let totalCost = 0;

        cluster.forEach(x => {
          const xCards = Array.isArray(x.cards) ? x.cards : (x.card ? [x.card] : []);
          xCards.forEach(c => {
            const cid = c?.id || `${c?.name || ""}|${c?.start || ""}`;
            if (!cardsSeen.has(cid)) {
              cardsSeen.add(cid);
              cards.push(c);
              totalCost += Number(c?.cost || c?.budget || 0);
            }
          });
          if (Array.isArray(x.travelers)) x.travelers.forEach(t => { if (t) travelersSet.add(t); });
          if (Array.isArray(x.coTravelers)) x.coTravelers.forEach(t => { if (t) coTravelersSet.add(t); });
          if ((!bestCity || bestCity === "Sem local definido") && (x.city || x.location)) {
            bestCity = x.city || x.location;
          }
        });

        const names = cards.map(c => String(c?.name || "Sem título").trim()).filter(Boolean);
        const uniqueNames = [...new Set(names)];
        const combinedTitle = uniqueNames.join(" + ") || "Sem título";

        condensed.push({
          ...first,
          card: cards[0] || first.card,
          cards,
          mergedCount: cards.length,
          combinedTitle,
          start: minStart,
          end: maxEnd,
          dur: uniqueDays,
          city: bestCity || "Sem local definido",
          location: bestCity || first.location || "",
          travelers: [...travelersSet],
          coTravelers: [...coTravelersSet],
          totalCost
        });
        cluster = [];
      };

      items.forEach(it => {
        if (!cluster.length) {
          cluster.push(it);
          curEnd = it.end;
        } else if (it.start <= curEnd) {
          cluster.push(it);
          if (it.end > curEnd) curEnd = it.end;
        } else {
          flush();
          cluster.push(it);
          curEnd = it.end;
        }
      });
      flush();
    });

    condensed.push(...undated);
    condensed.sort((a, b) =>
      String(a.start || "9999-99-99").localeCompare(String(b.start || "9999-99-99")) ||
      String(a.combinedTitle || "").localeCompare(String(b.combinedTitle || ""), "pt-BR")
    );
    return condensed;
  }

  /** A8: normaliza qualquer carimbo (ms, segundos, "1712345678901", ISO, Date) para ISO 8601. */
  function toIsoTimestamp(v) {
    if (v == null || v === "") return "";
    if (v instanceof Date) return isNaN(v.getTime()) ? "" : v.toISOString();
    let n = null;
    if (typeof v === "number") n = v;
    else if (/^\d{9,13}$/.test(String(v).trim())) n = Number(String(v).trim());
    if (n != null) {
      if (n < 1e11) n *= 1000; // segundos → ms
      const d = new Date(n);
      return isNaN(d.getTime()) ? "" : d.toISOString();
    }
    const s = String(v).trim();
    const d = new Date(s);
    return isNaN(d.getTime()) ? "" : (/^\d{4}-\d{2}-\d{2}$/.test(s) ? s : d.toISOString());
  }

  /** Q5: nome de arquivo para download preservando acentos (remove só caracteres proibidos). */
  function safeDownloadName(raw, fallback = "arquivo", maxLen = 80) {
    const s = String(raw || "").normalize("NFC")
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_")
      .replace(/\s+/g, "_")
      .replace(/_+/g, "_")
      .replace(/^[_.]+|[_.]+$/g, "")
      .slice(0, maxLen);
    return s || fallback;
  }

  /** Q10: SheetJS sob demanda (só quando o usuário exporta/importa Excel), versão corrigida
      (>= 0.20.2: CVE-2023-30533 / CVE-2024-22363). XLSX_SRI pode receber o hash sha384 do arquivo. */
  const XLSX_SRC = "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js";
  const XLSX_SRI = "";
  let xlsxPromise = null;
  function ensureXlsx() {
    if (typeof window === "undefined" || typeof document === "undefined") return Promise.resolve(false);
    if (window.XLSX) return Promise.resolve(true);
    if (xlsxPromise) return xlsxPromise;
    xlsxPromise = new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = XLSX_SRC;
      s.async = true;
      s.crossOrigin = "anonymous";
      s.referrerPolicy = "no-referrer";
      if (XLSX_SRI) s.integrity = XLSX_SRI;
      s.onload = () => resolve(Boolean(window.XLSX));
      s.onerror = () => { xlsxPromise = null; s.remove(); resolve(false); };
      document.head.appendChild(s);
    });
    return xlsxPromise;
  }

  /** v220 (M-12): neutraliza Formula Injection em planilhas (.xlsx/.csv) — um texto
   *  vindo de e-mail/WhatsApp que começa com = + - @ TAB ou CR vira texto literal. */
  function safeSheetCell(val) {
    if (val === null || val === undefined || typeof val === "number" || typeof val === "boolean") return val;
    if (val instanceof Date) return val;
    const s = String(val);
    return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  }
  function safeSheetRows(list) {
    return (Array.isArray(list) ? list : []).map(row => {
      if (Array.isArray(row)) return row.map(safeSheetCell);
      const out = {};
      for (const [k, v] of Object.entries(row || {})) out[k] = safeSheetCell(v);
      return out;
    });
  }

  /** v220 (B-04): Word/PowerPoint só aceitam PNG/JPG com segurança. Antes de enviar
   *  um relatório ao gerador OOXML, toda imagem data:image/webp vira PNG via <canvas>. */
  const WEBP_DATA_URL = /^data:image\/webp;base64,/i;
  function webpDataUrlToPng(dataUrl) {
    if (typeof document === "undefined" || typeof Image === "undefined") return Promise.resolve(dataUrl);
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement("canvas");
          c.width = img.naturalWidth || img.width || 1;
          c.height = img.naturalHeight || img.height || 1;
          c.getContext("2d").drawImage(img, 0, 0);
          resolve(c.toDataURL("image/png"));
        } catch { resolve(dataUrl); }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }
  async function convertWebpImagesForOoxml(payload) {
    const seen = new WeakSet();
    async function walk(node, depth) {
      if (!node || typeof node !== "object" || depth > 12 || seen.has(node)) return;
      seen.add(node);
      const keys = Array.isArray(node) ? node.keys() : Object.keys(node);
      for (const k of keys) {
        const v = node[k];
        if (typeof v === "string") {
          if (WEBP_DATA_URL.test(v)) node[k] = await webpDataUrlToPng(v);
        } else if (v && typeof v === "object") {
          await walk(v, depth + 1);
        }
      }
    }
    await walk(payload, 0);
    return payload;
  }

  /** E3: carrega módulos pesados sob demanda (uma única vez), com o mesmo cache-busting do shell. */
  const APP_ASSET_VER = "220";
  const lazyScripts = new Map();
  function loadScriptOnce(src, globalName) {
    if (typeof document === "undefined") return Promise.resolve(false);
    if (globalName && typeof window !== "undefined" && window[globalName]) return Promise.resolve(true);
    const url = `${src}${src.includes("?") ? "&" : "?"}v=${APP_ASSET_VER}`;
    if (lazyScripts.has(url)) return lazyScripts.get(url);
    const p = new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = url;
      s.async = true;
      s.onload = () => resolve(globalName ? Boolean(window[globalName]) : true);
      s.onerror = () => { lazyScripts.delete(url); s.remove(); resolve(false); };
      document.body.appendChild(s);
    });
    lazyScripts.set(url, p);
    return p;
  }
  const LAZY_MODULES = {
    cardPresentation: ["card-presentation.js", "MyPlanCardPresentation"],
    qtExport: ["qt-planning-export.js", "MyPlanQtPlanningExport"],
    // v220 (A-25): módulos exclusivos do Super Admin saem do carregamento inicial
    qtEngine: ["qt-planning-engine.js", "MyPlanQtPlanningEngine"],
    qtF39: ["qt-planning-f39.js", "MyPlanQtF39"],
    billingAdmin: ["billing-admin.js", "MyPlanBillingAdmin"],
    brandAdmin: ["brand-admin.js", "MyPlanBrandAdmin"],
    zizaLookAdmin: ["ziza-look-admin.js", "MyPlanZizaLookAdmin"],
    mobileShell: ["mobile-shell.js", "MyPlanMobileShell"],
    hub: ["pm-hub.js", "MyPlanHub"],
    hubFilters: ["pm-hub-filters.js", "MyPlanHubFilters"],
    deps: ["pm-deps.js", "MyPlanDeps"],
    templates: ["pm-templates.js", "MyPlanTemplates"],
    capacity: ["pm-capacity.js", "MyPlanCapacity"],
    myday: ["pm-myday.js", "MyPlanMyDay"],
    automations: ["pm-automations.js", "MyPlanAutomations"],
    pmAi: ["pm-ai.js", "MyPlanPmAi"],
    raid: ["pm-raid.js", "MyPlanRaid"],
    trash: ["pm-trash.js", "MyPlanTrash"],
    portal: ["portal-layer.js", "MyPlanPortalLayer"], // v219 (M-13): pm-portal.js nunca existiu
    calendarLinks: ["pm-calendar.js", "MyPlanCalendarLinks"],
    bizagiCore: ["bizagi-core.js", "MyPlanBizagiCore"],
    bizagi: ["bizagi-pro.js", "MyPlanBizagi"],
    mindmapCore: ["mindmap-core.js", "MyPlanMindmapCore"],
    mindmap: ["mindmap.js", "MyPlanMindmap"],
    agendaCore: ["agenda-core.js", "MyPlanAgendaCore"],
    agenda: ["agenda.js", "MyPlanAgenda"],
    notebookCore: ["notebook-core.js", "MyPlanNotebookCore"],
    notebook: ["meeting-notebook.js", "MyPlanNotebook"]
  };
  async function loadLazyModule(name) {
    const def = LAZY_MODULES[name];
    if (!def) return null;
    const ok = await loadScriptOnce(def[0], def[1]);
    return ok ? window[def[1]] : null;
  }

  // Shell mobile (barra inferior + FAB) só é baixado em telas ≤768px
  if (typeof window !== "undefined" && window.matchMedia) {
    const mobileMq = window.matchMedia("(max-width: 768px)");
    const bootMobile = () => {
      if (!mobileMq.matches) return;
      const start = () => loadLazyModule("mobileShell");
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
      else start();
    };
    mobileMq.addEventListener?.("change", bootMobile);
    bootMobile();
  }

  /* Linha do Tempo: insere um cabeçalho de mês fixo (sticky) a cada mudança de mês/ano */
  function withTimelineMonthHeads(items, getDate, renderItem) {
    const lang = (window.MyPlanI18n?.getLang?.() || document.documentElement.lang || "pt-BR");
    let prevKey = "";
    let out = "";
    (items || []).forEach((it, idx) => {
      const d = getDate(it);
      if (d instanceof Date && !Number.isNaN(d.getTime())) {
        const key = `${d.getFullYear()}-${d.getMonth()}`;
        if (key !== prevKey) {
          prevKey = key;
          let label;
          try { label = new Date(d.getFullYear(), d.getMonth(), 1).toLocaleDateString(lang, { month: "long", year: "numeric" }); }
          catch { label = `${d.getMonth() + 1}/${d.getFullYear()}`; }
          out += `<div class="tl-month-head" role="heading" aria-level="3">${esc(label)}</div>`;
        }
      }
      out += renderItem(it, idx);
    });
    return out;
  }

  /* ---------- v102: chaves de projeto dos módulos de gestão (preservadas nas migrações) ---------- */
  const ENTERPRISE_DATA_KEYS = ["trash", "templates", "automations", "automationLog", "raid", "decisions", "baselines", "bizagi", "bizagiTemplates", "mindmaps", "cardPresentations", "archivedColumns", "archivedPersonalColumns"];
  function carryEnterpriseKeys(src, dst) {
    if (!src || typeof src !== "object" || !dst || typeof dst !== "object") return dst;
    ENTERPRISE_DATA_KEYS.forEach(k => {
      if (Array.isArray(src[k])) dst[k] = JSON.parse(JSON.stringify(src[k]));
    });
    return dst;
  }

  /* ---------- v102: Lixeira (exclusão reversível por 30 dias) ---------- */
  const TRASH_RETENTION_DAYS = 30;
  function trashUid() {
    return "tr_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  /** Move o cartão para data.trash (soft delete). Anexos continuam referenciados → o servidor não os remove. */
  /* v219 (A-21): responsáveis de um cartão — assigneesList é a fonte; assignee é o espelho
     do primeiro nome (dados legados podem ter só assignee, inclusive "A, B"). */
  function cardAssigneeNames(card) {
    const out = [];
    const add = v => {
      const n = String((v && typeof v === "object" ? (v.name || v.email) : v) || "").trim();
      if (n && !out.some(x => x.toLowerCase() === n.toLowerCase())) out.push(n);
    };
    (Array.isArray(card?.assigneesList) ? card.assigneesList : []).forEach(add);
    if (!out.length) (Array.isArray(card?.assignees) ? card.assignees : []).forEach(add);
    if (!out.length && card?.assignee) String(card.assignee).split(/\s*[,;]\s*/).forEach(add);
    return out;
  }
  /** Grava a lista de responsáveis mantendo assigneesList e assignee sincronizados. */
  function setCardAssignees(card, names) {
    if (!card || typeof card !== "object") return card;
    const prev = Array.isArray(card.assigneesList) ? card.assigneesList : [];
    const list = [];
    (Array.isArray(names) ? names : []).forEach(raw => {
      const n = String((raw && typeof raw === "object" ? raw.name : raw) || "").trim();
      if (!n || list.some(e => e.name.toLowerCase() === n.toLowerCase())) return;
      const kept = prev.find(e => e && typeof e === "object" && String(e.name || "").toLowerCase() === n.toLowerCase());
      list.push(kept ? { ...kept, name: n } : { name: n, travels: false });
    });
    card.assigneesList = list;
    card.assignee = list[0]?.name || "";
    card.assigneeTravels = Boolean(list[0]?.travels);
    card.assigneeTravelMode = list[0]?.travelMode || "";
    card.assigneeTravelStart = list[0]?.travelStart || "";
    card.assigneeTravelEnd = list[0]?.travelEnd || "";
    return card;
  }
  function moveCardToTrash(data, cardId, actor = "", now = Date.now()) {
    if (!data || !Array.isArray(data.activities)) return null;
    const idx = data.activities.findIndex(a => a && String(a.id) === String(cardId));
    if (idx < 0) return null;
    const [card] = data.activities.splice(idx, 1);
    if (!Array.isArray(data.trash)) data.trash = [];
    const entry = {
      id: trashUid(),
      kind: "card",
      card,
      deletedAt: new Date(now).toISOString(),
      deletedBy: String(actor || ""),
      columnId: String(card?.columnId || "")
    };
    data.trash.unshift(entry);
    /* v219 (M-01): relações entre cartões ficam onde estão (o cartão some da lista e
       os vínculos ficam ocultos enquanto está na Lixeira) e as despesas do Splitwise
       geradas por ele viajam junto na entrada da Lixeira — tudo volta na restauração
       e só é apagado na exclusão definitiva. */
    if (data.splitwise && Array.isArray(data.splitwise.expenses)) {
      const linked = data.splitwise.expenses.filter(e => e && String(e.sourceActivityId || "") === String(cardId));
      if (linked.length) {
        entry.splitwiseExpenses = linked;
        data.splitwise.expenses = data.splitwise.expenses.filter(e => !linked.includes(e));
      }
    }
    // Remove referências de dependência apontando para o cartão excluído (restauradas junto com ele)
    data.activities.forEach(a => {
      if (!a || !Array.isArray(a.deps)) return;
      const keep = a.deps.filter(d => String(d?.id) !== String(cardId));
      if (keep.length !== a.deps.length) {
        entry.depRefs = entry.depRefs || [];
        a.deps.filter(d => String(d?.id) === String(cardId)).forEach(d => entry.depRefs.push({ succId: a.id, dep: { ...d } }));
        a.deps = keep;
      }
    });
    return entry;
  }
  /** Restaura um item da lixeira. Retorna o cartão restaurado (ou null). */
  function restoreFromTrash(data, entryId) {
    if (!data || !Array.isArray(data.trash)) return null;
    const idx = data.trash.findIndex(e => e && e.id === entryId);
    if (idx < 0) return null;
    const [entry] = data.trash.splice(idx, 1);
    const card = entry.card;
    if (!card) return null;
    if (!Array.isArray(data.activities)) data.activities = [];
    if (data.activities.some(a => a && String(a.id) === String(card.id))) card.id = card.id + "_r" + Math.random().toString(36).slice(2, 5);
    const cols = Array.isArray(data.columns) ? data.columns : [];
    if (card.columnId && cols.length && !cols.some(c => c.id === card.columnId)) card.columnId = cols[0].id;
    const originalId = String(entry.card.id || "");
    data.activities.push(card);
    (entry.depRefs || []).forEach(ref => {
      const succ = data.activities.find(a => a && String(a.id) === String(ref.succId));
      if (!succ) return;
      if (!Array.isArray(succ.deps)) succ.deps = [];
      if (!succ.deps.some(d => String(d.id) === String(card.id))) succ.deps.push({ ...ref.dep, id: card.id });
    });
    // v219 (M-01): vínculos bidirecionais e despesas do Splitwise voltam junto
    const peers = Array.isArray(card.relatedCardIds) ? card.relatedCardIds.map(String) : [];
    data.activities.forEach(a => {
      if (!a || a === card || !peers.includes(String(a.id))) return;
      if (!Array.isArray(a.relatedCardIds)) a.relatedCardIds = [];
      if (!a.relatedCardIds.map(String).includes(String(card.id))) a.relatedCardIds.push(card.id);
    });
    if (Array.isArray(entry.splitwiseExpenses) && entry.splitwiseExpenses.length) {
      if (!data.splitwise || typeof data.splitwise !== "object") data.splitwise = {};
      if (!Array.isArray(data.splitwise.expenses)) data.splitwise.expenses = [];
      const have = new Set(data.splitwise.expenses.map(e => e && e.id));
      entry.splitwiseExpenses.forEach(e => {
        if (!e || have.has(e.id)) return;
        data.splitwise.expenses.push(String(e.sourceActivityId || "") === originalId ? { ...e, sourceActivityId: card.id } : e);
      });
    }
    return card;
  }
  /** v219 (M-01): limpeza definitiva — tira o cartão das relações dos outros cartões do projeto. */
  function forgetTrashedCard(data, entry) {
    const id = String(entry?.card?.id || "");
    if (!id || !data || !Array.isArray(data.activities)) return;
    if (data.activities.some(a => a && String(a.id) === id)) return; // um cartão com o mesmo id voltou
    data.activities.forEach(a => {
      if (a && Array.isArray(a.relatedCardIds) && a.relatedCardIds.map(String).includes(id)) {
        a.relatedCardIds = a.relatedCardIds.filter(x => String(x) !== id);
      }
    });
  }
  /** v219 (M-01): exclui definitivamente uma entrada da Lixeira. */
  function purgeTrashEntry(data, entryId) {
    if (!data || !Array.isArray(data.trash)) return false;
    const entry = data.trash.find(e => e && e.id === entryId);
    if (!entry) return false;
    data.trash = data.trash.filter(e => e !== entry);
    forgetTrashedCard(data, entry);
    return true;
  }
  /** Remove definitivamente itens com mais de 30 dias. Retorna quantos foram expurgados. */
  function purgeExpiredTrash(data, now = Date.now(), days = TRASH_RETENTION_DAYS) {
    if (!data || !Array.isArray(data.trash)) return 0;
    const limit = now - days * 86400000;
    const before = data.trash.length;
    const expired = [];
    data.trash = data.trash.filter(e => {
      const t = Date.parse(e?.deletedAt || "");
      const keep = Number.isFinite(t) && t >= limit;
      if (!keep) expired.push(e);
      return keep;
    });
    expired.forEach(e => forgetTrashedCard(data, e));
    return before - data.trash.length;
  }
  function trashDaysLeft(entry, now = Date.now(), days = TRASH_RETENTION_DAYS) {
    const t = Date.parse(entry?.deletedAt || "");
    if (!Number.isFinite(t)) return 0;
    return Math.max(0, Math.ceil((t + days * 86400000 - now) / 86400000));
  }

  /* ---------- v102: ganchos de salvamento (automações, autoagendamento) ---------- */
  const saveHooks = [];
  const tripSnapshots = new Map();
  function snapshotCards(data) {
    const out = {};
    (Array.isArray(data?.activities) ? data.activities : []).forEach(a => {
      if (!a || !a.id) return;
      out[a.id] = {
        columnId: a.columnId || "",
        start: a.start || "",
        end: a.end || "",
        completed: Boolean(a.completed),
        progress: Number(a.progress) || 0,
        priority: a.priority || "",
        assignees: (Array.isArray(a.assigneesList) ? a.assigneesList : []).map(x => String(x?.name || x || "")).filter(Boolean).sort(),
        tags: Array.isArray(a.tags) ? [...a.tags].sort() : [],
        subDone: Array.isArray(a.subtasks) ? a.subtasks.filter(s => s && s.done).length : 0,
        subTotal: Array.isArray(a.subtasks) ? a.subtasks.length : 0
      };
    });
    return out;
  }
  function primeTripSnapshot(trip, force = false) {
    if (!trip || !trip.id || !trip.data) return;
    if (force || !tripSnapshots.has(trip.id)) tripSnapshots.set(trip.id, snapshotCards(trip.data));
  }
  function registerSaveHook(fn) {
    if (typeof fn === "function" && !saveHooks.includes(fn)) saveHooks.push(fn);
  }
  /** Executa ganchos antes do envio ao servidor; cada gancho recebe (trip, prevSnapshot, nextSnapshot). */
  function runSaveHooks(trip) {
    if (!trip || !trip.data) return false;
    const prev = tripSnapshots.get(trip.id) || null;
    let changed = false;
    if (prev && saveHooks.length) {
      const next = snapshotCards(trip.data);
      saveHooks.forEach(fn => {
        try { if (fn(trip, prev, next)) changed = true; } catch (err) { if (typeof console !== "undefined") console.warn("save hook", err); }
      });
    }
    tripSnapshots.set(trip.id, snapshotCards(trip.data));
    return changed;
  }

  /* ---------- v102: utilitários de data ISO (dia inteiro, UTC) ---------- */
  function isoToDayIdx(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
    if (!m) return null;
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000);
  }
  function dayIdxToIso(idx) {
    const d = new Date(idx * 86400000);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  }
  function addDaysIso(iso, n) {
    const i = isoToDayIdx(iso);
    return i == null ? "" : dayIdxToIso(i + (Number(n) || 0));
  }
  function todayIso(now = new Date()) {
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }

  /* ---------- v116: Checklist auto-expansível — nenhum caractere oculto ---------- */
  /** Ajusta a altura de um campo do checklist (textarea) ao conteúdo, em qualquer largura. */
  function autoResizeChecklistField(el) {
    if (!el || el.tagName !== "TEXTAREA") return;
    if (!el.isConnected || el.offsetParent === null) return; // invisível: o ResizeObserver refaz ao aparecer
    el.style.height = "auto";
    const cs = typeof getComputedStyle === "function" ? getComputedStyle(el) : null;
    const border = cs ? (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0) : 0;
    el.style.height = `${Math.max(36, el.scrollHeight + border)}px`;
  }
  let checklistRo = null;
  const checklistRoWidth = new WeakMap();
  function getChecklistResizeObserver() {
    if (checklistRo || typeof ResizeObserver === "undefined") return checklistRo;
    checklistRo = new ResizeObserver(entries => {
      entries.forEach(en => {
        const w = Math.round(en.contentRect.width);
        if (checklistRoWidth.get(en.target) === w) return; // só reage a mudança de largura (abrir modal, trocar aba, girar tela)
        checklistRoWidth.set(en.target, w);
        autoResizeChecklistField(en.target);
      });
    });
    return checklistRo;
  }
  let checklistWinBound = false;
  /** Liga o auto-resize em todos os .pm-checklist-autogrow dentro de host (idempotente). */
  function bindChecklistAutogrow(host) {
    if (!host || typeof host.querySelectorAll !== "function") return;
    const ro = getChecklistResizeObserver();
    host.querySelectorAll("textarea.pm-checklist-autogrow").forEach(el => {
      if (!el.__mpAutogrow) {
        el.__mpAutogrow = true;
        el.addEventListener("input", () => autoResizeChecklistField(el));
        el.addEventListener("paste", () => requestAnimationFrame(() => autoResizeChecklistField(el)));
        if (ro) ro.observe(el);
      }
      autoResizeChecklistField(el);
    });
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => host.querySelectorAll("textarea.pm-checklist-autogrow").forEach(autoResizeChecklistField));
    }
    if (!checklistWinBound && typeof window !== "undefined") {
      checklistWinBound = true;
      let raf = 0;
      window.addEventListener("resize", () => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => document.querySelectorAll("textarea.pm-checklist-autogrow").forEach(autoResizeChecklistField));
      });
    }
  }
  /** Enter confirma (sai do campo); Shift+Enter quebra a linha. */
  function checklistEnterToBlur(ev) {
    if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) {
      ev.preventDefault();
      ev.target.blur();
    }
  }

  /* v212: prioridade de item de checklist — herda a do cartão; só usa a própria quando escolhida
     manualmente (prioManual). Legado: Alta/Baixa gravadas antes contam como manuais; "Média"
     antiga (era o padrão de criação) passa a herdar do cartão. */
  const CHK_PRIOS = ["Alta", "Média", "Baixa"];
  function isChecklistPrioManual(st) {
    return Boolean(st && CHK_PRIOS.includes(st.prio) && (st.prioManual || st.prio !== "Média"));
  }
  function checklistItemPrio(st, cardPrio) {
    if (isChecklistPrioManual(st)) return st.prio;
    return CHK_PRIOS.includes(cardPrio) ? cardPrio : "Média";
  }
  /** value vazio/inválido = volta a herdar do cartão. */
  function setChecklistItemPrio(st, value) {
    if (!st) return;
    if (CHK_PRIOS.includes(value)) { st.prio = value; st.prioManual = true; }
    else { delete st.prio; delete st.prioManual; }
  }

  /* v218 (A-11): ata gerada pela IA — mesmas regras do servidor (server/html-sanitize.js):
     só tags de texto e tabela, sem atributos além de colspan/rowspan. */
  const MINUTES_TAGS = ["h1", "h2", "h3", "h4", "h5", "h6", "p", "br", "hr", "ul", "ol", "li", "strong", "b", "em", "i", "u", "s",
    "small", "sub", "sup", "blockquote", "code", "pre", "span", "div", "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption", "mark"];
  const MINUTES_TAG_SET = new Set(MINUTES_TAGS);
  const MINUTES_DROP = "script|style|iframe|object|embed|svg|math|template|noscript|textarea|select|title|xmp|noembed|noframes";
  const MINUTES_STRAY_LT = new RegExp(`<(?!\\/?(?:${MINUTES_TAGS.join("|")})(?:\\s[^<>]*)?>)`, "g");
  function sanitizeMinutesHtml(html) {
    let s = String(html || "");
    s = s.replace(/<!--[\s\S]*?-->/g, "")
      .replace(new RegExp(`<(${MINUTES_DROP})\\b[\\s\\S]*?<\\/\\1\\s*>`, "gi"), "")
      .replace(new RegExp(`<(${MINUTES_DROP})\\b[^>]*>`, "gi"), "");
    s = s.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>/g, (m, close, tagRaw, attrs) => {
      const tag = tagRaw.toLowerCase();
      if (!MINUTES_TAG_SET.has(tag)) return "";
      if (close) return `</${tag}>`;
      const keep = [];
      const re = /\b(colspan|rowspan)\s*=\s*["']?(\d{1,2})["']?/gi;
      let a;
      while ((a = re.exec(attrs))) keep.push(`${a[1].toLowerCase()}="${a[2]}"`);
      return `<${tag}${keep.length ? " " + keep.join(" ") : ""}>`;
    });
    return s.replace(MINUTES_STRAY_LT, "&lt;");
  }

  const api = {
    sanitizeMinutesHtml,
    isChecklistPrioManual,
    checklistItemPrio,
    setChecklistItemPrio,
    autoResizeChecklistField,
    bindChecklistAutogrow,
    checklistEnterToBlur,
    esc,
    withTimelineMonthHeads,
    ENTERPRISE_DATA_KEYS,
    carryEnterpriseKeys,
    TRASH_RETENTION_DAYS,
    moveCardToTrash,
    cardAssigneeNames,
    setCardAssignees,
    restoreFromTrash,
    purgeExpiredTrash,
    purgeTrashEntry,
    trashDaysLeft,
    registerSaveHook,
    runSaveHooks,
    primeTripSnapshot,
    snapshotCards,
    isoToDayIdx,
    dayIdxToIso,
    addDaysIso,
    todayIso,
    loadScriptOnce,
    loadLazyModule,
    ensureXlsx,
    safeSheetCell,
    safeSheetRows,
    convertWebpImagesForOoxml,
    toIsoTimestamp,
    safeDownloadName,
    safeCmpIso,
    fetchWithTimeout,
    waShareUrl,
    openWhatsApp,
    isMobileDevice,
    sanitizeStyleAttr,
    isUnsafeRichUrl,
    sanitizeMinuteHtml,
    myplanPromptDialog,
    icon,
    normalizeCityKey,
    expandDateRangeDays,
    computeUniqueDaysSet,
    mergeOverlappingTripClusters,
    analyzeTravelOverlaps,
    condenseSameLocationTrips
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else if (root) {
    root.MyPlanUtils = api;
    root.MyPlanIcons = iconsApi;
    root.myplanPromptDialog = myplanPromptDialog;
    root.autoResizeChecklistField = autoResizeChecklistField;
  }
})(typeof window !== "undefined" ? window : globalThis);
