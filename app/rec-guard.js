/* ==========================================================================
   Ziza — Gravação à prova de perda (v162).
   Todo gravador de áudio do app passa por aqui (window.MyPlanRecGuard):
   - cada pedaço do áudio é salvo no aparelho (IndexedDB) a cada ~2 s, então se
     o celular fechar o app com a tela bloqueada, o que foi gravado não se perde;
   - ao abrir o Ziza de novo, a gravação interrompida é oferecida para gerar a
     ata, baixar o áudio ou descartar;
   - a tela é mantida acesa durante a gravação e o pedido é refeito ao
     desbloquear; se o sistema cortar o microfone, um aviso explica o que fazer;
   - qualidade própria para voz (24 kbps): 2 horas (~29 MB em base64) cabem no limite de envio de 32 MB.
   ========================================================================== */
(function (root) {
  "use strict";
  if (!root.document || root.MyPlanRecGuard) return;
  const doc = root.document;

  const DB_NAME = "ziza-rec-guard";
  const KEEP_DAYS = 14;
  const FLUSH_MS = 2000;
  const VOICE_BPS = 24000;
  const PAGE_ID = Math.random().toString(36).slice(2, 10);

  const T = (key, fb, vars) => (root.MyPlanI18n ? root.MyPlanI18n.t(key, vars || null, fb) : String(fb).replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] != null ? vars[k] : `{${k}}`)));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const mmss = ms => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const x = s % 60; return (h ? `${h}:` : "") + `${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}`; };
  const ico = (p, s = 16) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const IP = {
    mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/>',
    doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/>',
    down: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'
  };

  /* ---------- IndexedDB (sem dependências) ---------- */
  let dbPromise = null;
  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(resolve => {
      try {
        if (!root.indexedDB) return resolve(null);
        const req = root.indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains("sessions")) db.createObjectStore("sessions", { keyPath: "id" });
          if (!db.objectStoreNames.contains("chunks")) db.createObjectStore("chunks", { keyPath: "k" });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch { resolve(null); }
    });
    return dbPromise;
  }
  function tx(db, stores, mode, fn) {
    return new Promise(resolve => {
      try {
        const t = db.transaction(stores, mode);
        const out = fn(t);
        t.oncomplete = () => resolve(out && "value" in out ? out.value : true);
        t.onerror = t.onabort = () => resolve(null);
      } catch { resolve(null); }
    });
  }
  const chunkKey = (sid, seq) => `${sid}:${String(seq).padStart(7, "0")}`;
  const chunkRange = sid => root.IDBKeyRange.bound(`${sid}:`, `${sid}:￿`);

  async function putSession(rec) {
    const db = await openDb();
    if (!db) return null;
    return tx(db, ["sessions"], "readwrite", t => { t.objectStore("sessions").put(rec); });
  }
  async function putChunks(sid, items) {
    const db = await openDb();
    if (!db || !items.length) return null;
    return tx(db, ["chunks"], "readwrite", t => {
      const st = t.objectStore("chunks");
      items.forEach(it => st.put({ k: chunkKey(sid, it.seq), sid, seq: it.seq, buf: it.buf }));
    });
  }
  async function removeSession(sid) {
    const db = await openDb();
    if (!db) return null;
    return tx(db, ["sessions", "chunks"], "readwrite", t => {
      t.objectStore("sessions").delete(sid);
      t.objectStore("chunks").delete(chunkRange(sid));
    });
  }
  async function listSessions() {
    const db = await openDb();
    if (!db) return [];
    const box = { value: [] };
    await tx(db, ["sessions"], "readonly", t => {
      const r = t.objectStore("sessions").getAll();
      r.onsuccess = () => { box.value = r.result || []; };
      return box;
    });
    return box.value;
  }
  async function readBlob(sess) {
    const db = await openDb();
    if (!db) return null;
    const box = { value: [] };
    await tx(db, ["chunks"], "readonly", t => {
      const r = t.objectStore("chunks").getAll(chunkRange(sess.id));
      r.onsuccess = () => { box.value = r.result || []; };
      return box;
    });
    const parts = box.value.sort((a, b) => a.seq - b.seq).map(c => c.buf);
    return new Blob(parts, { type: sess.mime || "audio/webm" });
  }

  /* v175: atualiza os dados de uma gravação já guardada (ex.: marcar que caiu a internet) */
  async function patchMeta(sid, patch) {
    const all = await listSessions();
    const sess = all.find(x => x.id === sid);
    if (!sess) return false;
    sess.meta = { ...(sess.meta || {}), ...(patch || {}) };
    sess.updatedAt = Date.now();
    await putSession(sess);
    return true;
  }
  const isOffline = () => root.navigator && root.navigator.onLine === false;

  /* ---------- aviso discreto (faixa no rodapé) ---------- */
  function ensureStyle() {
    if (doc.getElementById("rgStyle")) return;
    const st = doc.createElement("style");
    st.id = "rgStyle";
    st.textContent = `
.rg-note{position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:var(--z-toast,8000);max-width:min(520px,calc(100vw - 24px));display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border-radius:12px;background:var(--bg2,#12192b);color:var(--text,#f1f5f9);border:1px solid var(--border-strong,rgba(255,255,255,.22));box-shadow:0 10px 30px rgba(0,0,0,.28);font-size:.86rem;line-height:1.4}
.rg-note.is-warn{border-color:#f5b544}
.rg-note svg{flex-shrink:0;margin-top:2px;color:var(--accent,#7c5cff)}
.rg-note.is-warn svg{color:#f5b544}
.rg-note button{background:none;border:0;color:var(--muted,#94a3b8);cursor:pointer;padding:0;margin-left:auto}
.rg-dlg{border:1px solid var(--border-strong,rgba(255,255,255,.22));border-radius:16px;padding:18px;background:var(--bg2,#12192b);color:var(--text,#f1f5f9);width:min(560px,calc(100vw - 24px));max-height:calc(100vh - 40px);overflow:auto;box-sizing:border-box}
.rg-dlg::backdrop{background:rgba(0,0,0,.5)}
.rg-dlg h2{margin:0 0 6px;font-size:1.08rem;display:flex;gap:8px;align-items:center;color:var(--text-strong,inherit)}
.rg-dlg p.rg-sub{margin:0 0 14px;color:var(--muted,#94a3b8);font-size:.88rem}
.rg-item{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding:12px;border:1px solid var(--border,rgba(255,255,255,.1));border-radius:12px;margin-bottom:10px;background:var(--surface,transparent)}
.rg-item b{display:block;overflow-wrap:anywhere}
.rg-item small{color:var(--muted,#94a3b8)}
.rg-acts{display:flex;flex-wrap:wrap;gap:8px}
.rg-acts button{display:inline-flex;gap:6px;align-items:center;border-radius:10px;padding:7px 11px;border:1px solid var(--border-strong,rgba(255,255,255,.22));background:transparent;color:inherit;cursor:pointer;font:inherit;font-size:.86rem}
.rg-acts button.rg-main{background:var(--accent,#7c5cff);border-color:var(--accent,#7c5cff);color:#fff}
.rg-acts button:disabled{opacity:.55;cursor:wait}
.rg-msg{font-size:.84rem;color:var(--muted,#94a3b8)}
.rg-foot{display:flex;justify-content:flex-end;margin-top:6px}
.rg-foot button{border-radius:10px;padding:7px 14px;border:1px solid var(--border-strong,rgba(255,255,255,.22));background:transparent;color:inherit;cursor:pointer;font:inherit}`;
    doc.head.appendChild(st);
  }
  let noteEl = null, noteTimer = 0;
  function notice(msg, opts = {}) {
    ensureStyle();
    if (!noteEl) {
      noteEl = doc.createElement("div");
      noteEl.className = "rg-note";
      noteEl.setAttribute("role", "status");
      noteEl.setAttribute("aria-live", "polite");
      doc.body.appendChild(noteEl);
    }
    noteEl.classList.toggle("is-warn", Boolean(opts.warn));
    noteEl.innerHTML = `${ico(opts.warn ? IP.alert : IP.mic)}<span>${esc(msg)}</span><button type="button" aria-label="${esc(T("common.close", "Fechar"))}">${ico(IP.x, 14)}</button>`;
    noteEl.hidden = false;
    noteEl.querySelector("button").onclick = () => { noteEl.hidden = true; };
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => { if (noteEl) noteEl.hidden = true; }, opts.ms || 9000);
  }

  /* ---------- tela acesa durante a gravação ---------- */
  const active = new Map(); // id -> handle
  let wake = null;
  async function syncWake() {
    const need = [...active.values()].some(h => h.rec && h.rec.state !== "inactive");
    try {
      if (need && !wake && root.navigator?.wakeLock && doc.visibilityState === "visible") {
        wake = await root.navigator.wakeLock.request("screen");
        wake.addEventListener?.("release", () => { wake = null; });
      } else if (!need && wake) { const w = wake; wake = null; await w.release(); }
    } catch { wake = null; }
  }

  /* ---------- gravação acompanhada ---------- */
  function attach(rec, stream, opts = {}) {
    if (!rec || typeof rec.addEventListener !== "function") return null;
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const now = Date.now();
    const h = {
      id, rec, stream,
      autoDone: Boolean(opts.autoDone),
      sess: {
        id, page: PAGE_ID, source: String(opts.source || "audio"), label: String(opts.label || ""),
        mime: String(rec.mimeType || opts.mime || "audio/webm").split(";")[0] || "audio/webm",
        startedAt: now, updatedAt: now, durMs: 0, bytes: 0, chunks: 0, state: "rec", meta: { ...(opts.meta || {}) }
      },
      seq: 0, queue: [], flushing: null, timer: 0, acc: 0, segStart: now, paused: false,
      interrupted: false, warned: false, closed: false, dirty: true
    };
    const durNow = () => h.acc + (h.paused ? 0 : Date.now() - h.segStart);
    const schedule = () => { if (!h.timer) h.timer = setTimeout(() => { h.timer = 0; flush(); }, FLUSH_MS); };
    function flush() {
      if (h.closed && !h.queue.length && !h.dirty) return h.flushing || Promise.resolve();
      const run = async () => {
        const items = h.queue.splice(0);
        const bufs = [];
        for (const it of items) {
          try { bufs.push({ seq: it.seq, buf: await it.blob.arrayBuffer() }); } catch {}
        }
        if (bufs.length) await putChunks(id, bufs);
        h.sess.updatedAt = Date.now();
        h.sess.durMs = durNow();
        h.dirty = false;
        if (!h.closed || h.sess.state !== "done") await putSession({ ...h.sess });
      };
      h.flushing = (h.flushing || Promise.resolve()).then(run, run);
      return h.flushing;
    }
    h.flush = flush;
    rec.addEventListener("dataavailable", ev => {
      if (!ev.data || !ev.data.size || h.sess.state === "done") return;
      h.queue.push({ seq: h.seq++, blob: ev.data });
      h.sess.bytes += ev.data.size;
      h.sess.chunks += 1;
      schedule();
    });
    rec.addEventListener("pause", () => { if (!h.paused) { h.acc += Date.now() - h.segStart; h.paused = true; h.dirty = true; } });
    rec.addEventListener("resume", () => { if (h.paused) { h.segStart = Date.now(); h.paused = false; } });
    rec.addEventListener("error", () => markInterrupted(h));
    try {
      (stream?.getAudioTracks?.() || []).forEach(tr => tr.addEventListener("ended", () => { if (rec.state !== "inactive") markInterrupted(h); }));
    } catch {}
    rec.addEventListener("stop", async () => {
      if (!h.paused) { h.acc += Date.now() - h.segStart; h.paused = true; }
      if (h.autoDone) return h.done();
      if (h.sess.state === "done") return;
      h.sess.state = "stopped";
      h.dirty = true;
      await flush();
      syncWake();
    });
    h.setMeta = patch => { if (h.sess.state === "done") return; Object.assign(h.sess.meta, patch || {}); h.dirty = true; schedule(); };
    h.durMs = durNow;
    h.done = async () => {
      if (h.sess.state === "done") return;
      h.sess.state = "done";
      h.closed = true;
      clearTimeout(h.timer);
      active.delete(id);
      syncWake();
      try { await h.flushing; } catch {}
      await removeSession(id);
    };
    /* "keep": o app terminou de usar a gravação em memória, mas o áudio não foi
       aproveitado (ex.: a IA falhou) — fica salvo para tentar de novo depois. */
    h.keep = async () => {
      if (h.sess.state === "done") return;
      h.sess.state = "stopped";
      h.dirty = true;
      active.delete(id);
      syncWake();
      await flush();
    };
    active.set(id, h);
    flush();
    syncWake();
    try { root.navigator?.storage?.persist?.(); } catch {}
    if (opts.hint) notice(T("rg.hint", "Gravando. O áudio é salvo no aparelho enquanto você grava: se o celular fechar o Ziza, a gravação é recuperada ao abrir o app de novo."));
    return h;
  }

  function markInterrupted(h) {
    if (h.interrupted || h.sess.state === "done") return;
    h.interrupted = true;
    h.sess.meta.interrupted = true;
    h.dirty = true;
    h.flush();
    if (doc.visibilityState === "visible") warnInterrupted(h);
  }
  function warnInterrupted(h) {
    if (h.warned || h.autoDone) return;
    h.warned = true;
    notice(T("rg.cut", "O celular interrompeu a gravação aos {t}. O que foi gravado está salvo: conclua para gerar a ata e, se a reunião continuar, comece uma nova gravação.", { t: mmss(h.durMs()) }), { warn: true, ms: 20000 });
  }

  function onHidden() { active.forEach(h => { clearTimeout(h.timer); h.timer = 0; h.flush(); }); }
  doc.addEventListener("visibilitychange", () => {
    if (doc.visibilityState === "hidden") return onHidden();
    syncWake();
    active.forEach(h => {
      const tracks = h.stream?.getAudioTracks?.() || [];
      if (h.rec.state !== "inactive" && tracks.length && tracks.every(tr => tr.readyState === "ended")) markInterrupted(h);
      if (h.interrupted) warnInterrupted(h);
    });
  });
  root.addEventListener("pagehide", onHidden);
  // pulso: mantém updatedAt recente enquanto grava (mesmo pausado), para outra aba não oferecer recuperação
  setInterval(() => { active.forEach(h => { if (h.sess.state === "rec") { h.dirty = true; h.flush(); } }); }, 5000);
  root.addEventListener("freeze", onHidden);

  /* ---------- recuperação ao abrir o app ---------- */
  const SOURCE_LABEL = {
    agenda: ["rg.src.agenda", "Gravação de reunião (Agenda)"],
    minutes: ["rg.src.minutes", "Gravação da ata"],
    "card-ai": ["rg.src.card", "Áudio do cartão"],
    "plan-ai": ["rg.src.plan", "Áudio do planejamento com IA"],
    "pro-ai": ["rg.src.card", "Áudio do cartão"],
    "pm-ai": ["rg.src.dictation", "Ditado"],
    report: ["rg.src.report", "Diretrizes do relatório"],
    bizagi: ["rg.src.dictation", "Ditado"],
    mindmap: ["rg.src.dictation", "Ditado"]
  };
  const fmtWhen = ts => {
    try { return new Date(ts).toLocaleString(root.MyPlanI18n?.getLang?.() || "pt-BR", { dateStyle: "short", timeStyle: "short" }); } catch { return new Date(ts).toISOString(); }
  };
  const extOf = mime => (/ogg/.test(mime) ? "ogg" : /mp4|m4a|aac/.test(mime) ? "m4a" : "webm");
  const fileName = s => {
    const d = new Date(s.startedAt);
    const p = n => String(n).padStart(2, "0");
    return `Ziza-${T("ag.r.fileName", "Gravacao")}-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}h${p(d.getMinutes())}.${extOf(s.mime)}`;
  };

  let maybeLive = 0;
  async function pending() {
    const all = await listSessions();
    maybeLive = 0;
    const limit = Date.now() - KEEP_DAYS * 86400000;
    const out = [];
    for (const s of all) {
      if (active.has(s.id)) continue;
      // gravação viva em outra aba do mesmo aparelho (o pulso é renovado a cada 5 s)
      if (s.state === "rec" && s.page !== PAGE_ID && Date.now() - (s.updatedAt || 0) < 20000) { maybeLive++; continue; }
      if (s.state === "done" || (s.updatedAt || 0) < limit || !s.chunks) { await removeSession(s.id); continue; }
      out.push(s);
    }
    return out.sort((a, b) => b.startedAt - a.startedAt);
  }

  async function loadAgenda() {
    const U = root.MyPlanUtils;
    if (!root.MyPlanAgendaCore) await U?.loadLazyModule?.("agendaCore");
    if (!root.MyPlanAgenda) await U?.loadLazyModule?.("agenda");
    return root.MyPlanAgenda?.recover ? root.MyPlanAgenda : null;
  }
  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = doc.createElement("a");
    a.href = url;
    a.download = name;
    doc.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  let dlg = null, showing = false;
  async function offer() {
    if (showing) return;
    const list = (await pending()).filter(s => s.source === "dictation" ? Boolean(s.meta?.failed) : !(s.meta?.offline && !s.meta?.failed));
    // se o app acabou de ser reaberto, a gravação interrompida ainda parece "viva": confere de novo em 25 s
    if (!list.length) { if (maybeLive) setTimeout(offer, 25000); return; }
    showing = true;
    ensureStyle();
    if (!dlg) {
      dlg = doc.createElement("dialog");
      dlg.className = "rg-dlg";
      dlg.addEventListener("close", () => { showing = false; });
      doc.body.appendChild(dlg);
    }
    const renderList = items => {
      if (!items.length) { dlg.close(); return; }
      dlg.innerHTML = `<h2>${ico(IP.mic, 18)}${esc(T("rg.title", "Gravação não finalizada"))}</h2>
<p class="rg-sub">${esc(items.some(s => s.meta?.offline || s.source === "dictation") ? T("rg.subNet", "Estas gravações ficaram salvas neste aparelho e ainda não viraram texto.") : T("rg.sub", "O Ziza fechou durante a gravação, mas o áudio ficou salvo neste aparelho."))}</p>
${items.map(s => {
        const [k, fb] = SOURCE_LABEL[s.source] || ["rg.src.audio", "Gravação de áudio"];
        const label = s.label || s.meta?.title || T(k, fb);
        const mb = (s.bytes / 1048576).toFixed(1);
        return `<div class="rg-item" data-id="${esc(s.id)}"><div><b>${esc(label)}</b><small>${esc(T("rg.info", "{d} · {dur} gravados · {mb} MB", { d: fmtWhen(s.startedAt), dur: mmss(s.durMs), mb }))}</small></div>
<div class="rg-acts"><button type="button" class="rg-main" data-a="minute">${ico(IP.doc, 15)}<span>${esc(s.source === "dictation" ? T("rg.transcribe", "Transcrever o ditado") : T("rg.minute", "Gerar a ata"))}</span></button>
<button type="button" data-a="down">${ico(IP.down, 15)}<span>${esc(T("rg.download", "Baixar o áudio"))}</span></button>
<button type="button" data-a="discard">${ico(IP.trash, 15)}<span>${esc(T("rg.discard", "Descartar"))}</span></button></div><div class="rg-msg" data-msg></div></div>`;
      }).join("")}
<div class="rg-foot"><button type="button" data-a="later">${esc(T("rg.later", "Decidir depois"))}</button></div>`;
      dlg.querySelector('[data-a="later"]').onclick = () => dlg.close();
      dlg.querySelectorAll(".rg-item").forEach(el => {
        const s = items.find(x => x.id === el.dataset.id);
        const msg = el.querySelector("[data-msg]");
        const btns = [...el.querySelectorAll("button")];
        const busy = on => btns.forEach(b => { b.disabled = on; });
        const drop = async () => { await removeSession(s.id); renderList(items.filter(x => x.id !== s.id)); };
        el.querySelector('[data-a="down"]').onclick = async () => {
          const blob = await readBlob(s);
          if (blob && blob.size) download(blob, fileName(s));
        };
        el.querySelector('[data-a="discard"]').onclick = async () => {
          if (!root.confirm(T("rg.confirmDiscard", "Descartar esta gravação? O áudio será apagado deste aparelho."))) return;
          await drop();
        };
        el.querySelector('[data-a="minute"]').onclick = async () => {
          if (s.source === "dictation") {
            busy(true);
            msg.textContent = T("rg.transcribing", "Transcrevendo…");
            const ok = await root.MyPlanFieldDictation?.recoverSession?.(s, true);
            if (ok) return renderList(items.filter(x => x.id !== s.id));
            busy(false);
            msg.textContent = T("rg.stillFail", "Ainda não deu certo. O áudio continua salvo; tente de novo mais tarde.");
            return;
          }
          busy(true);
          msg.textContent = T("rg.working", "Gerando a ata com a IA… pode levar alguns minutos.");
          try {
            const blob = await readBlob(s);
            if (!blob || !blob.size) throw new Error(T("ag.r.empty", "Nenhum áudio foi captado."));
            const ag = await loadAgenda();
            if (!ag) throw new Error(T("rg.noAgenda", "Abra um projeto e tente de novo."));
            dlg.close();
            const ok = await ag.recover({ id: s.id, blob, mime: s.mime, durMs: s.durMs, startedAt: s.startedAt, meta: s.meta || {}, source: s.source });
            if (ok) await removeSession(s.id);
            else setTimeout(offer, 1500);
          } catch (err) {
            busy(false);
            msg.textContent = String(err?.message || err || "");
          }
        };
      });
    };
    renderList(list);
    try { dlg.showModal(); } catch { dlg.setAttribute("open", ""); }
  }

  /* v175: gravação de reunião que ficou guardada porque a internet caiu vira ata sozinha
     assim que a conexão volta (ao reconectar ou ao abrir o app). */
  let retrying = false;
  async function autoRetry() {
    if (retrying || isOffline() || !root.FeriasApi?.getUser?.()) return;
    retrying = true;
    let failed = false;
    try {
      const list = (await pending()).filter(s => s.source !== "dictation" && s.meta?.offline && !s.meta?.failed);
      for (const s of list) {
        if (isOffline()) break;
        const ag = await loadAgenda();
        if (!ag || ag.isRecording?.()) break;
        notice(T("rg.autoNet", "A internet voltou: gerando a ata da gravação que ficou guardada…"), { ms: 8000 });
        const blob = await readBlob(s);
        if (!blob || !blob.size) { await removeSession(s.id); continue; }
        let ok = false;
        try { ok = await ag.recover({ id: s.id, blob, mime: s.mime, durMs: s.durMs, startedAt: s.startedAt, meta: s.meta || {}, source: s.source }); } catch {}
        if (ok) await removeSession(s.id);
        else if (!isOffline()) { failed = true; await patchMeta(s.id, { failed: true }); }
      }
    } finally { retrying = false; }
    if (failed) setTimeout(offer, 1500);
  }
  root.addEventListener("online", () => setTimeout(autoRetry, 2500));

  /* Verifica ao abrir: espera o login e o app ficarem prontos. */
  function boot() {
    let tries = 0;
    const tick = () => {
      tries++;
      const user = root.FeriasApi?.getUser?.();
      if (user) { autoRetry(); return setTimeout(offer, 1200); }
      if (tries < 40) setTimeout(tick, 3000);
    };
    setTimeout(tick, 4000);
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();

  root.MyPlanRecGuard = {
    attach,
    offer,
    read: readBlob,
    remove: removeSession,
    patchMeta,
    autoRetry,
    isOffline,
    pending,
    notice,
    /* opções do MediaRecorder próprias para voz: 2 h ≈ 22 MB (≈ 29 MB em base64), dentro do limite de envio */
    recOptions(mime) { return { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: VOICE_BPS }; },
    /* cria o MediaRecorder com qualidade de voz e volta ao padrão se o navegador recusar */
    makeRecorder(stream, mime) {
      try { return new root.MediaRecorder(stream, this.recOptions(mime)); } catch {}
      try { return mime ? new root.MediaRecorder(stream, { mimeType: mime }) : new root.MediaRecorder(stream); } catch {}
      return new root.MediaRecorder(stream);
    },
    VOICE_BPS
  };
})(typeof window !== "undefined" ? window : this);
