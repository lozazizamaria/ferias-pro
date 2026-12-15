/* Ziza — ditado por voz nos campos do cartão (v174)
   Em cada campo de texto do cartão (título, descrição/escopo/pauta, observações da viagem,
   nova subtarefa/checklist e Ações Adotadas) aparecem:
   • microfone: fala e o texto entra AO FINAL do que já existe (abaixo, em campos de várias linhas);
   • varinha: melhora com IA só o trecho ditado, que continua no mesmo lugar (depois do texto que já existia);
   • ampliar (campos de várias linhas): abre o campo em tela grande, com os mesmos botões.
   O ditado usa o reconhecimento de voz do próprio navegador (sem custo). Onde não existe,
   grava o áudio e transcreve com a IA (usa créditos). */
(function (root) {
  "use strict";
  const doc = root.document;
  const FIELDS = "#pc-name, #pc-notes, #pc-travelNotes, #pc-newSubtask, #f-name, #f-notes, #f-newSubtask, .actlog-input, .fd-full-ta";
  const T = (k, f, v) => {
    const t = root.MyPlanI18n?.t;
    let s = t ? t("fd." + k, v || null, f) : f;
    if (!t && v) Object.keys(v).forEach(x => { s = s.split(`{${x}}`).join(String(v[x])); });
    return s;
  };
  const SVG = (d, s = 16) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICO = {
    mic: SVG('<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><path d="M12 17v4"/>'),
    stop: SVG('<rect x="6" y="6" width="12" height="12" rx="2"/>'),
    ai: SVG('<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>'),
    expand: SVG('<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/>'),
    x: SVG('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>')
  };
  const SR = root.SpeechRecognition || root.webkitSpeechRecognition || null;
  const canRecord = () => Boolean(root.navigator?.mediaDevices?.getUserMedia && root.MediaRecorder);
  const canDictate = () => Boolean(SR) || canRecord();

  /* estado por campo: onde começa o trecho ditado (sempre no fim do campo) */
  const ST = new WeakMap();
  const st = f => { let s = ST.get(f); if (!s) { s = { segStart: -1 }; ST.set(f, s); } return s; };
  let active = null; // { field, rec?, mr?, stream?, finals, base, sep, stopping }

  const isMulti = f => f.tagName === "TEXTAREA";
  function fire(f) {
    f.dispatchEvent(new Event("input", { bubbles: true }));
    f.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function labelOf(f) {
    if (f.dataset.fdLabel) return f.dataset.fdLabel;
    const lab = f.closest("label");
    const sp = lab?.querySelector("span");
    const txt = (sp?.textContent || lab?.childNodes?.[0]?.textContent || f.getAttribute("aria-label") || f.placeholder || "").trim();
    return txt.replace(/\s*\*\s*$/, "").slice(0, 80);
  }
  function setStatus(f, msg, kind) {
    const bar = f._fdBar;
    const el = bar?.querySelector(".fd-status");
    if (!el) return;
    el.textContent = msg || "";
    el.dataset.kind = kind || "";
    el.hidden = !msg;
    clearTimeout(el._t);
    if (msg && kind !== "live") el._t = setTimeout(() => { el.hidden = true; }, kind === "err" ? 6000 : 3000);
  }
  function paint(f) {
    const bar = f._fdBar;
    if (!bar) return;
    const on = active?.field === f;
    const mic = bar.querySelector("[data-fd=mic]");
    mic.classList.toggle("is-on", on);
    mic.innerHTML = on ? ICO.stop : ICO.mic;
    mic.title = mic.ariaLabel = on ? T("stop", "Parar ditado") : T("mic", "Ditar por voz");
    mic.setAttribute("aria-pressed", String(on));
    const ai = bar.querySelector("[data-fd=ai]");
    ai.disabled = on || st(f).segStart < 0 || !String(f.value).slice(st(f).segStart).trim();
  }

  /* ---------- texto: sempre acrescentado no fim ---------- */
  function beginSegment(f) {
    const base = String(f.value || "");
    const sep = !base.trim() ? "" : (isMulti(f) ? (base.endsWith("\n") ? "" : "\n") : (/\s$/.test(base) ? "" : " "));
    const s = st(f);
    s.segStart = (base.trim() ? base : "").length + sep.length;
    return { base: base.trim() ? base : "", sep };
  }
  function writeTail(f, a, text) {
    const clean = String(text || "").replace(/\s+/g, m => (isMulti(f) && /\n/.test(m) ? "\n" : " ")).replace(/^\s+/, "");
    f.value = a.base + (clean ? a.sep + clean : "");
    if (!clean) st(f).segStart = -1;
    else st(f).segStart = a.base.length + a.sep.length;
    if (isMulti(f)) { f.scrollTop = f.scrollHeight; }
    fire(f);
  }
  const cap = s => s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s;

  /* ---------- ditado ---------- */
  async function start(f) {
    if (active) { const same = active.field === f; await stop(); if (same) return; }
    if (!canDictate()) return setStatus(f, T("noSupport", "Este navegador não permite ditado."), "err");
    const a = { field: f, finals: "", stopping: false, ...beginSegment(f) };
    const capIt = s => (!a.base || isMulti(f) ? cap(s) : s);
    active = a;
    paint(f);
    if (SR) {
      const rec = new SR();
      a.rec = rec;
      rec.lang = root.MyPlanI18n?.getLang?.() || root.navigator.language || "pt-BR";
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = ev => {
        let interim = "";
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const r = ev.results[i];
          if (r.isFinal) a.finals = (a.finals ? a.finals + " " : "") + r[0].transcript.trim();
          else interim += r[0].transcript;
        }
        writeTail(f, a, capIt((a.finals + (interim ? " " + interim.trim() : "")).trim()));
      };
      rec.onerror = ev => {
        if (ev.error === "no-speech" || ev.error === "aborted") return;
        a.stopping = true;
        setStatus(f, ev.error === "not-allowed" || ev.error === "service-not-allowed" ? T("denied", "Permita o uso do microfone para ditar.") : T("err", "O ditado parou. Toque no microfone para continuar."), "err");
      };
      rec.onend = () => {
        // o navegador encerra sozinho depois de uma pausa: continua ouvindo até a pessoa parar
        if (active === a && !a.stopping) { try { rec.start(); return; } catch {} }
        if (active === a) finish(a);
      };
      try { rec.start(); setStatus(f, T("listening", "Ouvindo… fale à vontade. Toque de novo para parar."), "live"); }
      catch { finish(a); setStatus(f, T("err", "O ditado parou. Toque no microfone para continuar."), "err"); }
      return;
    }
    // sem reconhecimento no navegador: grava e transcreve com a IA
    try {
      a.stream = await root.navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const chunks = [];
      a.mr = new MediaRecorder(a.stream);
      a.mr.ondataavailable = e => { if (e.data?.size) chunks.push(e.data); };
      a.mr.onstop = async () => {
        try { a.stream.getTracks().forEach(t => t.stop()); } catch {}
        const blob = new Blob(chunks, { type: a.mr.mimeType || "audio/webm" });
        finish(a);
        if (!blob.size) return;
        setStatus(f, T("transcribing", "Transcrevendo…"), "live");
        try {
          const dataBase64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(blob); });
          const out = await root.FeriasApi.aiTranscribeAudio({ dataBase64, mimeType: blob.type });
          const text = String(out?.text || out?.transcript || "").trim();
          const seg = beginSegment(f);
          writeTail(f, seg, !seg.base || isMulti(f) ? cap(text) : text);
          setStatus(f, text ? "" : T("nothing", "Não entendi nada. Tente de novo."), text ? "" : "err");
          paint(f);
        } catch (err) { setStatus(f, String(err?.message || T("err", "O ditado parou. Toque no microfone para continuar.")), "err"); }
      };
      a.mr.start();
      setStatus(f, T("listening", "Ouvindo… fale à vontade. Toque de novo para parar."), "live");
    } catch {
      finish(a);
      setStatus(f, T("denied", "Permita o uso do microfone para ditar."), "err");
    }
  }
  function finish(a) {
    if (active === a) active = null;
    const f = a.field;
    if (st(f).segStart >= 0 && !String(f.value).slice(st(f).segStart).trim()) st(f).segStart = -1;
    const s = f._fdBar?.querySelector(".fd-status");
    if (s?.dataset.kind === "live") s.hidden = true;
    paint(f);
  }
  async function stop() {
    const a = active;
    if (!a) return;
    a.stopping = true;
    if (a.rec) { try { a.rec.stop(); } catch { finish(a); } setTimeout(() => { if (active === a) finish(a); }, 1500); }
    else if (a.mr && a.mr.state !== "inactive") { try { a.mr.stop(); } catch { finish(a); } }
    else finish(a);
  }

  /* ---------- melhorar o trecho ditado com IA ---------- */
  async function improve(f) {
    const s = st(f);
    const seg = s.segStart >= 0 ? String(f.value).slice(s.segStart) : "";
    if (!seg.trim()) return setStatus(f, T("aiNone", "Dite algo primeiro para melhorar com IA."), "err");
    const btn = f._fdBar?.querySelector("[data-fd=ai]");
    if (btn) { btn.disabled = true; btn.classList.add("is-busy"); }
    setStatus(f, T("aiBusy", "Melhorando com IA…"), "live");
    try {
      const isTitle = f.id === "pc-name" || f.id === "f-name";
      const res = await root.FeriasApi.aiImproveText({ text: seg, field: isTitle ? "title" : "text", fieldLabel: labelOf(f) });
      const out = String(res?.text || "").trim();
      if (!out) throw new Error(T("aiErr", "A IA não conseguiu melhorar o texto."));
      // o texto que já existia fica intacto; o trecho ditado é trocado pela versão melhorada, no mesmo lugar
      f.value = String(f.value).slice(0, s.segStart) + out;
      fire(f);
      setStatus(f, T("aiDone", "Texto ditado melhorado com IA."), "ok");
    } catch (err) {
      const m = String(err?.message || "");
      setStatus(f, err?.status === 402 || /cr[ée]dit/i.test(m) ? T("aiCredits", "Créditos de IA insuficientes para melhorar o texto.")
        : /GEMINI_NOT_CONFIGURED/.test(m) ? T("aiOff", "A IA não está disponível agora.") : (m || T("aiErr", "A IA não conseguiu melhorar o texto.")), "err");
    } finally {
      if (btn) btn.classList.remove("is-busy");
      paint(f);
    }
  }

  /* ---------- campo em tela grande ---------- */
  function openFull(f) {
    if (active) stop();
    let dlg = doc.getElementById("fdFull");
    if (!dlg) {
      dlg = doc.createElement("dialog");
      dlg.id = "fdFull";
      dlg.className = "fd-full";
      doc.body.appendChild(dlg);
    }
    dlg.innerHTML = `<form method="dialog" class="fd-full-in">
      <div class="fd-full-h"><b>${esc(labelOf(f) || T("expand", "Ampliar"))}</b><button type="button" class="fd-b" data-fdfull="close" aria-label="${esc(T("close", "Fechar"))}">${ICO.x}</button></div>
      <textarea class="fd-full-ta" data-fd-label="${esc(labelOf(f))}" placeholder="${esc(f.placeholder || "")}"></textarea>
      <div class="fd-full-f"><button type="button" class="btn ghost" data-fdfull="close">${esc(T("cancel", "Cancelar"))}</button><button type="button" class="btn primary" data-fdfull="done">${esc(T("done", "Concluir"))}</button></div>
    </form>`;
    const ta = dlg.querySelector("textarea");
    ta.value = f.value;
    ta.maxLength = f.maxLength > 0 ? f.maxLength : 20000;
    const fs = st(f);
    if (fs.segStart >= 0) st(ta).segStart = fs.segStart;
    const close = save => {
      if (active?.field === ta) stop();
      if (save) {
        f.value = ta.value;
        st(f).segStart = st(ta).segStart;
        fire(f);
        paint(f);
      }
      dlg.close();
      try { f.focus({ preventScroll: true }); } catch {}
    };
    dlg.onclick = ev => {
      const b = ev.target.closest("[data-fdfull]");
      if (b) close(b.dataset.fdfull === "done");
    };
    dlg.oncancel = ev => { ev.preventDefault(); close(false); };
    decorate(ta);
    try { dlg.showModal(); } catch { dlg.setAttribute("open", ""); }
    setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); ta.scrollTop = ta.scrollHeight; }, 30);
  }
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ---------- botões junto de cada campo ---------- */
  function decorate(f) {
    if (!f || f._fdBar || f.dataset.fd === "off") return;
    const bar = doc.createElement("span");
    bar.className = `fd-bar ${isMulti(f) ? "fd-multi" : "fd-single"}`;
    bar.innerHTML = `<span class="fd-status" hidden aria-live="polite"></span>
      ${canDictate() ? `<button type="button" class="fd-b fd-mic" data-fd="mic" title="${esc(T("mic", "Ditar por voz"))}" aria-label="${esc(T("mic", "Ditar por voz"))}" aria-pressed="false">${ICO.mic}</button>
      <button type="button" class="fd-b fd-ai" data-fd="ai" title="${esc(T("ai", "Melhorar o texto ditado com IA"))}" aria-label="${esc(T("ai", "Melhorar o texto ditado com IA"))}" disabled>${ICO.ai}</button>` : ""}
      ${isMulti(f) && !f.classList.contains("fd-full-ta") ? `<button type="button" class="fd-b" data-fd="expand" title="${esc(T("expand", "Ampliar"))}" aria-label="${esc(T("expand", "Ampliar"))}">${ICO.expand}</button>` : ""}`;
    if (!bar.querySelector("[data-fd]")) return;
    f._fdBar = bar;
    f.classList.add("fd-field");
    f.insertAdjacentElement("afterend", bar);
    bar.addEventListener("click", ev => {
      const b = ev.target.closest("[data-fd]");
      if (!b) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (b.dataset.fd === "mic") start(f);
      else if (b.dataset.fd === "ai") improve(f);
      else if (b.dataset.fd === "expand") openFull(f);
    });
    // se a pessoa apagar o trecho ditado à mão, a varinha some
    f.addEventListener("input", () => { if (active?.field !== f && st(f).segStart > String(f.value).length) st(f).segStart = -1; paint(f); });
    paint(f);
  }
  function scan() {
    doc.querySelectorAll(FIELDS).forEach(decorate);
  }
  let queued = false;
  const queue = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; scan(); }); };
  function init() {
    scan();
    new MutationObserver(queue).observe(doc.body, { childList: true, subtree: true });
    // fechar o cartão para o ditado
    doc.addEventListener("close", ev => { if (active && ev.target?.contains?.(active.field)) stop(); }, true);
    root.addEventListener("myplan:langchange", () => {
      doc.querySelectorAll(".fd-field").forEach(f => { f._fdBar?.remove(); f._fdBar = null; });
      scan();
    });
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init); else init();

  root.MyPlanFieldDictation = { decorate, start, stop, improve, openFull, _state: () => ({ active }) };
})(window);
