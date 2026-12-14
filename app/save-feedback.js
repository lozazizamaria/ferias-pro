/* ==========================================================================
   Ziza — Retorno visual de salvamento (v137)
   - Barra de progresso no topo enquanto qualquer gravação (POST/PUT/PATCH/
     DELETE em /api/) estiver em andamento, sempre por cima de modais (popover).
   - Botões de salvar/confirmar ficam "trabalhando" (spinner, aria-busy) até a
     resposta, e terminam com sinal de sucesso ou de erro.
   - Erros de gravação disparados por um botão aparecem num aviso no topo da
     camada superior, com a mensagem do servidor ou uma explicação clara
     (servidor reiniciando, sessão expirada, sem internet...).
   - O aviso (#toast) passa a ficar sempre acima das janelas abertas.
   ========================================================================== */
(function (root) {
  "use strict";
  const doc = root.document;
  if (!doc || root.MyPlanSaveFeedback) return;

  const T = (k, fb) => {
    const v = root.MyPlanI18n?.t ? root.MyPlanI18n.t(k, null, fb) : fb;
    return v && v !== k ? v : fb;
  };
  const supportsPopover = typeof HTMLElement !== "undefined" && "showPopover" in HTMLElement.prototype;
  const SAVE_RE = /salvar|gravar|guardar|save|enregistr|speicher|salva|保存|confirm|aplicar|apply|atualizar|update|enviar|send|criar|create|cadastrar|ativar|conectar|sincronizar/i;
  const MUTATION = /^(POST|PUT|PATCH|DELETE)$/i;
  const SILENT_URL = /\/api\/(ai|presence|telemetry|events|sse|stream|analytics)\b|\/api\/trips\/[^/]+\/autosave/i;

  function friendlyError(status, serverMsg) {
    const msg = String(serverMsg || "").trim();
    if (msg && !/^[A-Z0-9_]+$/.test(msg)) return msg;
    if (status === 0) return T("saveFb.network", "Sem conexão com o servidor. Confira sua internet e tente de novo.");
    if (status === 401) return T("saveFb.session", "Sua sessão expirou. Entre de novo para salvar.");
    if (status === 413) return T("saveFb.tooLarge", "O conteúdo é grande demais para ser enviado.");
    if (status === 429) return T("saveFb.rate", "Muitas tentativas seguidas. Aguarde um pouco e tente de novo.");
    if (status === 502 || status === 503 || status === 504) return T("saveFb.server", "O servidor está reiniciando ou indisponível. Aguarde alguns segundos e tente de novo.");
    return T("saveFb.generic", "Não foi possível salvar. Tente novamente.");
  }

  /* ---------- Camada superior: barra de progresso e aviso ---------- */
  let bar = null;
  function ensureBar() {
    if (bar) return bar;
    bar = doc.createElement("div");
    bar.id = "mpSaveBar";
    bar.className = "mp-save-bar";
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-label", T("saveFb.saving", "Salvando..."));
    bar.innerHTML = '<span class="mp-save-bar-fill"></span>';
    if (supportsPopover) bar.setAttribute("popover", "manual");
    doc.body.appendChild(bar);
    return bar;
  }
  function raise(el) {
    if (!supportsPopover || !el.isConnected) return;
    try { if (el.matches(":popover-open")) el.hidePopover(); el.showPopover(); } catch {}
  }
  let pending = 0;
  let barTimer = null;
  function barStart() {
    pending += 1;
    if (pending === 1) {
      clearTimeout(barTimer);
      barTimer = setTimeout(() => {
        if (pending <= 0) return;
        const b = ensureBar();
        raise(b);
        b.classList.add("on");
      }, 120);
    }
  }
  function barEnd() {
    pending = Math.max(0, pending - 1);
    if (pending === 0) {
      clearTimeout(barTimer);
      if (bar) {
        bar.classList.remove("on");
        setTimeout(() => { if (pending === 0 && supportsPopover) { try { bar.hidePopover(); } catch {} } }, 250);
      }
    }
  }

  /* #toast sempre acima de modais abertos */
  function wireToast() {
    const t = doc.getElementById("toast");
    if (!t || t.dataset.mpTop) return;
    t.dataset.mpTop = "1";
    if (supportsPopover) t.setAttribute("popover", "manual");
    const sync = () => { if (t.classList.contains("show")) raise(t); };
    new MutationObserver(sync).observe(t, { attributes: true, attributeFilter: ["class"], childList: true, characterData: true, subtree: true });
  }
  let lastToastAt = 0;
  let lastQuietAt = 0;
  const OFFLINE_MARK = "\u0000offline";
  function showToast(text, kind = "") {
    wireToast();
    const t = doc.getElementById("toast");
    lastToastAt = Date.now();
    if (typeof root.toast === "function") root.toast(text);
    else if (t) { t.textContent = text; t.classList.add("show"); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("show"), 2600); }
    if (t) {
      t.classList.toggle("toast-error", kind === "error");
      t.classList.toggle("toast-ok", kind === "ok");
      t.classList.toggle("toast-quiet", kind === "quiet");
      if (kind === "error") { clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("show"), 6500); }
      raise(t);
    }
  }

  /* ---------- Botões de salvar ---------- */
  let armed = null; // { btn, at, reqs: Set, failed: [] }
  function isSaveButton(btn) {
    if (!btn || btn.disabled || btn.dataset.noSaveFb !== undefined) return false;
    if (btn.closest("[data-no-save-fb]")) return false;
    const label = `${btn.textContent || ""} ${btn.getAttribute("aria-label") || ""} ${btn.title || ""} ${btn.id || ""}`;
    if (btn.type === "submit" && btn.form) return true;
    return SAVE_RE.test(label);
  }
  doc.addEventListener("click", e => {
    const btn = e.target.closest?.("button, input[type=submit]");
    if (!btn || !isSaveButton(btn)) return;
    armed = { btn, at: Date.now(), reqs: new Set(), failed: [] };
  }, true);
  doc.addEventListener("submit", e => {
    const btn = e.submitter || e.target.querySelector?.("[type=submit]");
    if (btn && (!armed || armed.btn !== btn)) armed = { btn, at: Date.now(), reqs: new Set(), failed: [] };
  }, true);

  function attach(reqId) {
    if (!armed || Date.now() - armed.at > 2500) return null;
    const a = armed;
    if (!a.reqs.size) {
      a.btn.classList.remove("mp-save-ok", "mp-save-err");
      a.btn.classList.add("mp-saving");
      a.btn.setAttribute("aria-busy", "true");
    }
    a.reqs.add(reqId);
    return a;
  }
  function settle(a, reqId, ok, message) {
    if (!a) return;
    a.reqs.delete(reqId);
    if (!ok) a.failed.push(message);
    if (a.reqs.size) return;
    const btn = a.btn;
    btn.classList.remove("mp-saving");
    btn.removeAttribute("aria-busy");
    const cls = a.failed.length ? "mp-save-err" : "mp-save-ok";
    btn.classList.add(cls);
    setTimeout(() => btn.classList.remove(cls), a.failed.length ? 2600 : 1500);
    if (a.failed.length) {
      const last = a.failed[a.failed.length - 1];
      // v158: sem internet não é erro do usuário: aviso discreto, no máximo um por minuto
      if (last === OFFLINE_MARK) { if (Date.now() - lastQuietAt > 60000) { lastQuietAt = Date.now(); showToast(T("saveFb.offlineQuiet", "Sem internet no momento. Tente salvar de novo quando a conexão voltar."), "quiet"); } }
      else showToast(last, "error");
    }
    else setTimeout(() => { if (Date.now() - lastToastAt > 1500 && !doc.getElementById("toast")?.classList.contains("show")) showToast(T("saveFb.ok", "Salvo com sucesso."), "ok"); }, 400);
    if (armed === a) armed = null;
  }

  /* ---------- Interceptação das gravações ---------- */
  const nativeFetch = root.fetch ? root.fetch.bind(root) : null;
  let seq = 0;
  if (nativeFetch) {
    root.fetch = function (input, init = {}) {
      let url = "";
      let method = "GET";
      try {
        url = typeof input === "string" ? input : (input && input.url) || String(input);
        method = String(init.method || (input && input.method) || "GET");
      } catch {}
      const sameOrigin = /^\/|^https?:\/\/[^/]*\/?/.test(url) && (url.startsWith("/") || url.startsWith(root.location.origin));
      if (!sameOrigin || !MUTATION.test(method) || !/\/api\//.test(url) || SILENT_URL.test(url)) return nativeFetch(input, init);
      const id = ++seq;
      const a = attach(id);
      barStart();
      // 502/503 vêm do proxy quando o servidor está reiniciando (deploy): a
      // gravação nem chegou ao app, então é seguro tentar de novo sozinho por
      // alguns segundos antes de mostrar erro.
      const body = init.body;
      const replayable = typeof input === "string" && (body == null || typeof body === "string" || body instanceof FormData || body instanceof Blob || body instanceof URLSearchParams);
      const run = async () => {
        let res = await nativeFetch(input, init);
        for (let i = 1; replayable && i <= 4 && (res.status === 502 || res.status === 503) && !(init.signal && init.signal.aborted); i++) {
          await new Promise(r => setTimeout(r, 1000 * i));
          res = await nativeFetch(input, init);
        }
        return res;
      };
      return run().then(async res => {
        let message = "";
        if (!res.ok && a) {
          try { const j = await res.clone().json(); message = j?.error || j?.message || ""; } catch {}
        }
        barEnd();
        settle(a, id, res.ok, res.ok ? "" : friendlyError(res.status, message));
        return res;
      }, err => {
        barEnd();
        // v158: o projeto sem internet vai para a fila e sobe sozinho depois — não é erro
        if (/^PUT$/i.test(method) && /\/api\/trips\/[^/?]+(\?|$)/.test(url)) settle(a, id, true, "");
        else settle(a, id, false, err && err.name === "AbortError" ? friendlyError(504) : (root.navigator && root.navigator.onLine === false ? OFFLINE_MARK : friendlyError(0)));
        throw err;
      });
    };
  }

  function boot() {
    wireToast();
    // Avisos comuns do app não herdam a cor de erro/sucesso do aviso anterior.
    const plain = root.toast;
    if (typeof plain === "function" && !plain.__mpWrapped) {
      const wrapped = function (msg) {
        const t = doc.getElementById("toast");
        if (t) t.classList.remove("toast-error", "toast-ok", "toast-quiet");
        return plain.apply(this, arguments);
      };
      wrapped.__mpWrapped = true;
      root.toast = wrapped;
    }
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", boot);
  else boot();

  root.MyPlanSaveFeedback = { friendlyError, showToast, raise };
})(typeof window !== "undefined" ? window : globalThis);
