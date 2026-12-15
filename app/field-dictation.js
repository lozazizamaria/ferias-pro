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
  const FIELDS = "#pc-name, #pc-notes, #pc-travelNotes, #pc-newSubtask, #f-name, #f-notes, #f-newSubtask, .actlog-input, #cardPresInstr, #cardPresEditBody, .fd-full-ta";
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
    if (msg && kind !== "live" && kind !== "keep") el._t = setTimeout(() => { el.hidden = true; }, kind === "err" ? 6000 : 3000);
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

  /* ---------- ditado ----------
     v175: além do reconhecimento do navegador (que depende da internet), o áudio é gravado
     no aparelho ao mesmo tempo (MyPlanRecGuard, salvo a cada ~2 s). Se a internet cair, o
     ditado continua gravando; ao parar, o áudio vira texto pela IA — na hora, se houver
     conexão, ou sozinho quando a internet voltar. Nada do que foi falado se perde. */
  const RG = () => root.MyPlanRecGuard;
  const offlineNow = () => root.navigator && root.navigator.onLine === false;
  const netErr = e => offlineNow() || e?.name === "AbortError"
    || /failed to fetch|networkerror|network error|load failed|timeout|tempo limite|offline/i.test(String(e?.message || e || ""));
  const keyOf = f => { const o = f._fdOrigin || f; return o.id || (o.classList.contains("actlog-input") ? "actlog" : ""); };
  const cardCtx = () => { try { return root.MyPlanAgendaHost?.context?.() || {}; } catch { return {}; } };
  const stopTracks = a => { try { a.stream?.getTracks().forEach(t => t.stop()); } catch {} a.stream = null; };
  const memPending = []; // reserva se o aparelho não tiver IndexedDB

  async function openLocal(a) {
    if (!canRecord()) return false;
    try {
      a.stream = await root.navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      a.chunks = [];
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find(m => root.MediaRecorder.isTypeSupported?.(m)) || "";
      a.mr = RG()?.makeRecorder ? RG().makeRecorder(a.stream, mime) : (mime ? new MediaRecorder(a.stream, { mimeType: mime }) : new MediaRecorder(a.stream));
      a.mr.ondataavailable = e => { if (e.data?.size) a.chunks.push(e.data); };
      const c = cardCtx();
      const f = a.field;
      a.guard = RG()?.attach?.(a.mr, a.stream, {
        source: "dictation", label: labelOf(f._fdOrigin || f),
        meta: { field: keyOf(f), cardId: String(c.cardId || ""), tripId: String(c.tripId || ""), label: labelOf(f._fdOrigin || f) }
      }) || null;
      a.mr.start(1000);
      return true;
    } catch {
      stopTracks(a);
      a.mr = null;
      return false;
    }
  }
  function stopLocal(a) {
    return new Promise(resolve => {
      const mr = a.mr;
      const done = () => { stopTracks(a); resolve(new Blob(a.chunks || [], { type: (mr?.mimeType || "audio/webm").split(";")[0] })); };
      if (!mr || mr.state === "inactive") return done();
      mr.addEventListener("stop", done, { once: true });
      try { mr.stop(); } catch { done(); }
    });
  }

  async function start(f) {
    if (active) { const same = active.field === f; await stop(); if (same) return; }
    if (!canDictate()) return setStatus(f, T("noSupport", "Este navegador não permite ditado."), "err");
    const a = { field: f, finals: "", interim: "", stopping: false, srDead: !SR, netLost: false, ...beginSegment(f) };
    a.segIdx = a.base.length + a.sep.length;
    a.capIt = s => (!a.base || isMulti(f) ? cap(s) : s);
    active = a;
    paint(f);
    setStatus(f, T("listening", "Ouvindo… fale à vontade. Toque de novo para parar."), "live");
    const local = await openLocal(a);
    if (active !== a) { if (a.mr) { await stopLocal(a); a.guard?.done(); } return; }
    if (!SR) {
      if (!local) { finish(a); return setStatus(f, T("denied", "Permita o uso do microfone para ditar."), "err"); }
      return setStatus(f, offlineNow() ? T("offlineRec", "Sem internet — continuo gravando no aparelho. Toque para parar quando terminar.") : T("recOnly", "Gravando… o texto aparece quando você parar."), "live");
    }
    if (offlineNow()) {
      if (local) { a.srDead = true; a.netLost = true; return setStatus(f, T("offlineRec", "Sem internet — continuo gravando no aparelho. Toque para parar quando terminar."), "live"); }
    }
    const rec = new SR();
    a.rec = rec;
    rec.lang = root.MyPlanI18n?.getLang?.() || root.navigator.language || "pt-BR";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = ev => {
      if (a.srDead) return;
      let interim = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i];
        if (r.isFinal) a.finals = (a.finals ? a.finals + " " : "") + r[0].transcript.trim();
        else interim += r[0].transcript;
      }
      a.interim = interim.trim();
      writeTail(f, a, a.capIt((a.finals + (a.interim ? " " + a.interim : "")).trim()));
    };
    rec.onerror = ev => {
      if (ev.error === "no-speech" || ev.error === "aborted") return;
      if (ev.error === "network") return lostNet(a);
      if (a.mr) { a.srDead = true; if (active === a) setStatus(f, T("recOnly", "Gravando… o texto aparece quando você parar."), "live"); return; }
      a.stopping = true;
      setStatus(f, ev.error === "not-allowed" || ev.error === "service-not-allowed" ? T("denied", "Permita o uso do microfone para ditar.") : T("err", "O ditado parou. Toque no microfone para continuar."), "err");
    };
    rec.onend = () => {
      if (active !== a) return;
      // o navegador encerra sozinho depois de uma pausa: continua ouvindo até a pessoa parar
      if (!a.stopping && !a.srDead) { try { rec.start(); return; } catch {} }
      if (a.mr && !a.stopping) { a.srDead = true; return; } // segue gravando no aparelho
      if (!a.mr) finish(a);
    };
    try { rec.start(); }
    catch {
      if (a.mr) { a.srDead = true; setStatus(f, T("recOnly", "Gravando… o texto aparece quando você parar."), "live"); }
      else { finish(a); setStatus(f, T("err", "O ditado parou. Toque no microfone para continuar."), "err"); }
    }
  }
  function lostNet(a) {
    if (a.netLost) return;
    a.netLost = true;
    a.srDead = true;
    try { a.rec?.abort(); } catch {}
    if (active !== a) return;
    if (a.mr) setStatus(a.field, T("offlineRec", "Sem internet — continuo gravando no aparelho. Toque para parar quando terminar."), "live");
    else { a.stopping = true; finish(a); setStatus(a.field, T("offlineNoRec", "A internet caiu e o ditado parou. O que já apareceu no campo continua lá."), "keep"); }
  }
  root.addEventListener("offline", () => { if (active && active.rec && !active.netLost) lostNet(active); });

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
    try { a.rec?.stop(); } catch {}
    const blob = a.mr ? await stopLocal(a) : null;
    finish(a);
    if (!blob || !blob.size) { a.guard?.done(); return; }
    const said = `${a.finals} ${a.interim}`.trim();
    // o navegador escreveu tudo: a cópia de segurança do áudio não é mais necessária (sem custo)
    if (!a.srDead && said) { a.guard?.done(); return; }
    await transcribeLocal(a, blob);
  }

  async function transcribeBlob(blob) {
    const dataBase64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(blob); });
    const out = await root.FeriasApi.aiTranscribeAudio({ dataBase64, mimeType: blob.type || "audio/webm" });
    return String(out?.transcript || out?.text || "").trim();
  }
  const partialOf = a => { const v = String(a.field.value); return v.startsWith(a.base) ? v.slice(a.segIdx) : ""; };
  async function transcribeLocal(a, blob) {
    const f = a.field;
    const partial = partialOf(a);
    if (offlineNow()) return keepForLater(a, blob, partial);
    setStatus(f, T("transcribing", "Transcrevendo…"), "live");
    try {
      const text = await transcribeBlob(blob);
      a.guard?.done();
      if (!text) return setStatus(f, partial ? "" : T("nothing", "Não entendi nada. Tente de novo."), partial ? "" : "err");
      // troca o trecho que o navegador chegou a escrever (talvez incompleto) pela transcrição do áudio inteiro
      if (String(f.value).startsWith(a.base)) writeTail(f, a, a.capIt(text));
      else { const seg = beginSegment(f); writeTail(f, seg, !seg.base || isMulti(f) ? cap(text) : text); }
      paint(f);
      setStatus(f, a.netLost ? T("recovered", "Pronto: o áudio gravado sem internet virou texto.") : "", a.netLost ? "ok" : "");
    } catch (err) {
      if (netErr(err)) return keepForLater(a, blob, partial);
      const m = String(err?.message || "");
      if (a.guard) { a.guard.setMeta({ failed: true, partial }); a.guard.keep(); }
      setStatus(f, (/402|cr[ée]dit/i.test(m) ? T("aiCredits", "Créditos de IA insuficientes para melhorar o texto.") : m) + " " + T("keptFail", "O áudio ficou salvo neste aparelho e pode ser transcrito depois."), "keep");
    }
  }
  function keepForLater(a, blob, partial) {
    if (a.guard) { a.guard.setMeta({ offline: true, partial }); a.guard.keep(); }
    else memPending.push({ blob, meta: { field: keyOf(a.field), ...cardCtx(), label: labelOf(a.field._fdOrigin || a.field), partial }, at: Date.now() });
    setStatus(a.field, T("offlineKept", "Sem internet: o áudio ficou guardado neste aparelho. O texto entra sozinho quando a internet voltar."), "keep");
  }

  /* entrega o texto de um ditado que ficou guardado: no campo, se o cartão ainda estiver aberto;
     senão, nas observações do próprio cartão; sem cartão salvo, numa janela para copiar */
  function liveField(meta) {
    const f = meta.field === "actlog" ? doc.querySelector("dialog[open] .actlog-input") : (meta.field ? doc.getElementById(meta.field) : null);
    if (!f || !f.closest("dialog")?.open) return null;
    const c = cardCtx();
    return String(c.cardId || "") === String(meta.cardId || "") ? f : null;
  }
  async function deliver(text, meta, when) {
    const f = liveField(meta);
    if (f) {
      const v = String(f.value);
      const partial = String(meta.partial || "");
      if (partial && v.endsWith(partial)) { const pre = v.slice(0, v.length - partial.length); f.value = pre + (!pre.trim() || isMulti(f) ? cap(text) : text); }
      else { const seg = beginSegment(f); writeTail(f, seg, !seg.base || isMulti(f) ? cap(text) : text); }
      fire(f);
      paint(f);
      setStatus(f, T("recovered", "Pronto: o áudio gravado sem internet virou texto."), "ok");
      return;
    }
    const H = root.MyPlanAgendaHost;
    if (meta.cardId && meta.tripId && H) {
      let tr = H.getProject?.(meta.tripId);
      if (!tr) { try { tr = await H.loadProject?.(meta.tripId); } catch {} }
      const card = tr?.data?.activities?.find?.(x => x && String(x.id) === String(meta.cardId));
      if (card && tr.role !== "viewer") {
        const notes = String(card.notes || "");
        const partial = String(meta.partial || "");
        if ((meta.field === "pc-notes" || meta.field === "f-notes") && partial && notes.endsWith(partial)) card.notes = notes.slice(0, notes.length - partial.length) + cap(text);
        else {
          const d = new Date(when || Date.now());
          const head = T("recoveredHead", "Ditado recuperado ({f}, {d}):", { f: meta.label || "", d: d.toLocaleString(root.MyPlanI18n?.getLang?.() || "pt-BR", { dateStyle: "short", timeStyle: "short" }) });
          card.notes = (notes.trim() ? notes.replace(/\s+$/, "") + "\n\n" : "") + `${head}\n${cap(text)}`;
        }
        card.updatedAt = new Date().toISOString();
        H.save?.(tr, "");
        RG()?.notice?.(T("recoveredCard", "O ditado que ficou guardado virou texto no cartão “{c}”.", { c: card.name || "" }), { ms: 9000 });
        return;
      }
    }
    showText(text, meta);
  }
  function showText(text, meta) {
    let dlg = doc.getElementById("fdRecovered");
    if (!dlg) { dlg = doc.createElement("dialog"); dlg.id = "fdRecovered"; dlg.className = "fd-full fd-rec"; doc.body.appendChild(dlg); }
    dlg.innerHTML = `<form method="dialog" class="fd-full-in"><div class="fd-full-h"><b>${esc(T("recoveredTitle", "Ditado recuperado"))}${meta.label ? ` · ${esc(meta.label)}` : ""}</b><button type="button" class="fd-b" data-x aria-label="${esc(T("close", "Fechar"))}">${ICO.x}</button></div>
      <textarea class="fd-full-ta" readonly></textarea><div></div>
      <div class="fd-full-f"><button type="button" class="btn ghost" data-x>${esc(T("close", "Fechar"))}</button><button type="button" class="btn primary" data-copy>${esc(T("copy", "Copiar texto"))}</button></div></form>`;
    dlg.querySelector("textarea").value = text;
    dlg.querySelectorAll("[data-x]").forEach(b => { b.onclick = () => dlg.close(); });
    dlg.querySelector("[data-copy]").onclick = async ev => {
      try { await root.navigator.clipboard.writeText(text); ev.currentTarget.textContent = T("copied", "Copiado"); } catch { dlg.querySelector("textarea").select(); }
    };
    try { dlg.showModal(); } catch { dlg.setAttribute("open", ""); }
  }
  async function recoverSession(s, manual) {
    if (offlineNow() || !RG()?.read) return false;
    const blob = await RG().read(s);
    if (!blob || !blob.size) { await RG().remove(s.id); return true; }
    let text = "";
    try { text = await transcribeBlob(blob); }
    catch (err) { if (!netErr(err) && !manual) await RG().patchMeta?.(s.id, { failed: true }); return false; }
    await RG().remove(s.id);
    if (text) await deliver(text, s.meta || {}, s.startedAt);
    return true;
  }
  let pendingBusy = false;
  async function processPending() {
    if (pendingBusy || offlineNow() || !root.FeriasApi?.getUser?.()) return;
    pendingBusy = true;
    try {
      while (memPending.length && !offlineNow()) {
        const p = memPending[0];
        try { const text = await transcribeBlob(p.blob); memPending.shift(); if (text) await deliver(text, p.meta, p.at); }
        catch (err) { if (netErr(err)) break; memPending.shift(); }
      }
      const list = RG()?.pending ? (await RG().pending()).filter(s => s.source === "dictation" && !s.meta?.failed) : [];
      for (const s of list) { if (offlineNow()) break; await recoverSession(s, false); }
    } catch {} finally { pendingBusy = false; }
  }
  root.addEventListener("online", () => setTimeout(processPending, 2000));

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
    ta._fdOrigin = f;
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
    f.addEventListener("input", () => saveDraft(f));
    // se a pessoa apagar o trecho ditado à mão, a varinha some
    f.addEventListener("input", () => { if (active?.field !== f && st(f).segStart > String(f.value).length) st(f).segStart = -1; paint(f); });
    paint(f);
  }
  /* ---------- rascunho automático (v175) ----------
     Tudo o que é digitado ou ditado nos campos do cartão fica salvo neste aparelho. Se o cartão
     for fechado sem salvar, o app recarregar ou a internet cair, ao abrir o cartão de novo o
     campo oferece "Recuperar" o texto que não chegou a ser salvo. */
  const DRAFT = "ziza-fd-draft:";
  const DRAFT_DAYS = 7;
  const DRAFT_FIELDS = new Set(["pc-name", "pc-notes", "pc-travelNotes", "f-name", "f-notes", "actlog"]);
  function draftKey(f) {
    const o = f._fdOrigin || f;
    const k = keyOf(o);
    if (!DRAFT_FIELDS.has(k)) return "";
    const dlg = o.closest("dialog");
    if (!dlg) return "";
    const c = cardCtx();
    if (!c.cardId && k === "actlog") return "";
    return DRAFT + (c.cardId ? String(c.cardId) : "new-" + dlg.id) + ":" + k;
  }
  const lsGet = k => { try { return JSON.parse(root.localStorage.getItem(k) || "null"); } catch { return null; } };
  const lsDel = k => { try { root.localStorage.removeItem(k); } catch {} };
  function saveDraft(f) {
    const o = f._fdOrigin || f;
    if (o._fdRestore) return; // há um texto antigo esperando decisão: não sobrescreve
    clearTimeout(f._fdDraftT);
    f._fdDraftT = setTimeout(() => {
      const k = draftKey(f);
      if (!k) return;
      try {
        if (!String(f.value).trim()) root.localStorage.removeItem(k);
        else root.localStorage.setItem(k, JSON.stringify({ v: String(f.value), at: Date.now() }));
      } catch {}
    }, 350);
  }
  function savedInProject(v) {
    try {
      const H = root.MyPlanAgendaHost;
      const tr = H?.getProject?.(H?.activeId?.());
      const acts = tr?.data?.activities;
      return Array.isArray(acts) && JSON.stringify(acts).includes(JSON.stringify(v).slice(1, -1));
    } catch { return false; }
  }
  function checkDrafts(dlg) {
    // limpeza de rascunhos velhos
    try {
      for (let i = root.localStorage.length - 1; i >= 0; i--) {
        const k = root.localStorage.key(i);
        if (k && k.startsWith(DRAFT)) { const d = lsGet(k); if (!d || Date.now() - (d.at || 0) > DRAFT_DAYS * 864e5) lsDel(k); }
      }
    } catch {}
    dlg.querySelectorAll(FIELDS).forEach(f => {
      if (f.classList.contains("fd-full-ta")) return;
      const k = draftKey(f);
      if (!k) return;
      const d = lsGet(k);
      if (!d || typeof d.v !== "string") return;
      const v = String(f.value || "");
      const done = !d.v.trim() || d.v === v || (v && v.includes(d.v))
        || (keyOf(f) === "actlog" && [...dlg.querySelectorAll(".actlog-text")].some(e => e.textContent.trim() === d.v.trim()))
        || (k.includes(":new-") || keyOf(f) === "actlog" ? savedInProject(d.v) : false);
      if (done) return lsDel(k);
      showRestore(f, k, d);
    });
  }
  function showRestore(f, k, d) {
    clearRestore(f);
    const box = doc.createElement("div");
    box.className = "fd-restore";
    const when = new Date(d.at).toLocaleString(root.MyPlanI18n?.getLang?.() || "pt-BR", { dateStyle: "short", timeStyle: "short" });
    const prev = d.v.replace(/\s+/g, " ").trim();
    box.innerHTML = `<span>${esc(T("draftFound", "Há texto deste campo que não foi salvo ({d}):", { d: when }))} <i>${esc(prev.length > 90 ? prev.slice(0, 90) + "…" : prev)}</i></span>
      <span class="fd-restore-b"><button type="button" class="btn small primary" data-r="1">${esc(T("draftRestore", "Recuperar"))}</button><button type="button" class="btn small ghost" data-r="0">${esc(T("draftDiscard", "Descartar"))}</button></span>`;
    f._fdRestore = box;
    (f._fdBar || f).insertAdjacentElement("afterend", box);
    box.addEventListener("click", ev => {
      const b = ev.target.closest("[data-r]");
      if (!b) return;
      ev.preventDefault();
      const typed = String(f.value || "");
      clearRestore(f);
      if (b.dataset.r === "1") {
        // o texto recuperado volta; se a pessoa já tinha digitado algo novo, ele fica embaixo
        f.value = typed.trim() && !d.v.includes(typed) ? d.v.replace(/\s+$/, "") + (isMulti(f) ? "\n" : " ") + typed : d.v;
        fire(f);
      } else { lsDel(k); saveDraft(f); }
    });
  }
  function clearRestore(f) { if (f._fdRestore) { f._fdRestore.remove(); f._fdRestore = null; } }
  function watchDialogs() {
    ["proCardModal", "modal"].forEach(id => {
      const dlg = doc.getElementById(id);
      if (!dlg || dlg._fdWatch) return;
      dlg._fdWatch = true;
      new MutationObserver(() => {
        if (dlg.open) { clearTimeout(dlg._fdT); dlg._fdT = setTimeout(() => { if (dlg.open) checkDrafts(dlg); }, 500); }
        else dlg.querySelectorAll(FIELDS).forEach(clearRestore);
      }).observe(dlg, { attributes: true, attributeFilter: ["open"] });
    });
  }

  function scan() {
    doc.querySelectorAll(FIELDS).forEach(decorate);
  }
  let queued = false;
  const queue = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; scan(); }); };
  function init() {
    scan();
    new MutationObserver(queue).observe(doc.body, { childList: true, subtree: true });
    watchDialogs();
    // ao abrir o app: ditados que ficaram guardados viram texto (quando houver internet e login)
    let tries = 0;
    const boot = () => { if (root.FeriasApi?.getUser?.()) { processPending(); setTimeout(processPending, 30000); } else if (++tries < 40) setTimeout(boot, 3000); };
    setTimeout(boot, 5000);
    // fechar o cartão para o ditado
    doc.addEventListener("close", ev => { if (active && ev.target?.contains?.(active.field)) stop(); }, true);
    root.addEventListener("myplan:langchange", () => {
      doc.querySelectorAll(".fd-field").forEach(f => { f._fdBar?.remove(); f._fdBar = null; });
      scan();
    });
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init); else init();

  root.MyPlanFieldDictation = { decorate, start, stop, improve, openFull, recoverSession, processPending, checkDrafts, _state: () => ({ active }) };
})(window);
