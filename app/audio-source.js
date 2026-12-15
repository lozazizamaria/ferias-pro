/* Ziza — fonte de som das gravações de reunião (v170)
   "mic"  → só o microfone (como sempre foi; única opção no celular)
   "sys"  → só o áudio do computador (o que sai do PC: as pessoas falando na chamada)
   "both" → microfone + áudio do computador, misturados num áudio só
   O áudio do computador vem do recurso de compartilhar do navegador (aba ou tela inteira com
   "Compartilhar áudio"). Funciona no Chrome e no Edge do computador; fica escondido onde não existe. */
(function (root) {
  "use strict";
  const KEY = "myplan-rec-source";
  const T = (k, f, v) => {
    const t = root.MyPlanI18n?.t;
    let s = t ? t(k, v || null, f) : f;
    if (!t && v) Object.keys(v).forEach(x => { s = s.split(`{${x}}`).join(String(v[x])); });
    return s;
  };
  const SVG = d => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICO = {
    mic: SVG('<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><path d="M12 17v4"/>'),
    sys: SVG('<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/><path d="M10 8.5v4l3-2z"/>'),
    both: SVG('<rect x="2" y="5" width="13" height="10" rx="2"/><path d="M6 19h5"/><rect x="17" y="6" width="4" height="8" rx="2"/><path d="M15.5 12a3.5 3.5 0 0 0 7 0"/>')
  };

  function canSystem() {
    const nav = root.navigator || {};
    const ua = nav.userAgent || "";
    if (!nav.mediaDevices?.getDisplayMedia) return false;
    if (/android|iphone|ipad|ipod|mobile/i.test(ua) || (nav.platform === "MacIntel" && nav.maxTouchPoints > 1)) return false;
    if (/Firefox\//i.test(ua)) return false;
    if (/Safari\//i.test(ua) && !/Chrome\/|Chromium\/|Edg\//i.test(ua)) return false;
    return true;
  }
  function pref() {
    if (!canSystem()) return "mic";
    let v = "";
    try { v = root.localStorage.getItem(KEY) || ""; } catch {}
    return ["mic", "sys", "both"].includes(v) ? v : "both";
  }
  function setPref(v) {
    if (!["mic", "sys", "both"].includes(v)) return;
    try { root.localStorage.setItem(KEY, v); } catch {}
  }
  function label(m) {
    return m === "sys" ? T("recsrc.sys", "Só o computador") : m === "both" ? T("recsrc.both", "Microfone + computador") : T("recsrc.mic", "Só o microfone");
  }
  function hint(m) {
    if (m === "mic") return T("recsrc.hMic", "Grava a sua voz e o som da sala. Ideal para reunião presencial.");
    const how = T("recsrc.hHow", "Ao começar, escolha a aba da reunião (ou Tela inteira, para Zoom e Teams instalados) e deixe ligado Compartilhar áudio.");
    const what = m === "sys" ? T("recsrc.hSys", "Grava só o que sai do computador, como as pessoas falando na chamada.") : T("recsrc.hBoth", "Grava você pelo microfone e as outras pessoas pelo computador, mesmo de fone de ouvido.");
    return `${what} ${how} ${T("recsrc.hConsent", "Avise os participantes que a reunião está sendo gravada.")}`;
  }

  /* HTML da escolha (vazio onde o navegador não captura o computador). */
  function pickerHtml(cur) {
    if (!canSystem()) return "";
    const m = cur || pref();
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    return `<div class="rs-pick" data-rs-pick>
      <span class="rs-pick-l">${esc(T("recsrc.title", "De onde vem o som?"))}</span>
      <div class="rs-seg" role="radiogroup" aria-label="${esc(T("recsrc.title", "De onde vem o som?"))}">
        ${["mic", "both", "sys"].map(k => `<button type="button" role="radio" class="rs-opt${k === m ? " is-on" : ""}" aria-checked="${k === m}" data-rs="${k}">${ICO[k]}<span>${esc(label(k))}</span></button>`).join("")}
      </div>
      <small class="rs-hint" data-rs-hint>${esc(hint(m))}</small>
    </div>`;
  }
  /* Liga os botões da escolha; onChange recebe o modo escolhido. */
  function bindPicker(box, onChange) {
    const el = box?.querySelector?.("[data-rs-pick]");
    if (!el) return;
    el.onclick = ev => {
      const b = ev.target.closest("[data-rs]");
      if (!b) return;
      const m = b.dataset.rs;
      setPref(m);
      el.querySelectorAll("[data-rs]").forEach(x => { const on = x.dataset.rs === m; x.classList.toggle("is-on", on); x.setAttribute("aria-checked", String(on)); });
      const h = el.querySelector("[data-rs-hint]");
      if (h) h.textContent = hint(m);
      onChange?.(m);
    };
  }

  function stopAll(streams) { streams.forEach(s => { try { s?.getTracks().forEach(t => t.stop()); } catch {} }); }

  /* Pede o áudio do computador. Precisa vir logo depois de um toque do usuário. */
  async function getSystem() {
    const md = root.navigator.mediaDevices;
    let s;
    try {
      s = await md.getDisplayMedia({
        video: { width: { max: 640 }, height: { max: 360 }, frameRate: { max: 1 } },
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false },
        systemAudio: "include", selfBrowserSurface: "exclude", surfaceSwitching: "include", preferCurrentTab: false
      });
    } catch (err) {
      const e = new Error(String(err?.name) === "NotAllowedError" ? "cancel" : "fail");
      e.code = e.message;
      throw e;
    }
    if (!s.getAudioTracks().length) {
      stopAll([s]);
      const e = new Error("noAudio");
      e.code = "noAudio";
      throw e;
    }
    // o vídeo não é gravado: fica só para manter o compartilhamento aberto
    s.getVideoTracks().forEach(t => { t.enabled = false; });
    return s;
  }

  /* Abre a fonte escolhida. Devolve { stream, mode, cleanup, warn }.
     Em "both", se o computador não for compartilhado, grava só o microfone e avisa (warn). */
  async function open(mode, opts = {}) {
    const m = canSystem() ? (mode || pref()) : "mic";
    const md = root.navigator.mediaDevices;
    const micC = { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } };
    if (m === "mic") {
      const mic = await md.getUserMedia(micC);
      return { stream: mic, mode: "mic", cleanup: () => stopAll([mic]), warn: "" };
    }
    // o seletor de compartilhar vem primeiro: ele exige o toque recente do usuário
    let sys = null, warn = "";
    try { sys = await getSystem(); }
    catch (err) {
      const msg = err.code === "noAudio"
        ? T("recsrc.noAudio", "O compartilhamento veio sem áudio. Para gravar a reunião, compartilhe de novo deixando ligado Compartilhar áudio.")
        : err.code === "cancel" ? T("recsrc.cancel", "O compartilhamento foi cancelado.") : T("recsrc.fail", "Não foi possível capturar o áudio do computador.");
      if (m === "sys") { const e = new Error(msg); e.code = err.code; throw e; }
      warn = `${msg} ${T("recsrc.micOnly", "Gravando só o microfone.")}`;
    }
    let mic = null;
    if (m === "both") {
      try { mic = await md.getUserMedia(micC); }
      catch (err) {
        if (!sys) throw err;
        warn = T("recsrc.noMic", "O microfone não foi liberado. Gravando só o áudio do computador.");
      }
    }
    if (!sys) return { stream: mic, mode: "mic", cleanup: () => stopAll([mic]), warn };
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!mic || !AC) {
      const only = new MediaStream(sys.getAudioTracks());
      watchEnd(sys, opts.onSystemEnded, false);
      return { stream: only, mode: "sys", cleanup: () => stopAll([sys, only]), warn };
    }
    // mistura: microfone + computador num áudio só
    const ctx = new AC();
    try { await ctx.resume(); } catch {}
    const dest = ctx.createMediaStreamDestination();
    const gMic = ctx.createGain(); gMic.gain.value = 1;
    const gSys = ctx.createGain(); gSys.gain.value = 0.9;
    ctx.createMediaStreamSource(mic).connect(gMic).connect(dest);
    ctx.createMediaStreamSource(new MediaStream(sys.getAudioTracks())).connect(gSys).connect(dest);
    watchEnd(sys, opts.onSystemEnded, true);
    return {
      stream: dest.stream, mode: "both", warn,
      cleanup: () => { stopAll([mic, sys, dest.stream]); try { ctx.close(); } catch {} }
    };
  }
  /* "Parar compartilhamento" na barra do navegador: a gravação segue com o que restou. */
  function watchEnd(sys, cb, withMic) {
    let fired = false;
    sys.getAudioTracks().forEach(t => t.addEventListener("ended", () => {
      if (fired) return;
      fired = true;
      cb?.(withMic ? T("recsrc.ended", "O compartilhamento do computador foi encerrado. A gravação continua só com o microfone.")
        : T("recsrc.endedSys", "O compartilhamento do computador foi encerrado. Conclua para gerar a ata com o que já foi gravado."));
    }));
  }

  /* Menu pequeno junto ao botão de gravar: o toque na opção já começa a gravação.
     Onde só existe microfone, devolve "mic" na hora, sem menu. */
  function choose(anchor) {
    if (!canSystem()) return Promise.resolve("mic");
    const doc = root.document;
    doc.querySelector(".rs-pop")?.remove();
    return new Promise(resolve => {
      const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
      const cur = pref();
      const pop = doc.createElement("div");
      pop.className = "rs-pop";
      pop.setAttribute("role", "menu");
      pop.innerHTML = `<b class="rs-pop-h">${esc(T("recsrc.title", "De onde vem o som?"))}</b>
        ${["both", "mic", "sys"].map(k => `<button type="button" role="menuitem" class="rs-pop-o${k === cur ? " is-on" : ""}" data-rs="${k}">${ICO[k]}<span><b>${esc(label(k))}</b><small>${esc(k === "mic" ? T("recsrc.sMic", "Sua voz e o som da sala") : k === "both" ? T("recsrc.sBoth", "Você e as pessoas da chamada") : T("recsrc.sSys", "Só o que sai do computador"))}</small></span></button>`).join("")}
        <small class="rs-pop-f">${esc(T("recsrc.hConsent", "Avise os participantes que a reunião está sendo gravada."))}</small>`;
      doc.body.appendChild(pop);
      const r = anchor?.getBoundingClientRect?.() || { left: 16, bottom: 80, right: 16, top: 80 };
      const w = Math.min(300, root.innerWidth - 16);
      pop.style.width = `${w}px`;
      pop.style.left = `${Math.max(8, Math.min(r.left, root.innerWidth - w - 8))}px`;
      const below = r.bottom + 6;
      const h = pop.offsetHeight;
      pop.style.top = `${below + h > root.innerHeight - 8 ? Math.max(8, r.top - h - 6) : below}px`;
      const done = v => {
        doc.removeEventListener("pointerdown", outside, true);
        doc.removeEventListener("keydown", onKey, true);
        pop.remove();
        resolve(v);
      };
      const outside = ev => { if (!pop.contains(ev.target)) done(null); };
      const onKey = ev => { if (ev.key === "Escape") { ev.stopPropagation(); done(null); } };
      pop.onclick = ev => {
        const b = ev.target.closest("[data-rs]");
        if (!b) return;
        setPref(b.dataset.rs);
        done(b.dataset.rs);
      };
      setTimeout(() => {
        doc.addEventListener("pointerdown", outside, true);
        doc.addEventListener("keydown", onKey, true);
        pop.querySelector(".is-on")?.focus();
      }, 0);
    });
  }

  root.MyPlanAudioSource = { canSystem, pref, setPref, label, hint, pickerHtml, bindPicker, open, choose };
})(typeof window !== "undefined" ? window : globalThis);
