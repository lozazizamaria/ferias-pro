/* ==========================================================================
   Ziza — IA do Projeto (Gemini): E-mail/Texto→Cartão, Captura por Voz,
   Briefing executivo e "Pergunte ao Projeto" com citações clicáveis.
   Carregado sob demanda pela Central de Gestão.
   ========================================================================== */
(function (root) {
  "use strict";
  const t = (k, v, fb) => (root.MyPlanI18n ? root.MyPlanI18n.t(k, v || null, fb) : fb);
  const U = () => root.MyPlanUtils;
  const esc = s => U().esc(s);
  const ico = (n, s = 15) => root.MyPlanIcons.icon(n, s);
  const C = () => root.MyPlanHubCore || {};
  const api = () => root.FeriasApi;
  const DEFAULT_TYPES = ["Tarefa", "Reunião", "Evento", "Viagem"];

  let draft = null;          // cartão sugerido aguardando confirmação
  let lastBriefing = null;   // { tripId, briefing }
  let lastAnswer = null;     // { tripId, question, answer, citations }
  let recorder = null;

  function todayLocal() {
    return U().todayIso ? U().todayIso() : new Date().toISOString().slice(0, 10);
  }

  function errorText(err) {
    if (err?.code === "GEMINI_NOT_CONFIGURED" || err?.message === "GEMINI_NOT_CONFIGURED" || err?.status === 412) return t("pm.ai.noKey", null, "Configure sua chave Gemini na Central de Integrações para usar a IA.");
    if (err?.message === "OFFLINE") return t("pm.ai.offline", null, "A IA precisa de conexão com o servidor.");
    if (err?.status === 429) return t("pm.ai.rateLimited", null, "Muitas solicitações. Aguarde alguns instantes.");
    return t("pm.ai.failed", null, "A IA não conseguiu responder agora. Tente novamente.");
  }

  /** Converte marcadores [id] em botões que abrem o cartão citado. */
  function renderCited(text, nameOf) {
    const parts = String(text || "").split(/(\[[A-Za-z0-9_:.-]{2,80}\])/g);
    return parts.map(p => {
      const m = /^\[([A-Za-z0-9_:.-]{2,80})\]$/.exec(p);
      if (!m) return esc(p);
      const name = nameOf(m[1]);
      return name ? `<button type="button" class="pm-cite" data-cite="${esc(m[1])}" title="${esc(name)}">${esc(name.length > 28 ? name.slice(0, 27) + "…" : name)}</button>` : "";
    }).join("");
  }

  function citeChips(ids, nameOf) {
    const list = (ids || []).filter(id => nameOf(id));
    if (!list.length) return "";
    return `<div class="pm-cite-row"><span class="muted small">${esc(t("pm.ai.sources", null, "Fontes"))}:</span>${list.map(id => `<button type="button" class="pm-cite" data-cite="${esc(id)}">${esc(nameOf(id))}</button>`).join("")}</div>`;
  }

  function render(host, hub) {
    const trip = hub.getTrip();
    const data = hub.getData();
    if (!trip || !data) { host.innerHTML = hub.emptyState("sparkles", t("pm.common.noProject", null, "Abra um projeto profissional para usar este recurso.")); return; }
    const viewer = hub.isViewer();
    const caps = api()?.getServerCaps?.() || {};
    const online = api()?.isServer?.() !== false;
    const cards = Array.isArray(data.activities) ? data.activities : [];
    const raid = Array.isArray(data.raid) ? data.raid : [];
    const decisions = Array.isArray(data.decisions) ? data.decisions : [];
    const nameOf = id => cards.find(c => String(c.id) === id)?.name || raid.find(r => String(r.id) === id)?.title || decisions.find(d => String(d.id) === id)?.title || "";
    const cols = Array.isArray(data.columns) && data.columns.length ? data.columns : (C().getMergedColumns?.() || []);
    const types = [...new Set([...DEFAULT_TYPES, ...cards.map(c => c.type).filter(Boolean)])];
    if (lastBriefing && lastBriefing.tripId !== trip.id) lastBriefing = null;
    if (lastAnswer && lastAnswer.tripId !== trip.id) lastAnswer = null;

    const notice = !online
      ? `<div class="pm-alert is-warn">${ico("cloud", 14)} ${esc(t("pm.ai.offline", null, "A IA precisa de conexão com o servidor."))}</div>`
      : (!caps.hasGemini ? `<div class="pm-alert is-warn">${ico("key", 14)} ${esc(t("pm.ai.noKey", null, "Configure sua chave Gemini na Central de Integrações para usar a IA."))}</div>` : "");

    const draftHtml = draft ? `
      <div class="pm-ai-out" id="pmAiDraft">
        <strong>${esc(t("pm.ai.draftTitle", null, "Cartão sugerido — revise antes de criar"))}</strong>
        <div class="pm-form-grid">
          <label class="span2">${esc(t("pm.common.name", null, "Nome"))}<input type="text" data-d="name" value="${esc(draft.name)}" maxlength="160"></label>
          <label>${esc(t("pm.common.start", null, "Início"))}<input type="date" data-d="start" value="${esc(draft.start)}"></label>
          <label>${esc(t("pm.common.end", null, "Fim"))}<input type="date" data-d="end" value="${esc(draft.end)}"></label>
          <label>${esc(t("pm.ai.list", null, "Lista"))}<select data-d="columnId">${cols.map(c => `<option value="${esc(c.id)}" ${c.id === draft.columnId ? "selected" : ""}>${esc(c.title)}</option>`).join("")}</select></label>
          <label>${esc(t("pm.ai.priority", null, "Prioridade"))}<select data-d="priority">${["Crítica", "Alta", "Média", "Baixa"].map(p => `<option value="${esc(p)}" ${p === draft.priority ? "selected" : ""}>${esc(hub.prioLabel(p))}</option>`).join("")}</select></label>
        </div>
        ${draft.assignees.length ? `<p class="small"><strong>${esc(t("pm.ai.assignees", null, "Responsáveis"))}:</strong> ${esc(draft.assignees.join(", "))}</p>` : ""}
        ${draft.subtasks.length ? `<ul class="small">${draft.subtasks.map(s => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}
        ${draft.description ? `<p class="small muted">${esc(draft.description.slice(0, 400))}${draft.description.length > 400 ? "…" : ""}</p>` : ""}
        <div class="pm-row"><span class="spacer"></span>
          <button type="button" class="btn ghost small" data-ai-discard>${esc(t("pm.common.cancel", null, "Cancelar"))}</button>
          <button type="button" class="btn primary small" data-ai-create ${viewer ? "disabled" : ""}>${ico("plus")} ${esc(t("pm.ai.create", null, "Criar cartão"))}</button>
        </div>
      </div>` : "";

    const b = lastBriefing?.briefing;
    const section = (key, fb, arr) => arr && arr.length ? `<div><strong>${esc(t(key, null, fb))}</strong><ul>${arr.map(x => `<li>${renderCited(x.text, nameOf)}${x.ids?.length ? " " + x.ids.filter(id => !String(x.text).includes(`[${id}]`)).map(id => nameOf(id) ? `<button type="button" class="pm-cite" data-cite="${esc(id)}">${esc(nameOf(id))}</button>` : "").join("") : ""}</li>`).join("")}</ul></div>` : "";
    const briefHtml = b ? `
      <div class="pm-ai-out">
        <p class="pm-row"><span class="pm-health pm-h-${esc(b.status)}">${esc(t(`pm.pf.${b.status}`, null, b.status))}</span> <strong>${renderCited(b.headline, nameOf)}</strong></p>
        ${section("pm.ai.highlights", "Destaques", b.highlights)}
        ${section("pm.ai.risks", "Riscos e atenção", b.risks)}
        ${section("pm.ai.nextSteps", "Próximos passos", b.nextSteps)}
      </div>` : "";

    const ansHtml = lastAnswer ? `
      <div class="pm-ai-out">
        <p class="muted small">${esc(lastAnswer.question)}</p>
        <p>${renderCited(lastAnswer.answer, nameOf)}</p>
        ${citeChips(lastAnswer.citations, nameOf)}
      </div>` : "";

    host.innerHTML = `
      <div class="pm-sec-head">
        <div><h3>${ico("sparkles", 16)} ${esc(t("pm.ai.title", null, "IA do Projeto"))}</h3>
        <p class="muted small">${esc(t("pm.ai.lead", null, "A IA usa apenas os dados deste projeto (sem valores financeiros) e cita os cartões de onde tirou cada informação."))}</p></div>
      </div>
      ${notice}
      <div class="pm-ai-grid">
        <section class="pm-ai-box" aria-labelledby="pmAiMailH">
          <h4 id="pmAiMailH">${ico("mail")} ${esc(t("pm.ai.mailTitle", null, "E-mail ou voz → Cartão"))}</h4>
          <p class="muted small">${esc(t("pm.ai.mailLead", null, "Cole um e-mail, mensagem ou dite a tarefa. A IA extrai nome, datas, responsáveis e checklist."))}</p>
          <textarea id="pmAiMailText" maxlength="20000" placeholder="${esc(t("pm.ai.mailPh", null, "Cole aqui o texto do e-mail…"))}" ${viewer ? "disabled" : ""}></textarea>
          <div class="pm-row">
            <button type="button" class="btn ghost small" id="pmAiMic" ${viewer || !online ? "disabled" : ""} aria-pressed="false">${ico("mic")} <span>${esc(t("pm.ai.dictate", null, "Ditar"))}</span></button>
            <span class="spacer"></span>
            <button type="button" class="btn primary small" id="pmAiMailGo" ${viewer || !online ? "disabled" : ""}>${ico("sparkles")} ${esc(t("pm.ai.extract", null, "Gerar cartão"))}</button>
          </div>
          <p class="muted small" id="pmAiMailStatus" role="status" aria-live="polite"></p>
          ${draftHtml}
        </section>
        <section class="pm-ai-box" aria-labelledby="pmAiBriefH">
          <h4 id="pmAiBriefH">${ico("presentation")} ${esc(t("pm.ai.briefTitle", null, "Briefing executivo"))}</h4>
          <p class="muted small">${esc(t("pm.ai.briefLead", null, "Resumo da situação, riscos e próximos passos para enviar à liderança."))}</p>
          <div class="pm-row">
            <button type="button" class="btn primary small" id="pmAiBriefGo" ${!online ? "disabled" : ""}>${ico("sparkles")} ${esc(t(b ? "pm.ai.regenerate" : "pm.ai.generate", null, b ? "Gerar novamente" : "Gerar briefing"))}</button>
            ${b ? `<button type="button" class="btn ghost small" id="pmAiBriefCopy">${ico("copy")} ${esc(t("pm.ai.copy", null, "Copiar"))}</button>` : ""}
          </div>
          <p class="muted small" id="pmAiBriefStatus" role="status" aria-live="polite"></p>
          ${briefHtml}
        </section>
        <section class="pm-ai-box" aria-labelledby="pmAiAskH">
          <h4 id="pmAiAskH">${ico("helpCircle")} ${esc(t("pm.ai.askTitle", null, "Pergunte ao Projeto"))}</h4>
          <form id="pmAiAskForm" class="pm-row">
            <input type="text" id="pmAiAskQ" maxlength="800" style="flex:1 1 200px;min-width:0" placeholder="${esc(t("pm.ai.askPh", null, "Ex.: o que está atrasado e quem é o responsável?"))}" aria-label="${esc(t("pm.ai.askTitle", null, "Pergunte ao Projeto"))}">
            <button type="submit" class="btn primary small" ${!online ? "disabled" : ""}>${ico("search")} ${esc(t("pm.ai.ask", null, "Perguntar"))}</button>
          </form>
          <p class="muted small" id="pmAiAskStatus" role="status" aria-live="polite"></p>
          ${ansHtml}
        </section>
      </div>`;

    const $ = s => host.querySelector(s);
    const busy = (btn, statusEl, on, msg) => {
      if (btn) btn.disabled = on;
      if (statusEl) statusEl.textContent = msg || "";
    };
    host.querySelectorAll("[data-cite]").forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.cite;
        if (cards.some(c => String(c.id) === id)) hub.openCard(id);
        else root.MyPlanHub?.open?.("raid");
      };
    });

    const generate = async (text) => {
      const btn = $("#pmAiMailGo"), st = $("#pmAiMailStatus");
      busy(btn, st, true, t("pm.ai.working", null, "Analisando…"));
      try {
        const r = await api().aiEmailToCard({ text, today: todayLocal(), types, tripId: trip.id });
        const c = r.card || {};
        draft = {
          name: c.name || "", start: c.start || "", end: c.end || "", type: c.type || "Tarefa",
          priority: c.priority || "Média", location: c.location || "", description: c.description || "",
          assignees: c.assignees || [], subtasks: c.subtasks || [], tags: c.tags || [],
          columnId: cols[0]?.id || ""
        };
        render(host, hub);
        host.querySelector("#pmAiDraft [data-d='name']")?.focus();
      } catch (err) {
        busy(btn, st, false, errorText(err));
      }
    };
    $("#pmAiMailGo")?.addEventListener("click", () => {
      const text = String($("#pmAiMailText").value || "").trim();
      if (text.length < 8) { $("#pmAiMailStatus").textContent = t("pm.ai.tooShort", null, "Cole um texto um pouco maior."); return; }
      generate(text);
    });
    $("#pmAiMic")?.addEventListener("click", () => toggleDictation(host, $("#pmAiMic"), $("#pmAiMailStatus"), text => {
      const ta = $("#pmAiMailText");
      if (ta) ta.value = (ta.value ? ta.value + "\n" : "") + text;
      generate(ta ? ta.value : text);
    }));
    host.querySelector("[data-ai-discard]")?.addEventListener("click", () => { draft = null; render(host, hub); });
    host.querySelector("[data-ai-create]")?.addEventListener("click", () => {
      host.querySelectorAll("#pmAiDraft [data-d]").forEach(inp => { draft[inp.dataset.d] = inp.value; });
      if (!String(draft.name || "").trim()) { host.querySelector("#pmAiDraft [data-d='name']").focus(); return; }
      if (draft.start && draft.end && draft.end < draft.start) draft.end = draft.start;
      const card = {
        id: hub.uid(),
        name: String(draft.name).trim().slice(0, 160),
        type: draft.type || "Tarefa",
        columnId: draft.columnId || cols[0]?.id || "",
        start: draft.start || "",
        end: draft.end || draft.start || "",
        priority: draft.priority || "Média",
        progress: 0,
        completed: false,
        location: draft.location || "",
        notes: draft.description || "",
        assigneesList: draft.assignees.map(n => ({ name: n, travels: false })),
        subtasks: draft.subtasks.map(s => ({ id: hub.uid(), text: s, done: false })),
        tags: draft.tags,
        attachments: [],
        createdAt: new Date().toISOString(),
        source: "ai-capture"
      };
      if (!Array.isArray(data.activities)) data.activities = [];
      data.activities.push(card);
      draft = null;
      hub.save(t("pm.ai.created", null, "Cartão criado pela IA"));
      C().renderAll?.();
      render(host, hub);
    });

    $("#pmAiBriefGo")?.addEventListener("click", async () => {
      const btn = $("#pmAiBriefGo"), st = $("#pmAiBriefStatus");
      busy(btn, st, true, t("pm.ai.working", null, "Analisando…"));
      try {
        const r = await api().aiProjectBriefing({ tripId: trip.id, today: todayLocal() });
        lastBriefing = { tripId: trip.id, briefing: r.briefing };
        render(host, hub);
      } catch (err) { busy(btn, st, false, errorText(err)); }
    });
    $("#pmAiBriefCopy")?.addEventListener("click", async () => {
      const bb = lastBriefing?.briefing;
      if (!bb) return;
      const plain = s => String(s || "").replace(/\[([A-Za-z0-9_:.-]{2,80})\]/g, (m, id) => (nameOf(id) ? `(${nameOf(id)})` : ""));
      const block = (k, fb, arr) => arr?.length ? `\n${t(k, null, fb)}:\n${arr.map(x => `- ${plain(x.text)}`).join("\n")}` : "";
      const txt = `${trip.data?.title || trip.name || ""}\n${plain(bb.headline)}${block("pm.ai.highlights", "Destaques", bb.highlights)}${block("pm.ai.risks", "Riscos e atenção", bb.risks)}${block("pm.ai.nextSteps", "Próximos passos", bb.nextSteps)}`;
      try { await navigator.clipboard.writeText(txt); hub.toast(t("pm.ai.copied", null, "Briefing copiado")); } catch {}
    });

    $("#pmAiAskForm")?.addEventListener("submit", async e => {
      e.preventDefault();
      const q = String($("#pmAiAskQ").value || "").trim();
      if (q.length < 3) return;
      const btn = host.querySelector("#pmAiAskForm button"), st = $("#pmAiAskStatus");
      busy(btn, st, true, t("pm.ai.working", null, "Analisando…"));
      try {
        const r = await api().aiAskProject({ tripId: trip.id, question: q, today: todayLocal() });
        lastAnswer = { tripId: trip.id, question: q, answer: r.answer || "", citations: r.citations || [] };
        render(host, hub);
      } catch (err) { busy(btn, st, false, errorText(err)); }
    });
  }

  /* ---------- Captura por voz (MediaRecorder → /api/ai/transcribe) ---------- */
  function pickMime() {
    if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return "";
    return ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find(m => MediaRecorder.isTypeSupported(m)) || "";
  }
  async function toggleDictation(host, btn, statusEl, onText) {
    if (recorder && recorder.state === "recording") { recorder.stop(); return; }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      statusEl.textContent = t("pm.ai.noMic", null, "Este navegador não permite gravar áudio.");
      return;
    }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { statusEl.textContent = t("pm.ai.micDenied", null, "Permita o acesso ao microfone para ditar."); return; }
    const mime = pickMime();
    const chunks = [];
    recorder = window.MyPlanRecGuard?.makeRecorder ? window.MyPlanRecGuard.makeRecorder(stream, mime) : (mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream));
    recorder.ondataavailable = ev => { if (ev.data.size > 0) chunks.push(ev.data); };
    recorder.onstop = async () => {
      stream.getTracks().forEach(tr => tr.stop());
      btn.setAttribute("aria-pressed", "false");
      btn.classList.remove("is-recording");
      btn.querySelector("span").textContent = t("pm.ai.dictate", null, "Ditar");
      const blob = new Blob(chunks, { type: recorder.mimeType || mime || "audio/webm" });
      recorder = null;
      if (blob.size < 800) { statusEl.textContent = t("pm.ai.silent", null, "Nenhuma fala captada."); return; }
      statusEl.textContent = t("pm.ai.transcribing", null, "Transcrevendo…");
      try {
        const dataBase64 = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob); });
        const r = await api().aiTranscribeAudio({ dataBase64, mimeType: blob.type });
        if (!r?.audible || !r.transcript) { statusEl.textContent = r?.warning || t("pm.ai.silent", null, "Nenhuma fala captada."); return; }
        statusEl.textContent = "";
        onText(r.transcript);
      } catch (err) { statusEl.textContent = errorText(err); }
    };
    recorder.start(1000);
    window.MyPlanRecGuard?.attach(recorder, stream, { source: "pm-ai", autoDone: true });
    btn.setAttribute("aria-pressed", "true");
    btn.classList.add("is-recording");
    btn.querySelector("span").textContent = t("pm.ai.stop", null, "Parar e gerar");
    statusEl.textContent = t("pm.ai.listening", null, "Ouvindo… fale a tarefa e toque em Parar.");
  }

  root.MyPlanPmAi = { render };
})(window);
