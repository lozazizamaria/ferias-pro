/* ==========================================================================
   My Plan — Painel "Admin" do Usuário (Separado do Super Painel / Super Admin) (v80)
   Gerenciamento exclusivo dos compartilhamentos, pendências e conexões do usuário
   ========================================================================== */
(function () {
  "use strict";

  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => window.MyPlanUtils?.esc ? window.MyPlanUtils.esc(s) : String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const ico = (name, sz = 14) => window.MyPlanIcons?.icon ? window.MyPlanIcons.icon(name, sz) : "";
  const t = (key, fallback) => {
    const v = window.MyPlanI18n?.t ? window.MyPlanI18n.t(key, fallback) : (fallback || key);
    return (v === key && fallback) ? fallback : v;
  };

  let activeTab = "mine"; // 'mine' | 'withMe' | 'pending'
  let overview = null;
  let hostCallbacks = {};

  async function loadOverview() {
    const bodyEl = $("#userAdminBody");
    if (bodyEl) bodyEl.innerHTML = `<p class="muted small" style="padding:18px;text-align:center">${esc(t("uadmin.loading", "Carregando dados..."))}</p>`;
    try {
      const res = await fetch("/api/user-admin/overview", { credentials: "same-origin" });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Erro ao carregar");
      overview = data;
      render();
    } catch (err) {
      if (bodyEl) bodyEl.innerHTML = `<p class="muted small" style="padding:18px;text-align:center">${esc(err.message || "Falha ao carregar painel Admin.")}</p>`;
    }
  }

  function render() {
    const bodyEl = $("#userAdminBody");
    if (!bodyEl || !overview) return;

    document.querySelectorAll("[data-uadmin-tab]").forEach(btn => {
      const act = btn.dataset.uadminTab === activeTab;
      btn.classList.toggle("active", act);
      btn.setAttribute("aria-selected", String(act));
    });

    const cntMine = $("#uadminCntMine");
    const cntWithMe = $("#uadminCntWithMe");
    const cntPending = $("#uadminCntPending");
    if (cntMine) cntMine.textContent = String(overview.mySharedTrips?.length || 0);
    if (cntWithMe) cntWithMe.textContent = String(overview.sharedWithMe?.length || 0);
    if (cntPending) cntPending.textContent = String(overview.pendingDeletions?.length || 0);

    if (activeTab === "mine") {
      const list = overview.mySharedTrips || [];
      if (!list.length) {
        bodyEl.innerHTML = `<div class="uadmin-empty">${ico("users", 24)}<p>${esc(t("uadmin.empty_mine", "Você ainda não compartilhou nenhum planejamento."))}</p></div>`;
        return;
      }
      bodyEl.innerHTML = list.map(tr => {
        const modeLbl = tr.mode === "professional" ? t("nav.modePro", "Profissional") : t("nav.modePersonal", "Pessoal");
        const sharesHtml = (tr.shares || []).map(s => `
          <div class="uadmin-person-row">
            <div class="uadmin-person-info">
              <strong>${esc(s.displayName)}</strong>
              <span class="muted small">${esc(s.email)} · ${esc(s.role === "viewer" ? t("uadmin.role_viewer", "Leitor") : t("uadmin.role_editor", "Editor"))}${s.status === "pending" ? ` · ${esc(t("uadmin.pending", "Pendente"))}` : ""}${s.projectNickname ? ` · ${esc(t("uadmin.nick_project_badge", "Apelido do projeto"))}` : ""}</span>
            </div>
            <div class="uadmin-card-actions">
              <button type="button" class="btn ghost small" data-ua-nick-trip="${esc(tr.id)}" data-ua-nick-user="${esc(s.userId || "")}" data-ua-nick-email="${esc(s.email || "")}" data-ua-nick-cur="${esc(s.projectNickname || "")}" data-ua-nick-own="${esc(s.ownLabel || "")}" title="${esc(t("uadmin.nick_edit_hint", "Definir como esta pessoa aparece neste projeto"))}"><svg class="mp-ico" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg> ${esc(t("uadmin.nick_edit", "Apelido"))}</button>
              <button type="button" class="btn ghost small" data-ua-assoc-trip="${esc(tr.id)}" data-ua-assoc-target="${esc(s.userId || s.email)}" title="${esc(t("assoc.associateHint", "Unificar um responsável avulso ou outra conta com esta pessoa"))}">${ico("link", 13)} ${esc(t("assoc.associateBtn", "Associar"))}</button>
              <button type="button" class="btn danger-ghost small" data-ua-revoke-share="${esc(s.shareId)}">${ico("trash", 13)} ${esc(t("uadmin.revoke", "Revogar"))}</button>
            </div>
          </div>`).join("");
        const manualsHtml = (tr.manualResponsibles || []).map(nm => `
          <div class="uadmin-person-row">
            <div class="uadmin-person-info">
              <strong>${esc(nm)}</strong>
              <span class="muted small">${esc(t("assoc.badgeManual", "Manual"))}</span>
            </div>
            <button type="button" class="btn ghost small" data-ua-assoc-trip="${esc(tr.id)}" data-ua-assoc-key="${esc(nm)}" data-ua-assoc-type="local_responsible">${ico("link", 13)} ${esc(t("assoc.associateBtn", "Associar"))}</button>
          </div>`).join("");
        return `<article class="uadmin-card">
          <div class="uadmin-card-head">
            <div>
              <h4>${esc(tr.name)}</h4>
              <span class="pill">${esc(modeLbl)}</span>
            </div>
            <div class="uadmin-card-actions">
              <button type="button" class="btn ghost small" data-ua-add-collab="${esc(tr.id)}">${ico("plus", 13)} ${esc(t("uadmin.add_collab", "Adicionar"))}</button>
              ${tr.hasSplitwiseLink ? `<button type="button" class="btn danger-ghost small" data-ua-revoke-sw="${esc(tr.id)}">${ico("link", 13)} ${esc(t("uadmin.revoke_link", "Revogar link"))}</button>` : ""}
            </div>
          </div>
          <div class="uadmin-card-list">${(sharesHtml + manualsHtml) || `<span class="muted small">${esc(t("uadmin.link_only", "Apenas link público ativo."))}</span>`}</div>
        </article>`;
      }).join("");

      bodyEl.querySelectorAll("[data-ua-assoc-trip]").forEach(btn => {
        btn.onclick = () => {
          // v140: linha de conta = destino (principal); linha de responsável avulso = origem
          const isTargetRow = Boolean(btn.dataset.uaAssocTarget);
          window.MyPlanUserAssociationsUI?.openQuickAssociateModal({
            tripId: btn.dataset.uaAssocTrip,
            preselectTargetKey: isTargetRow ? btn.dataset.uaAssocTarget : "",
            preselectTargetType: "account",
            preselectSourceKey: isTargetRow ? "" : (btn.dataset.uaAssocKey || ""),
            preselectSourceType: btn.dataset.uaAssocType || "local_responsible",
            ownedTrips: overview?.mySharedTrips || [],
            onAssociated: () => {
              loadOverview();
              hostCallbacks.onTripsChanged?.();
            }
          });
        };
      });

      bodyEl.querySelectorAll("[data-ua-nick-trip]").forEach(btn => {
        btn.onclick = async () => {
          const ds = btn.dataset;
          const own = ds.uaNickOwn || "";
          const nick = await window.myplanPromptDialog?.({
            title: t("uadmin.nick_title", "Apelido neste projeto"),
            label: `${t("uadmin.nick_label", "Como esta pessoa aparece nos cartões, filtros e relatórios deste projeto")}. ${t("uadmin.nick_hint", "Deixe em branco para usar o apelido que a própria pessoa definiu ou, sem apelido, a parte do e-mail antes do @.")}`,
            placeholder: own || t("uadmin.nick_placeholder", "Ex.: BLL"),
            value: ds.uaNickCur || "",
            required: false,
            submitLabel: t("common.save", "Salvar")
          });
          if (nick === null || nick === undefined) return;
          try {
            const res = await fetch(`/api/trips/${encodeURIComponent(ds.uaNickTrip)}/member-nickname`, {
              method: "PUT",
              credentials: "same-origin",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ userId: ds.uaNickUser || "", email: ds.uaNickEmail || "", nickname: String(nick).trim() })
            });
            const d = await res.json();
            if (!res.ok || !d.ok) throw new Error(d.error || t("uadmin.nick_error", "Não foi possível salvar o apelido."));
            window.MyPlanUtils?.toast?.(t("uadmin.nick_saved", "Apelido salvo: {name}").replace("{name}", d.displayName || ""));
            loadOverview();
            hostCallbacks.onTripsChanged?.();
          } catch (err) {
            window.MyPlanUtils?.toast?.(err.message || t("uadmin.nick_error", "Não foi possível salvar o apelido."));
          }
        };
      });

      bodyEl.querySelectorAll("[data-ua-add-collab]").forEach(btn => {
        btn.onclick = async () => {
          const tripId = btn.dataset.uaAddCollab;
          const email = await window.myplanPromptDialog?.({
            title: t("uadmin.add_collab_title", "Adicionar Colaborador"),
            label: t("uadmin.collab_email", "E-mail do colaborador"),
            inputType: "email",
            placeholder: "nome@email.com",
            submitLabel: t("uadmin.invite", "Convidar")
          });
          if (!email) return;
          try {
            const activeLang = window.MyPlanI18n?.getLang?.() || "";
            const res = await fetch(`/api/trips/${encodeURIComponent(tripId)}/share`, {
              method: "POST",
              credentials: "same-origin",
              headers: {
                "Content-Type": "application/json",
                ...(activeLang ? { "X-MyPlan-Lang": activeLang } : {})
              },
              body: JSON.stringify({ email, role: "editor" })
            });
            const d = await res.json();
            if (!res.ok || !d.ok) throw new Error(d.error || "Erro ao convidar");
            if (d.emailStatus?.status === "sent") {
              window.MyPlanUtils?.toast?.(t("share.emailSentOk", `Convite enviado por e-mail para ${email}`).replace("{email}", email));
            } else {
              window.MyPlanUtils?.toast?.(t("share.savedButEmailFailed", "Convite salvo. E-mail não pôde ser enviado pelo servidor."));
            }
            loadOverview();
          } catch (err) {
            window.MyPlanUtils?.toast?.(err.message || "Erro ao convidar.");
          }
        };
      });

      bodyEl.querySelectorAll("[data-ua-revoke-share]").forEach(btn => {
        btn.onclick = async () => {
          if (!confirm(t("uadmin.confirm_revoke", "Revogar o acesso desta pessoa ao planejamento?"))) return;
          try {
            const res = await fetch(`/api/shares/${encodeURIComponent(btn.dataset.uaRevokeShare)}`, { method: "DELETE", credentials: "same-origin" });
            if (res.ok) {
              window.MyPlanUtils?.toast?.(t("uadmin.revoked_ok", "Acesso revogado."));
              loadOverview();
            }
          } catch {}
        };
      });

      bodyEl.querySelectorAll("[data-ua-revoke-sw]").forEach(btn => {
        btn.onclick = async () => {
          if (!confirm(t("uadmin.confirm_revoke_link", "Desativar o link público de convite deste planejamento?"))) return;
          try {
            const res = await fetch(`/api/user-admin/revoke-splitwise-link/${encodeURIComponent(btn.dataset.uaRevokeSw)}`, { method: "POST", credentials: "same-origin" });
            if (res.ok) {
              window.MyPlanUtils?.toast?.(t("uadmin.link_revoked_ok", "Link revogado."));
              loadOverview();
            }
          } catch {}
        };
      });
      return;
    }

    if (activeTab === "withMe") {
      const list = overview.sharedWithMe || [];
      if (!list.length) {
        bodyEl.innerHTML = `<div class="uadmin-empty">${ico("share", 24)}<p>${esc(t("uadmin.empty_with_me", "Nenhum planejamento foi compartilhado com você ainda."))}</p></div>`;
        return;
      }
      bodyEl.innerHTML = list.map(tr => {
        const modeLbl = tr.mode === "professional" ? t("nav.modePro", "Profissional") : t("nav.modePersonal", "Pessoal");
        return `<article class="uadmin-card">
          <div class="uadmin-card-head">
            <div>
              <h4>${esc(tr.name)}</h4>
              <div class="muted small">${esc(modeLbl)} · ${esc(t("uadmin.owner_lbl", "Criador"))}: <b>${esc(tr.ownerDisplayName)}</b> (${esc(tr.ownerEmail)})</div>
            </div>
            <div class="uadmin-card-actions">
              <button type="button" class="btn primary small" data-ua-open-trip="${esc(tr.tripId)}" data-ua-mode="${esc(tr.mode)}">${ico("arrowUpRight", 13)} ${esc(t("uadmin.open", "Abrir"))}</button>
              <button type="button" class="btn ghost small" data-ua-leave="${esc(tr.shareId)}">${ico("logout", 13)} ${esc(t("uadmin.leave", "Sair"))}</button>
              <button type="button" class="btn danger-ghost small" data-ua-req-del="${esc(tr.tripId)}">${ico("trash", 13)} ${esc(t("uadmin.req_delete", "Solicitar exclusão"))}</button>
            </div>
          </div>
        </article>`;
      }).join("");

      bodyEl.querySelectorAll("[data-ua-open-trip]").forEach(btn => {
        btn.onclick = () => {
          closeModal();
          hostCallbacks.onOpenTrip?.(btn.dataset.uaOpenTrip, btn.dataset.uaMode);
        };
      });

      bodyEl.querySelectorAll("[data-ua-leave]").forEach(btn => {
        btn.onclick = async () => {
          if (!confirm(t("uadmin.confirm_leave", "Deseja sair deste planejamento compartilhado?"))) return;
          try {
            const res = await fetch(`/api/user-admin/leave-share/${encodeURIComponent(btn.dataset.uaLeave)}`, { method: "POST", credentials: "same-origin" });
            if (res.ok) {
              window.MyPlanUtils?.toast?.(t("uadmin.left_ok", "Você saiu do planejamento."));
              loadOverview();
              hostCallbacks.onTripsChanged?.();
            }
          } catch {}
        };
      });

      bodyEl.querySelectorAll("[data-ua-req-del]").forEach(btn => {
        btn.onclick = async () => {
          if (!confirm(t("uadmin.confirm_req_del", "Enviar solicitação de exclusão ao criador? O prazo de proteção é de 10 dias."))) return;
          try {
            const res = await fetch(`/api/trips/${encodeURIComponent(btn.dataset.uaReqDel)}/deletion-request`, {
              method: "POST",
              credentials: "same-origin",
              headers: { "Content-Type": "application/json" },
              body: "{}"
            });
            const d = await res.json();
            if (res.ok && d.ok) {
              window.MyPlanUtils?.toast?.(t("uadmin.req_del_sent", "Solicitação de exclusão enviada (prazo de 10 dias)."));
              loadOverview();
            } else {
              window.MyPlanUtils?.toast?.(d.error || "Erro ao solicitar exclusão.");
            }
          } catch {}
        };
      });
      return;
    }

    // Tab 'pending': Solicitações de Exclusão (10 dias) + Pessoas Conectadas
    const dels = overview.pendingDeletions || [];
    const ppl = overview.connectedPeople || [];

    const delHtml = dels.length
      ? dels.map(d => `
          <div class="uadmin-person-row">
            <div class="uadmin-person-info">
              <strong>${esc(d.tripName)}</strong>
              <span class="muted small">
                ${d.isOwner
                  ? `${esc(t("uadmin.req_by", "Solicitado por"))} ${esc(d.requesterName)} · ${d.daysRemaining}d ${esc(t("uadmin.remaining", "restantes"))}`
                  : `${esc(t("uadmin.sent_to", "Enviado para"))} ${esc(d.ownerName)} · ${d.daysRemaining}d ${esc(t("uadmin.remaining", "restantes"))}`}
              </span>
            </div>
            ${d.isOwner ? `<div class="uadmin-card-actions">
              <button type="button" class="btn danger-ghost small" data-ua-del-act="approve" data-ua-del-id="${esc(d.id)}">${esc(t("uadmin.approve", "Aceitar"))}</button>
              <button type="button" class="btn ghost small" data-ua-del-act="reject" data-ua-del-id="${esc(d.id)}">${esc(t("uadmin.reject", "Recusar"))}</button>
            </div>` : `<span class="pill">${esc(t("uadmin.pending", "Pendente"))}</span>`}
          </div>`).join("")
      : `<p class="muted small" style="margin:6px 0">${esc(t("uadmin.no_deletions", "Nenhuma solicitação de exclusão pendente."))}</p>`;

    const pplHtml = ppl.length
      ? ppl.map(p => {
          const ownedMatching = (overview.mySharedTrips || []).filter(tr => (p.tripIds || []).includes(tr.id));
          return `
          <div class="uadmin-person-row">
            <div class="uadmin-person-info">
              <strong>${esc(p.displayName)}</strong>
              <span class="muted small">${esc(p.email)}</span>
            </div>
            <div class="uadmin-card-actions">
              <span class="pill">${p.tripsCount} ${p.tripsCount === 1 ? esc(t("uadmin.plan_one", "planejamento")) : esc(t("uadmin.plan_many", "planejamentos"))}</span>
              ${ownedMatching.length ? `<button type="button" class="btn ghost small" data-ua-ppl-assoc-key="${esc(p.userId || p.email)}" data-ua-ppl-assoc-trip="${esc(ownedMatching[0].id)}">${ico("link", 13)} ${esc(t("assoc.associateBtn", "Associar"))}</button>` : ""}
            </div>
          </div>`;
        }).join("")
      : `<p class="muted small" style="margin:6px 0">${esc(t("uadmin.no_people", "Nenhuma pessoa conectada em compartilhamentos."))}</p>`;

    bodyEl.innerHTML = `
      <section class="uadmin-card">
        <div class="uadmin-card-head"><h4>${ico("alertTriangle", 14)} ${esc(t("uadmin.sec_deletions", "Solicitações de Exclusão Pendentes (10 dias)"))}</h4></div>
        <div class="uadmin-card-list">${delHtml}</div>
      </section>
      <section class="uadmin-card">
        <div class="uadmin-card-head"><h4>${ico("users", 14)} ${esc(t("uadmin.sec_people", "Pessoas Conectadas"))} (${ppl.length})</h4></div>
        <div class="uadmin-card-list">${pplHtml}</div>
      </section>
    `;

    bodyEl.querySelectorAll("[data-ua-ppl-assoc-key]").forEach(btn => {
      btn.onclick = () => {
        window.MyPlanUserAssociationsUI?.openQuickAssociateModal({
          tripId: btn.dataset.uaPplAssocTrip || "",
          preselectTargetKey: btn.dataset.uaPplAssocKey || "",
          preselectTargetType: "account",
          ownedTrips: overview?.mySharedTrips || [],
          onAssociated: () => {
            loadOverview();
            hostCallbacks.onTripsChanged?.();
          }
        });
      };
    });

    bodyEl.querySelectorAll("[data-ua-del-act]").forEach(btn => {
      btn.onclick = async () => {
        const id = btn.dataset.uaDelId;
        const action = btn.dataset.uaDelAct;
        try {
          const res = await fetch(`/api/deletion-requests/${encodeURIComponent(id)}/respond`, {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action })
          });
          if (res.ok) {
            window.MyPlanUtils?.toast?.(action === "approve" ? t("uadmin.del_approved", "Exclusão confirmada.") : t("uadmin.del_rejected", "Solicitação recusada."));
            loadOverview();
            hostCallbacks.onTripsChanged?.();
          }
        } catch {}
      };
    });
  }

  function closeModal() {
    const dlg = $("#userAdminModal");
    if (dlg && dlg.open) dlg.close();
  }

  function open(callbacks = {}) {
    hostCallbacks = callbacks || {};
    const dlg = $("#userAdminModal");
    if (!dlg) return;
    if (!dlg.dataset.bound) {
      dlg.dataset.bound = "1";
      $("#btnUserAdminClose")?.addEventListener("click", closeModal);
      dlg.querySelectorAll("[data-uadmin-tab]").forEach(btn => {
        btn.addEventListener("click", () => {
          activeTab = btn.dataset.uadminTab || "mine";
          render();
        });
      });
    }
    if (!dlg.open) dlg.showModal();
    loadOverview();
  }

  window.MyPlanUserAdmin = { open, close: closeModal };
})();
