/* ==========================================================================
   Ziza — Ações Adotadas por Cartão (Log Cronológico + Anexos) (v80)
   Compartilhado entre Modo Profissional (#proCardModal) e Modo Pessoal (#modal)
   ========================================================================== */
(function () {
  "use strict";

  const esc = (s) => window.MyPlanUtils?.esc ? window.MyPlanUtils.esc(s) : String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const ico = (name, sz = 14) => window.MyPlanIcons?.icon ? window.MyPlanIcons.icon(name, sz) : "";
  const t = (key, fallback) => {
    const v = window.MyPlanI18n?.t ? window.MyPlanI18n.t(key, fallback) : (fallback || key);
    return (v === key && fallback) ? fallback : v;
  };

  function getCurrentUser() {
    return window.FeriasApi?.getUser ? window.FeriasApi.getUser() : null;
  }

  function getUserDisplayName(u) {
    if (!u) return t("actions.you", "Você");
    return String(u.nickname || "").trim() || String(u.displayName || u.name || u.email || "").trim() || t("actions.you", "Você");
  }

  // A11: o nome do autor é resolvido no momento da exibição a partir do authorId
  // (participantes atuais do projeto), usando o authorName gravado apenas como fallback.
  let participantsProvider = null;
  function setParticipantsProvider(fn) {
    participantsProvider = typeof fn === "function" ? fn : null;
  }
  function resolveAuthorName(item) {
    const fallback = String(item?.authorName || "").trim();
    const id = String(item?.authorId || "").trim();
    const email = String(item?.authorEmail || "").trim().toLowerCase();
    if (!participantsProvider || (!id && !email)) return fallback;
    try {
      const list = participantsProvider() || [];
      const p = list.find(x => x && ((id && x.userId === id) || (email && String(x.email || "").toLowerCase() === email)));
      if (p) return String(p.displayName || p.nickname || p.name || "").trim() || fallback;
    } catch (_) { /* fallback */ }
    return fallback;
  }

  function formatExactDateTime(isoOrTs) {
    if (!isoOrTs) return "";
    const d = new Date(isoOrTs);
    if (isNaN(d.getTime())) return "";
    const lang = window.MyPlanI18n?.getLang?.() || "pt-BR";
    try {
      const dateStr = new Intl.DateTimeFormat(lang, { day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
      const timeStr = new Intl.DateTimeFormat(lang, { hour: "2-digit", minute: "2-digit" }).format(d);
      const sep = lang === "pt-BR" ? " às " : " · ";
      return `${dateStr}${sep}${timeStr}`;
    } catch {
      return d.toLocaleString();
    }
  }

  function createController({ hostId, getTripId, getCardId, onChange }) {
    let entries = [];
    let pendingAttachments = [];
    let uploading = false;

    function getHost() {
      return document.getElementById(hostId);
    }

    function setEntries(list) {
      entries = Array.isArray(list) ? list.map(x => ({
        ...x,
        attachments: Array.isArray(x?.attachments) ? x.attachments.slice() : []
      })) : [];
      pendingAttachments = [];
      render();
    }

    function getEntries() {
      return entries.map(x => ({ ...x, attachments: (x.attachments || []).slice() }));
    }

    async function handleFilesSelected(fileList) {
      const files = Array.from(fileList || []);
      if (!files.length) return;
      const tripId = typeof getTripId === "function" ? getTripId() : "";
      // v114: o anexo pertence ao cartão aberto — antes o arquivo ia no lugar do
      // ID do cartão e todo anexo das Ações Adotadas falhava.
      const cardId = typeof getCardId === "function" ? String(getCardId() || "") : "";
      uploading = true;
      render();
      try {
        for (const f of files) {
          if (tripId && window.FeriasApi?.uploadAttachment) {
            const up = await window.FeriasApi.uploadAttachment(tripId, cardId, f);
            if (up && up.id) {
              pendingAttachments.push({
                id: up.id,
                name: up.fileName || up.name || f.name,
                mime: up.mimeType || up.mime || f.type || "",
                size: up.size || f.size || 0,
                url: up.dataUrl || `/api/attachments/${encodeURIComponent(up.id)}`
              });
            }
          } else {
            // Fallback local para modo offline
            const dataUrl = await new Promise(resolve => {
              const r = new FileReader();
              r.onload = () => resolve(String(r.result || ""));
              r.onerror = () => resolve("");
              r.readAsDataURL(f);
            });
            pendingAttachments.push({
              id: `loc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              name: f.name,
              mime: f.type || "",
              size: f.size || 0,
              url: dataUrl
            });
          }
        }
      } catch (err) {
        window.MyPlanUtils?.toast?.(err?.message || t("actions.upload_err", "Erro ao anexar arquivo."));
      } finally {
        uploading = false;
        render();
      }
    }

    function registerAction(rawText) {
      const text = String(rawText || "").trim();
      if (!text && !pendingAttachments.length) return;
      const u = getCurrentUser();
      const item = {
        id: `actlog_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        text: text || t("actions.attached_only", "Anexo registrado"),
        authorId: u?.id || "",
        authorEmail: String(u?.email || "").trim().toLowerCase(),
        authorName: getUserDisplayName(u),
        createdAt: new Date().toISOString(),
        attachments: pendingAttachments.slice()
      };
      entries.push(item);
      pendingAttachments = [];
      if (typeof onChange === "function") onChange(getEntries());
      render();
    }

    function render() {
      const host = getHost();
      if (!host) return;
      const u = getCurrentUser();
      const myId = u?.id || "";
      const myName = getUserDisplayName(u);

      const pendingHtml = pendingAttachments.length
        ? `<div class="actlog-pending-atts">${pendingAttachments.map((a, idx) => `
            <span class="actlog-att-chip">
              ${ico("paperclip", 12)} <span>${esc(a.name)}</span>
              <button type="button" class="actlog-att-rm" data-rm-pend="${idx}" aria-label="Remover"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
            </span>`).join("")}</div>`
        : "";

      const listHtml = entries.length
        ? `<div class="actlog-feed">${entries.map(item => {
            const isMine = !item.authorId || (myId && item.authorId === myId);
            // Se o autor for o usuário logado, reflete sempre o nickname atual em tempo real!
            const shownAuthor = isMine && u ? myName : (resolveAuthorName(item) || t("actions.collaborator", "Colaborador"));
            const dtStr = formatExactDateTime(item.createdAt);
            const attsHtml = (item.attachments && item.attachments.length)
              ? `<div class="actlog-item-atts">${item.attachments.map(a => {
                  const href = a.url || (a.id ? `/api/attachments/${encodeURIComponent(a.id)}` : "#");
                  return `<a class="actlog-att-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${ico("paperclip", 12)} <span>${esc(a.name || "Anexo")}</span></a>`;
                }).join("")}</div>`
              : "";
            const controls = isMine
              ? `<div class="actlog-item-btns">
                  <button type="button" class="icon-btn" data-actlog-edit="${esc(item.id)}" title="${esc(t("common.edit", "Editar"))}">${ico("edit", 13)}</button>
                  <button type="button" class="icon-btn danger" data-actlog-del="${esc(item.id)}" title="${esc(t("common.delete", "Excluir"))}">${ico("trash", 13)}</button>
                </div>`
              : "";
            return `<article class="actlog-item">
              <div class="actlog-item-head">
                <div class="actlog-meta">
                  <strong class="actlog-author">${esc(shownAuthor)}</strong>
                  <span class="actlog-date">${esc(dtStr)}</span>
                </div>
                ${controls}
              </div>
              <div class="actlog-text">${esc(item.text)}</div>
              ${attsHtml}
            </article>`;
          }).join("")}</div>`
        : `<p class="muted small actlog-empty">${esc(t("actions.empty", "Nenhuma ação registrada ainda."))}</p>`;

      host.innerHTML = `
        <div class="route-head-row">
          <span class="route-title">${ico("fileText", 15)} ${esc(t("actions.title", "Ações Adotadas"))} <small class="muted">(${entries.length})</small></span>
        </div>
        <div class="actlog-composer">
          <textarea class="actlog-input" rows="2" data-fd-label="${esc(t("actions.title", "Ações Adotadas"))}" placeholder="${esc(t("actions.placeholder", "Descreva a ação tomada..."))}" autocomplete="off"></textarea>
          <input type="file" class="actlog-file-input" multiple hidden>
          <button type="button" class="btn ghost icon-only actlog-attach-btn" title="${esc(t("actions.attach_tip", "Anexar arquivo à ação"))}" aria-label="${esc(t("actions.attach_tip", "Anexar arquivo à ação"))}" ${uploading ? "disabled" : ""}>${ico("paperclip", 15)}</button>
          <button type="button" class="btn primary small actlog-submit-btn" ${uploading ? "disabled" : ""}>${esc(uploading ? t("actions.uploading", "Enviando...") : t("actions.register_btn", "Registrar Ação"))}</button>
        </div>
        ${pendingHtml}
        ${listHtml}
      `;

      const inp = host.querySelector(".actlog-input");
      const fileInp = host.querySelector(".actlog-file-input");
      const attBtn = host.querySelector(".actlog-attach-btn");
      const subBtn = host.querySelector(".actlog-submit-btn");

      if (attBtn && fileInp) {
        attBtn.onclick = () => fileInp.click();
        fileInp.onchange = () => {
          if (fileInp.files?.length) handleFilesSelected(fileInp.files);
          fileInp.value = "";
        };
      }
      if (subBtn && inp) {
        subBtn.onclick = () => registerAction(inp.value);
        // v174: caixa que cresce com o texto; Enter registra, Shift+Enter quebra a linha
        inp.onkeydown = (e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
            e.preventDefault();
            registerAction(inp.value);
          }
        };
        const grow = () => { inp.style.height = "auto"; inp.style.height = `${Math.min(inp.scrollHeight + 2, 260)}px`; };
        inp.addEventListener("input", grow);
        grow();
      }

      host.querySelectorAll("[data-rm-pend]").forEach(btn => {
        btn.onclick = () => {
          const i = Number(btn.dataset.rmPend);
          if (!isNaN(i)) pendingAttachments.splice(i, 1);
          render();
        };
      });

      host.querySelectorAll("[data-actlog-edit]").forEach(btn => {
        btn.onclick = async () => {
          const id = btn.dataset.actlogEdit;
          const target = entries.find(x => x.id === id);
          if (!target) return;
          const next = await window.myplanPromptDialog?.({
            title: t("actions.edit_title", "Editar Ação Adotada"),
            label: t("actions.edit_label", "Descrição da ação"),
            value: target.text,
            submitLabel: t("common.save", "Salvar")
          });
          if (next && typeof next === "string" && next.trim()) {
            target.text = next.trim();
            target.updatedAt = new Date().toISOString();
            if (typeof onChange === "function") onChange(getEntries());
            render();
          }
        };
      });

      host.querySelectorAll("[data-actlog-del]").forEach(btn => {
        btn.onclick = () => {
          const id = btn.dataset.actlogDel;
          if (!confirm(t("actions.confirm_delete", "Deseja excluir esta ação registrada?"))) return;
          entries = entries.filter(x => x.id !== id);
          if (typeof onChange === "function") onChange(getEntries());
          render();
        };
      });
    }

    return { setEntries, getEntries, render };
  }

  window.MyPlanActionsLog = {
    createController,
    setParticipantsProvider,
    resolveAuthorName,
    getUserDisplayName,
    formatExactDateTime
  };
})();
