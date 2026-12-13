/* ==========================================================================
   My Plan — Editor Rico de Documentos Nativos (Texto + Imagens + PDF A4) (v91)
   Compatível com Modo Profissional e Modo Pessoal, Desktop e Mobile
   ========================================================================== */
(function () {
  "use strict";

  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => window.MyPlanUtils?.esc
    ? window.MyPlanUtils.esc(s)
    : String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

  const t = (key, fallback, vars) => {
    let s = window.MyPlanI18n?.t ? window.MyPlanI18n.t(key, fallback) : (fallback || key);
    if (s === key && fallback) s = fallback;
    if (vars && typeof vars === "object") {
      Object.entries(vars).forEach(([k, v]) => { s = s.replaceAll(`{${k}}`, String(v ?? "")); });
    }
    return s;
  };

  let host = null;
  let currentDocId = null;
  let currentCardId = "";
  let currentTripId = "";
  let dirty = false;
  let autosaveTimer = null;
  let selectedImgEl = null;

  function uidDoc() {
    return "doc_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  // v142: mesmas tags de formatação de antes; só some o que pode executar código
  const DOC_FORBIDDEN_TAGS = "script, iframe, object, embed, style, link, meta, form, base, math, frame, frameset, template, noscript, portal, applet";
  // SVG colado continua aparecendo; só saem as partes dele que conseguem disparar código
  const DOC_FORBIDDEN_LOCAL = new Set(["script", "foreignobject", "animate", "set", "animatemotion", "animatetransform", "use", "handler", "listener"]);
  const DOC_URL_ATTRS = new Set(["href", "src", "action", "formaction", "xlink:href", "background", "poster", "data", "srcset"]);

  function isUnsafeDocUrl(value, name, tag) {
    const check = window.MyPlanUtils?.isUnsafeRichUrl;
    if (typeof check === "function") {
      if (name === "srcset") return String(value || "").split(",").some(part => check(part.trim().split(/\s+/)[0], "src", tag));
      return check(value, name, tag);
    }
    const norm = String(value || "").replace(/[\x00-\x20\x7f-\x9f]+/g, "").toLowerCase();
    return /^(javascript|vbscript|livescript):/.test(norm) || (norm.startsWith("data:") && !(name === "src" && /^data:image\/(png|jpe?g|gif|webp|bmp|avif|heic|svg\+xml)[;,]/.test(norm)));
  }

  function sanitizeDocHtml(rawHtml) {
    // Documento inerte: imagens não carregam e nenhum handler roda enquanto o HTML é limpo
    const doc = typeof DOMParser !== "undefined"
      ? new DOMParser().parseFromString(`<!DOCTYPE html><html><body>${String(rawHtml || "")}</body></html>`, "text/html")
      : null;
    const tmp = doc ? doc.body : document.createElement("div");
    if (!doc) tmp.innerHTML = String(rawHtml || "");
    tmp.querySelectorAll(DOC_FORBIDDEN_TAGS).forEach(el => el.remove());
    tmp.querySelectorAll("*").forEach(el => {
      if (DOC_FORBIDDEN_LOCAL.has(String(el.localName || "").toLowerCase())) el.remove();
    });
    tmp.querySelectorAll("*").forEach(el => {
      const tag = String(el.localName || el.tagName).toLowerCase();
      [...el.attributes].forEach(attr => {
        const name = attr.name.toLowerCase();
        if (name.startsWith("on") || name === "srcdoc") {
          el.removeAttribute(attr.name);
        } else if (DOC_URL_ATTRS.has(name) && isUnsafeDocUrl(attr.value, name, tag)) {
          el.removeAttribute(attr.name);
        }
      });
    });
    return tmp.innerHTML;
  }

  function getActiveTripRef() {
    if (!host) return null;
    if (currentTripId && typeof host.getTripById === "function") {
      try {
        const found = host.getTripById(currentTripId);
        if (found) return found;
      } catch {}
    }
    return host.getActiveTrip?.() || null;
  }

  function ensureDocsArray(trip) {
    if (!trip) return [];
    const active = host?.getActiveTrip?.();
    const liveState = (active && trip.id === active.id && typeof host?.getState === "function")
      ? host.getState()
      : null;
    if (liveState && trip.data !== liveState) {
      trip.data = liveState;
    }
    if (!trip.data) return [];
    if (!Array.isArray(trip.data.richDocs)) trip.data.richDocs = [];
    return trip.data.richDocs;
  }

  function getCurrentAuthorName() {
    const u = window.FeriasApi?.getUser?.() || window.FeriasApi?.getCurrentUser?.();
    return String(u?.nickname || u?.name || u?.email || "Usuário").trim();
  }

  function formatDateTime(ts) {
    if (!ts) return "";
    try {
      return new Date(ts).toLocaleString(window.MyPlanI18n?.getLang?.() || "pt-BR", {
        day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"
      });
    } catch {
      return "";
    }
  }

  function updateMetaLine(doc) {
    const metaEl = $("#rdocMeta");
    if (!metaEl) return;
    if (!doc) {
      metaEl.textContent = t("docs.newUnsaved", "Novo documento");
      return;
    }
    const upd = formatDateTime(doc.updatedAt || doc.createdAt);
    const author = doc.updatedByName || doc.authorName || getCurrentAuthorName();
    metaEl.textContent = t("docs.metaLine", "Atualizado em {date} · por {author}", { date: upd, author });
  }

  function setStatus(msg) {
    const el = $("#rdocStatus");
    if (el) el.textContent = msg || "";
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ""));
      fr.onerror = () => reject(new Error("Falha ao ler imagem."));
      fr.readAsDataURL(file);
    });
  }

  async function uploadImageAndInsert(file) {
    if (!file || !String(file.type || "").startsWith("image/")) {
      window.MyPlanUtils?.toast?.(t("docs.onlyImages", "Selecione um arquivo de imagem válido."));
      return;
    }
    const trip = getActiveTripRef();
    if (!trip) return;
    setStatus(t("docs.uploadingImg", "Enviando imagem..."));
    try {
      let imgSrc = "";
      const safeName = file.name || `imagem_${Date.now()}.png`;
      if (window.FeriasApi?.isServer?.() && window.FeriasApi?.uploadAttachment) {
        const meta = await window.FeriasApi.uploadAttachment(trip.id, currentCardId || "", file);
        imgSrc = window.FeriasApi.attachmentHref(meta.id);
      } else {
        // Fallback local/offline
        imgSrc = await readFileAsDataUrl(file);
      }
      insertFigureHtml(imgSrc, safeName);
      markDirty();
      setStatus(t("docs.imgInserted", "Imagem inserida."));
    } catch (err) {
      setStatus("");
      window.MyPlanUtils?.toast?.(err?.message || t("docs.imgError", "Erro ao enviar imagem."));
    }
  }

  function insertFigureHtml(src, alt) {
    const editor = $("#rdocEditor");
    if (!editor) return;
    editor.focus();
    const figHtml = `<figure class="rdoc-img-figure" contenteditable="false"><img src="${esc(src)}" alt="${esc(alt || "")}" style="width:100%;max-width:680px"><figcaption contenteditable="true">${esc(t("docs.captionPlaceholder", "Legenda opcional"))}</figcaption></figure><p><br></p>`;
    try {
      document.execCommand("insertHTML", false, figHtml);
    } catch {
      editor.insertAdjacentHTML("beforeend", figHtml);
    }
  }

  function insertChecklistItem() {
    const editor = $("#rdocEditor");
    if (!editor) return;
    editor.focus();
    const html = `<div class="rdoc-checklist-item"><input type="checkbox"><span>${esc(t("docs.checklistPlaceholder", "Item da lista"))}</span></div><p><br></p>`;
    try {
      document.execCommand("insertHTML", false, html);
    } catch {
      editor.insertAdjacentHTML("beforeend", html);
    }
    markDirty();
  }

  function insertSimpleTable() {
    const editor = $("#rdocEditor");
    if (!editor) return;
    editor.focus();
    const html = `<table><thead><tr><th>${esc(t("docs.col1", "Coluna 1"))}</th><th>${esc(t("docs.col2", "Coluna 2"))}</th><th>${esc(t("docs.col3", "Coluna 3"))}</th></tr></thead><tbody><tr><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr><tr><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr></tbody></table><p><br></p>`;
    try {
      document.execCommand("insertHTML", false, html);
    } catch {
      editor.insertAdjacentHTML("beforeend", html);
    }
    markDirty();
  }

  function markDirty() {
    dirty = true;
    setStatus(t("docs.unsavedChanges", "Alterações não salvas..."));
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      if (dirty && $("#richDocModal")?.open) {
        saveCurrentDoc({ silent: true });
      }
    }, 2500);
  }

  async function saveCurrentDoc({ silent = false } = {}) {
    const trip = getActiveTripRef();
    if (!trip) return null;
    if (trip.role === "viewer") {
      if (!silent) window.MyPlanUtils?.toast?.(t("common.readOnly", "Somente visualização."));
      return null;
    }
    const titleInput = $("#rdocTitle");
    const editor = $("#rdocEditor");
    if (!titleInput || !editor) return null;

    // Preservar estado checked dos checkboxes no HTML
    editor.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      if (cb.checked) cb.setAttribute("checked", "checked");
      else cb.removeAttribute("checked");
    });

    const title = String(titleInput.value || "").trim() || t("docs.untitled", "Documento sem título");
    const html = sanitizeDocHtml(editor.innerHTML);
    const docs = ensureDocsArray(trip);
    const now = Date.now();
    const author = getCurrentAuthorName();

    let doc = currentDocId ? docs.find(d => d && d.id === currentDocId) : null;
    if (doc) {
      doc.title = title;
      doc.html = html;
      doc.updatedAt = now;
      doc.updatedByName = author;
      if (currentCardId && !doc.cardId) doc.cardId = currentCardId;
    } else {
      doc = {
        id: uidDoc(),
        title,
        html,
        cardId: currentCardId || "",
        createdAt: now,
        updatedAt: now,
        authorName: author,
        updatedByName: author
      };
      docs.unshift(doc);
      currentDocId = doc.id;
    }

    dirty = false;
    clearTimeout(autosaveTimer);
    updateMetaLine(doc);
    setStatus(t("docs.saving", "Salvando..."));

    try {
      await host?.saveTrip?.(trip, silent ? "" : t("docs.savedOk", "Documento salvo!"));
      setStatus(t("docs.savedAt", "Salvo às {time}", {
        time: new Date().toLocaleTimeString(window.MyPlanI18n?.getLang?.() || "pt-BR", { hour: "2-digit", minute: "2-digit" })
      }));
      host?.onDocsChanged?.(trip, doc);
    } catch (err) {
      setStatus(t("docs.saveError", "Erro ao salvar"));
      if (!silent) window.MyPlanUtils?.toast?.(err?.message || "Erro ao salvar documento.");
    }
    return doc;
  }

  function openEditor({ docId = null, cardId = "", tripId = "" } = {}) {
    const dlg = $("#richDocModal");
    if (!dlg) return;
    currentTripId = tripId || host?.getActiveTrip?.()?.id || "";
    const trip = getActiveTripRef();
    if (!trip) return;
    const docs = ensureDocsArray(trip);
    const existing = docId ? docs.find(d => d && d.id === docId) : null;

    currentDocId = existing ? existing.id : null;
    currentCardId = existing ? (existing.cardId || cardId || "") : (cardId || "");
    dirty = false;
    selectedImgEl = null;
    updateImgResizeBar(null);

    const titleEl = $("#rdocTitle");
    const editorEl = $("#rdocEditor");
    if (titleEl) {
      titleEl.value = existing ? existing.title : "";
      titleEl.placeholder = t("docs.titlePlaceholder", "Título do documento...");
      titleEl.readOnly = trip.role === "viewer";
    }
    if (editorEl) {
      editorEl.innerHTML = existing ? sanitizeDocHtml(existing.html) : "";
      editorEl.contentEditable = trip.role === "viewer" ? "false" : "true";
      editorEl.dataset.placeholder = t("docs.bodyPlaceholder", "Escreva aqui, cole imagens (Ctrl+V) ou arraste fotos para o documento...");
    }

    const isViewer = trip.role === "viewer";
    if ($("#btnRdocSave")) $("#btnRdocSave").hidden = isViewer;
    if ($("#btnRdocDuplicate")) $("#btnRdocDuplicate").hidden = isViewer || !existing;
    if ($("#btnRdocDelete")) $("#btnRdocDelete").hidden = isViewer || !existing;

    updateMetaLine(existing);
    setStatus("");

    if (!dlg.open) dlg.showModal();
    setTimeout(() => {
      if (!existing && titleEl) titleEl.focus();
      else if (editorEl) editorEl.focus();
    }, 40);
  }

  async function duplicateDoc(docId, tripId = "") {
    currentTripId = tripId || currentTripId || host?.getActiveTrip?.()?.id || "";
    const trip = getActiveTripRef();
    if (!trip || trip.role === "viewer") return null;
    const docs = ensureDocsArray(trip);
    const src = docs.find(d => d && d.id === docId);
    if (!src) return null;
    const now = Date.now();
    const author = getCurrentAuthorName();
    const copy = {
      id: uidDoc(),
      title: `${src.title} (${t("docs.copySuffix", "Cópia")})`,
      html: src.html || "",
      cardId: src.cardId || "",
      createdAt: now,
      updatedAt: now,
      authorName: author,
      updatedByName: author
    };
    docs.unshift(copy);
    await host?.saveTrip?.(trip, t("docs.duplicatedOk", "Documento duplicado!"));
    host?.onDocsChanged?.(trip, copy);
    return copy;
  }

  async function renameDoc(docId, newTitle, tripId = "") {
    currentTripId = tripId || currentTripId || host?.getActiveTrip?.()?.id || "";
    const trip = getActiveTripRef();
    if (!trip || trip.role === "viewer") return false;
    const docs = ensureDocsArray(trip);
    const doc = docs.find(d => d && d.id === docId);
    if (!doc) return false;
    const clean = String(newTitle || "").trim();
    if (!clean) return false;
    doc.title = clean;
    doc.updatedAt = Date.now();
    doc.updatedByName = getCurrentAuthorName();
    await host?.saveTrip?.(trip, t("docs.renamedOk", "Documento renomeado!"));
    host?.onDocsChanged?.(trip, doc);
    return true;
  }

  async function deleteDoc(docId, tripId = "") {
    currentTripId = tripId || currentTripId || host?.getActiveTrip?.()?.id || "";
    const trip = getActiveTripRef();
    if (!trip || trip.role === "viewer") return false;
    const docs = ensureDocsArray(trip);
    const idx = docs.findIndex(d => d && d.id === docId);
    if (idx < 0) return false;
    const title = docs[idx].title || t("docs.untitled", "Documento");
    if (!confirm(t("docs.confirmDelete", `Excluir permanentemente o documento "${title}"?`).replace("{title}", title))) {
      return false;
    }
    docs.splice(idx, 1);
    await host?.saveTrip?.(trip, t("docs.deletedOk", "Documento excluído."));
    host?.onDocsChanged?.(trip, null);
    return true;
  }

  function exportDocToPdf(docOrCurrent) {
    let title = "";
    let html = "";
    let meta = "";
    if (docOrCurrent && typeof docOrCurrent === "object") {
      title = docOrCurrent.title || t("docs.untitled", "Documento");
      html = sanitizeDocHtml(docOrCurrent.html || "");
      meta = `${formatDateTime(docOrCurrent.updatedAt || docOrCurrent.createdAt)} · ${docOrCurrent.updatedByName || docOrCurrent.authorName || ""}`;
    } else {
      title = String($("#rdocTitle")?.value || "").trim() || t("docs.untitled", "Documento");
      html = sanitizeDocHtml($("#rdocEditor")?.innerHTML || "");
      meta = $("#rdocMeta")?.textContent || "";
    }

    const win = window.open("", "_blank", "width=900,height=1050");
    if (!win) {
      window.MyPlanUtils?.toast?.(t("docs.popupBlocked", "Permita pop-ups para exportar o PDF."));
      return;
    }
    const baseHref = window.location.origin;
    win.document.write(`<!DOCTYPE html>
<html lang="${esc(window.MyPlanI18n?.getLang?.() || "pt-BR")}">
<head>
  <meta charset="utf-8">
  <base href="${esc(baseHref)}/">
  <title>${esc(title)} — My Plan</title>
  <style>
    @page { size: A4 portrait; margin: 18mm 16mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #000000;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 11.5pt;
      line-height: 1.6;
    }
    .doc-header {
      border-bottom: 1.5px solid #cbd5e1;
      padding-bottom: 10px;
      margin-bottom: 18px;
    }
    .doc-title {
      margin: 0 0 4px;
      font-size: 20pt;
      font-weight: 800;
      color: #000000;
    }
    .doc-meta {
      font-size: 9pt;
      color: #475569;
    }
    h1 { font-size: 16pt; margin: 14px 0 6px; color: #000000; }
    h2 { font-size: 13.5pt; margin: 12px 0 5px; color: #000000; }
    h3 { font-size: 11.5pt; margin: 10px 0 4px; color: #000000; }
    p { margin: 0 0 8px; }
    blockquote {
      margin: 10px 0;
      padding: 8px 12px;
      border-left: 3px solid #2563eb;
      background: #f8fafc;
      color: #334155;
    }
    hr { border: 0; border-top: 1px solid #cbd5e1; margin: 14px 0; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0; page-break-inside: avoid; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; }
    figure { margin: 14px auto; text-align: center; page-break-inside: avoid; }
    figure img, img { max-width: 100%; height: auto; border-radius: 4px; }
    figcaption { font-size: 9pt; color: #475569; margin-top: 4px; }
    .rdoc-checklist-item { display: flex; align-items: flex-start; gap: 6px; margin: 4px 0; }
    .no-print { margin-bottom: 16px; padding: 10px 14px; background: #f1f5f9; border-radius: 8px; display: flex; justify-content: flex-end; gap: 8px; }
    @media print { .no-print { display: none !important; } }
  </style>
</head>
<body>
  <div class="no-print">
    <button onclick="window.print()" style="padding:8px 16px;border-radius:8px;border:0;background:#2563eb;color:#fff;font-weight:700;cursor:pointer">Salvar / Imprimir PDF</button>
  </div>
  <header class="doc-header">
    <h1 class="doc-title">${esc(title)}</h1>
    <div class="doc-meta">${esc(meta)}</div>
  </header>
  <main class="doc-content">${html}</main>
  <script>
    window.addEventListener("load", function() {
      setTimeout(function() { window.print(); }, 350);
    });
  </script>
</body>
</html>`);
    win.document.close();
  }

  function updateImgResizeBar(img) {
    selectedImgEl = img || null;
    const bar = $("#rdocImgResizeBar");
    if (bar) bar.hidden = !selectedImgEl;
  }

  function bindToolbarAndEvents() {
    const dlg = $("#richDocModal");
    if (!dlg || dlg.dataset.rdocBound) return;
    dlg.dataset.rdocBound = "1";

    const editor = $("#rdocEditor");
    const titleEl = $("#rdocTitle");
    const imgInput = $("#rdocImgInput");

    dlg.querySelectorAll("[data-rdoc-cmd]").forEach(btn => {
      btn.addEventListener("mousedown", e => e.preventDefault());
      btn.addEventListener("click", () => {
        if (!editor || editor.contentEditable === "false") return;
        const cmd = btn.dataset.rdocCmd;
        const val = btn.dataset.rdocVal || null;
        editor.focus();
        if (cmd === "checklist") {
          insertChecklistItem();
        } else if (cmd === "table") {
          insertSimpleTable();
        } else if (cmd === "link") {
          const url = prompt(t("docs.linkPrompt", "URL do link (https://...):"), "https://");
          if (url && /^https?:\/\//i.test(url.trim())) {
            document.execCommand("createLink", false, url.trim());
            markDirty();
          }
        } else if (cmd === "image") {
          imgInput?.click();
        } else if (cmd === "formatBlock" && val) {
          document.execCommand("formatBlock", false, val);
          markDirty();
        } else {
          document.execCommand(cmd, false, val);
          markDirty();
        }
      });
    });

    dlg.querySelectorAll("[data-rdoc-imgw]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (!selectedImgEl) return;
        selectedImgEl.style.width = btn.dataset.rdocImgw;
        markDirty();
      });
    });

    if (imgInput) {
      imgInput.addEventListener("change", async () => {
        const files = [...(imgInput.files || [])];
        imgInput.value = "";
        for (const f of files) {
          await uploadImageAndInsert(f);
        }
      });
    }

    if (editor) {
      editor.addEventListener("input", markDirty);
      editor.addEventListener("click", (e) => {
        if (e.target && e.target.tagName === "IMG") {
          updateImgResizeBar(e.target);
        } else {
          updateImgResizeBar(null);
        }
      });
      // Colar imagem (Ctrl+V)
      editor.addEventListener("paste", async (e) => {
        if (editor.contentEditable === "false") return;
        const items = [...(e.clipboardData?.items || [])];
        const imgItem = items.find(it => it.kind === "file" && String(it.type || "").startsWith("image/"));
        if (imgItem) {
          e.preventDefault();
          const file = imgItem.getAsFile();
          if (file) await uploadImageAndInsert(file);
        }
      });
      // Arrastar e soltar (Drag & Drop)
      editor.addEventListener("dragover", (e) => {
        if (editor.contentEditable === "false") return;
        e.preventDefault();
        editor.classList.add("is-dragover");
      });
      editor.addEventListener("dragleave", () => editor.classList.remove("is-dragover"));
      editor.addEventListener("drop", async (e) => {
        editor.classList.remove("is-dragover");
        if (editor.contentEditable === "false") return;
        const files = [...(e.dataTransfer?.files || [])].filter(f => String(f.type || "").startsWith("image/"));
        if (files.length) {
          e.preventDefault();
          for (const f of files) {
            await uploadImageAndInsert(f);
          }
        }
      });
    }

    if (titleEl) {
      titleEl.addEventListener("input", markDirty);
    }

    $("#btnRdocSave")?.addEventListener("click", () => saveCurrentDoc({ silent: false }));
    $("#btnRdocPdf")?.addEventListener("click", async () => {
      if (dirty) await saveCurrentDoc({ silent: true });
      exportDocToPdf();
    });
    $("#btnRdocDuplicate")?.addEventListener("click", async () => {
      if (!currentDocId) return;
      if (dirty) await saveCurrentDoc({ silent: true });
      const copy = await duplicateDoc(currentDocId, currentTripId);
      if (copy) openEditor({ docId: copy.id, tripId: currentTripId });
    });
    $("#btnRdocDelete")?.addEventListener("click", async () => {
      if (!currentDocId) return;
      const ok = await deleteDoc(currentDocId, currentTripId);
      if (ok && dlg.open) dlg.close();
    });
    $("#btnRdocClose")?.addEventListener("click", async () => {
      if (dirty) await saveCurrentDoc({ silent: true });
      if (dlg.open) dlg.close();
    });
  }

  function init(api) {
    host = api;
    bindToolbarAndEvents();
  }

  function getCardRichDocs(trip, cardId) {
    if (!trip || !trip.data || !Array.isArray(trip.data.richDocs) || !cardId) return [];
    return trip.data.richDocs.filter(d => d && d.cardId === cardId);
  }

  window.MyPlanDocEditor = {
    init,
    openNew: (opts = {}) => openEditor({ docId: null, cardId: opts.cardId || "", tripId: opts.tripId || "" }),
    openDoc: (docId, tripId = "") => openEditor({ docId, tripId }),
    renameDoc,
    duplicateDoc,
    deleteDoc,
    exportDocToPdf,
    getCardRichDocs,
    sanitizeDocHtml
  };
})();
