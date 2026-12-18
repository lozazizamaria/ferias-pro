/* ============================================================================
   Ziza — Cartões Relacionados (Vínculo Bidirecional + Navegação Rápida) (v89)
   Compartilhado entre Modo Profissional (#proCardModal / Kanban Pro)
   e Modo Pessoal (#modal / Quadros Pessoais). UMD: Browser + Node.js.
   ============================================================================ */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.MyPlanCardRelations = api;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";

  const esc = (s) => (typeof window !== "undefined" && window.MyPlanUtils?.esc)
    ? window.MyPlanUtils.esc(s)
    : String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

  const ico = (name, sz = 14) => {
    if (typeof window !== "undefined" && window.MyPlanIcons?.icon) {
      return window.MyPlanIcons.icon(name, sz);
    }
    const paths = {
      link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
      arrowUpRight: '<line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/>',
      plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
      x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
      search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>'
    };
    return `<svg class="mp-ico" viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.link}</svg>`;
  };

  function normText(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  }

  function fmtShortDate(iso) {
    const s = String(iso || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "";
    const [, m, d] = s.split("-");
    return `${d}/${m}`;
  }

  /* ---------- Funções Puras de Sincronização Bidirecional ---------- */
  function normalizeRelatedIds(ids, selfId = "") {
    const self = String(selfId || "").trim();
    const out = [];
    const seen = new Set();
    (Array.isArray(ids) ? ids : []).forEach(raw => {
      const id = String(raw || "").trim();
      if (!id || (self && id === self) || seen.has(id)) return;
      seen.add(id);
      out.push(id);
    });
    return out;
  }

  function syncBidirectionalLinks(allActivities, cardId, prevIds, nextIds) {
    const cid = String(cardId || "").trim();
    if (!cid || !Array.isArray(allActivities)) return { touchedIds: [], touchedActivities: [] };
    const prevSet = new Set(normalizeRelatedIds(prevIds, cid));
    const nextList = normalizeRelatedIds(nextIds, cid);
    const nextSet = new Set(nextList);

    const byId = new Map();
    allActivities.forEach(a => {
      if (a && a.id) byId.set(String(a.id), a);
    });

    const selfCard = byId.get(cid);
    if (selfCard) {
      selfCard.relatedCardIds = nextList;
    }

    const touchedIds = [];
    const touchedActivities = [];

    // Adicionados ou mantidos: garante cid presente no cartão destino
    nextList.forEach(targetId => {
      const tgt = byId.get(targetId);
      if (!tgt) return;
      const cur = normalizeRelatedIds(tgt.relatedCardIds, targetId);
      if (!cur.includes(cid)) {
        tgt.relatedCardIds = [...cur, cid];
        touchedIds.push(targetId);
        touchedActivities.push(tgt);
      }
    });

    // Removidos em relação ao estado anterior: remove cid do cartão destino
    prevSet.forEach(oldTargetId => {
      if (nextSet.has(oldTargetId)) return;
      const tgt = byId.get(oldTargetId);
      if (!tgt) return;
      const cur = normalizeRelatedIds(tgt.relatedCardIds, oldTargetId);
      if (cur.includes(cid)) {
        tgt.relatedCardIds = cur.filter(x => x !== cid);
        touchedIds.push(oldTargetId);
        touchedActivities.push(tgt);
      }
    });

    return { touchedIds, touchedActivities };
  }

  function removeCardFromAllRelations(allActivities, deletedId) {
    const del = String(deletedId || "").trim();
    if (!del || !Array.isArray(allActivities)) return { touchedIds: [], touchedActivities: [] };
    const touchedIds = [];
    const touchedActivities = [];
    allActivities.forEach(a => {
      if (!a || !a.id || String(a.id) === del || !Array.isArray(a.relatedCardIds)) return;
      const beforeLen = a.relatedCardIds.length;
      const filtered = normalizeRelatedIds(a.relatedCardIds, a.id).filter(x => x !== del);
      if (filtered.length !== beforeLen || a.relatedCardIds.includes(del)) {
        a.relatedCardIds = filtered;
        touchedIds.push(String(a.id));
        touchedActivities.push(a);
      }
    });
    return { touchedIds, touchedActivities };
  }

  function resolveRelatedCards(card, allActivities) {
    if (!card || !Array.isArray(card.relatedCardIds) || !card.relatedCardIds.length) return [];
    const byId = new Map();
    (Array.isArray(allActivities) ? allActivities : []).forEach(a => {
      if (a && a.id) byId.set(String(a.id), a);
    });
    const out = [];
    normalizeRelatedIds(card.relatedCardIds, card.id).forEach(id => {
      const target = byId.get(id);
      if (target) out.push(target);
    });
    return out;
  }

  function getRelatedSearchText(card, allActivities) {
    return resolveRelatedCards(card, allActivities)
      .map(c => `${c.name || ""} ${c.type || ""}`)
      .join(" ");
  }

  /* ---------- Popover Rápido no Quadro Kanban ---------- */
  let activePopEl = null;

  function closeBoardPopover() {
    if (activePopEl) {
      activePopEl.remove();
      activePopEl = null;
    }
  }

  function openBoardPopover(anchorEl, relatedCards, onOpenCard) {
    if (typeof document === "undefined" || !anchorEl || !Array.isArray(relatedCards) || !relatedCards.length) return;
    closeBoardPopover();
    const pop = document.createElement("div");
    pop.className = "crel-board-pop";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", "Cartões relacionados");
    pop.innerHTML = `
      <div class="crel-pop-head">
        <span>${ico("link", 13)} Cartões relacionados (${relatedCards.length})</span>
        <button type="button" class="icon-btn crel-pop-close" aria-label="Fechar">${ico("x", 13)}</button>
      </div>
      <div class="crel-pop-list">
        ${relatedCards.map(c => {
          const dt = fmtShortDate(c.start);
          const meta = [c.columnTitle || c.type || "", dt].filter(Boolean).join(" · ");
          return `<button type="button" class="crel-pop-item" data-crel-pop-id="${esc(c.id)}">
            <span class="crel-pop-main">
              <strong>${esc(c.name || "Sem título")}</strong>
              ${meta ? `<small>${esc(meta)}</small>` : ""}
            </span>
            <span class="crel-pop-ico" aria-hidden="true">${ico("arrowUpRight", 13)}</span>
          </button>`;
        }).join("")}
      </div>
    `;
    document.body.appendChild(pop);
    activePopEl = pop;

    const r = anchorEl.getBoundingClientRect();
    const popW = Math.min(300, window.innerWidth - 16);
    pop.style.width = `${popW}px`;
    const left = Math.max(8, Math.min(window.innerWidth - popW - 8, r.left));
    const spaceBelow = window.innerHeight - r.bottom;
    if (spaceBelow >= 180 || spaceBelow >= r.top) {
      pop.style.top = `${Math.min(window.innerHeight - 160, r.bottom + 6)}px`;
    } else {
      pop.style.top = `${Math.max(8, r.top - pop.offsetHeight - 6)}px`;
    }
    pop.style.left = `${left}px`;

    pop.querySelector(".crel-pop-close")?.addEventListener("click", e => {
      e.stopPropagation();
      closeBoardPopover();
    });
    pop.querySelectorAll("[data-crel-pop-id]").forEach(btn => {
      btn.addEventListener("click", e => {
        e.stopPropagation();
        const tid = btn.dataset.crelPopId;
        closeBoardPopover();
        if (tid && typeof onOpenCard === "function") onOpenCard(tid);
      });
    });

    const onOutside = (ev) => {
      if (!pop.contains(ev.target) && ev.target !== anchorEl && !anchorEl.contains(ev.target) && !window.MyPlanDateRange?.owns?.(ev.target)) {
        closeBoardPopover();
        document.removeEventListener("mousedown", onOutside, true);
        document.removeEventListener("keydown", onEsc, true);
      }
    };
    const onEsc = (ev) => {
      if (ev.key === "Escape") {
        closeBoardPopover();
        document.removeEventListener("mousedown", onOutside, true);
        document.removeEventListener("keydown", onEsc, true);
      }
    };
    setTimeout(() => {
      document.addEventListener("mousedown", onOutside, true);
      document.addEventListener("keydown", onEsc, true);
    }, 0);
  }

  /* ---------- Controlador de UI dentro dos Modais ---------- */
  function createController({ hostId, getCurrentCardId, getCandidateCards, onOpenCard, onChange, onMerge }) {
    let relatedIds = [];
    let query = "";
    let dropdownOpen = false;

    function getHost() {
      return typeof document !== "undefined" ? document.getElementById(hostId) : null;
    }

    function getCandidates() {
      const curId = typeof getCurrentCardId === "function" ? String(getCurrentCardId() || "") : "";
      const raw = typeof getCandidateCards === "function" ? getCandidateCards() : [];
      const seen = new Set();
      return (Array.isArray(raw) ? raw : []).filter(c => {
        if (!c || !c.id) return false;
        const cid = String(c.id);
        if (cid === curId || seen.has(cid)) return false;
        seen.add(cid);
        return true;
      });
    }

    function setRelatedIds(ids) {
      const curId = typeof getCurrentCardId === "function" ? String(getCurrentCardId() || "") : "";
      relatedIds = normalizeRelatedIds(ids, curId);
      query = "";
      dropdownOpen = false;
      render();
    }

    function getRelatedIds() {
      const curId = typeof getCurrentCardId === "function" ? String(getCurrentCardId() || "") : "";
      return normalizeRelatedIds(relatedIds, curId);
    }

    function notifyChange() {
      if (typeof onChange === "function") onChange(getRelatedIds());
    }

    function addRelation(targetId) {
      const tid = String(targetId || "").trim();
      const curId = typeof getCurrentCardId === "function" ? String(getCurrentCardId() || "") : "";
      if (!tid || tid === curId || relatedIds.includes(tid)) return;
      relatedIds = [...relatedIds, tid];
      query = "";
      dropdownOpen = false;
      render();
      notifyChange();
    }

    function removeRelation(targetId) {
      const tid = String(targetId || "").trim();
      if (!relatedIds.includes(tid)) return;
      relatedIds = relatedIds.filter(x => x !== tid);
      render();
      notifyChange();
    }

    function renderDropdown(host, candidates) {
      const dd = host.querySelector(".crel-dropdown");
      if (!dd) return;
      if (!dropdownOpen) {
        dd.hidden = true;
        dd.innerHTML = "";
        return;
      }
      const qn = normText(query);
      const selectedSet = new Set(relatedIds);
      const available = candidates.filter(c => {
        if (selectedSet.has(String(c.id))) return false;
        if (!qn) return true;
        const hay = normText([
          c.name, c.type, c.columnTitle, c.client, c.assignee, c.location,
          c.tripName, c.start, ...(Array.isArray(c.tags) ? c.tags : [])
        ].join(" "));
        return hay.includes(qn);
      });

      if (!available.length) {
        dd.innerHTML = `<div class="crel-empty">${qn ? "Nenhum cartão encontrado para este termo." : "Nenhum outro cartão disponível para vincular."}</div>`;
        dd.hidden = false;
        return;
      }

      dd.innerHTML = available.slice(0, 24).map(c => {
        const dt = fmtShortDate(c.start);
        const meta = [c.columnTitle || c.type || "", dt, c.tripName || ""].filter(Boolean).join(" · ");
        return `<button type="button" class="crel-option" data-crel-pick="${esc(c.id)}">
          <span class="crel-opt-body">
            <strong>${esc(c.name || "Sem título")}</strong>
            ${meta ? `<small>${esc(meta)}</small>` : ""}
          </span>
          <span class="crel-opt-add">${ico("plus", 13)} Vincular</span>
        </button>`;
      }).join("");
      dd.hidden = false;

      dd.querySelectorAll("[data-crel-pick]").forEach(btn => {
        btn.onmousedown = e => {
          e.preventDefault(); // evita perder foco/blur antes do clique ou toque
        };
        btn.onclick = e => {
          e.preventDefault();
          addRelation(btn.dataset.crelPick);
        };
      });
    }

    function render() {
      const host = getHost();
      if (!host) return;
      const candidates = getCandidates();
      const byId = new Map(candidates.map(c => [String(c.id), c]));
      const linked = relatedIds.map(id => byId.get(id)).filter(Boolean);

      host.innerHTML = `
        <div class="crel-head">
          <span class="pro-side-title" style="margin:0">${ico("link", 14)} Cartões Relacionados</span>
          <span class="pill crel-count-pill">${linked.length}</span>
          ${typeof onMerge === "function" ? `<button type="button" class="btn ghost small crel-merge-btn" data-crel-merge title="Unificar cartões vinculados (ou desfazer uma unificação)">Unificar</button>` : ""}
        </div>
        <div class="crel-search-wrap">
          <span class="crel-search-ico" aria-hidden="true">${ico("search", 13)}</span>
          <input type="search" class="crel-search-input" placeholder="Buscar cartão para atrelar..." value="${esc(query)}" autocomplete="off" aria-label="Buscar cartão para atrelar">
          <div class="crel-dropdown" hidden role="listbox"></div>
        </div>
        <div class="crel-list">
          ${linked.length
            ? linked.map(c => {
                const dt = fmtShortDate(c.start);
                const meta = [c.columnTitle || c.type || "", dt].filter(Boolean).join(" · ");
                return `<div class="crel-item">
                  <button type="button" class="crel-open-btn" data-crel-open="${esc(c.id)}" title="Abrir cartão relacionado: ${esc(c.name || "Sem título")}">
                    <span class="crel-item-text">
                      <strong>${esc(c.name || "Sem título")}</strong>
                      ${meta ? `<small>${esc(meta)}</small>` : ""}
                    </span>
                    <span class="crel-open-ico" aria-hidden="true">${ico("arrowUpRight", 13)}</span>
                  </button>
                  <button type="button" class="icon-btn crel-unlink-btn" data-crel-del="${esc(c.id)}" title="Desvincular cartão" aria-label="Desvincular ${esc(c.name || "cartão")}">${ico("x", 13)}</button>
                </div>`;
              }).join("")
            : `<div class="muted small crel-hint">Nenhum cartão atrelado. Pesquise acima para vincular um ou mais cartões.</div>`}
        </div>
      `;

      host.querySelector("[data-crel-merge]")?.addEventListener("click", () => {
        const id = getCurrentCardId();
        if (id && typeof onMerge === "function") onMerge(String(id));
      });

      const inp = host.querySelector(".crel-search-input");
      if (inp) {
        inp.onfocus = () => {
          dropdownOpen = true;
          renderDropdown(host, candidates);
        };
        inp.oninput = () => {
          query = inp.value || "";
          dropdownOpen = true;
          renderDropdown(host, candidates);
        };
        inp.onkeydown = e => {
          if (e.key === "Escape" && dropdownOpen) {
            e.preventDefault();
            e.stopPropagation();
            dropdownOpen = false;
            renderDropdown(host, candidates);
          } else if (e.key === "Enter") {
            const firstOpt = host.querySelector("[data-crel-pick]");
            if (dropdownOpen && firstOpt) {
              e.preventDefault();
              addRelation(firstOpt.dataset.crelPick);
            }
          }
        };
        inp.onblur = () => {
          setTimeout(() => {
            dropdownOpen = false;
            const curHost = getHost();
            if (curHost) {
              const dd = curHost.querySelector(".crel-dropdown");
              if (dd) dd.hidden = true;
            }
          }, 140);
        };
      }

      host.querySelectorAll("[data-crel-open]").forEach(btn => {
        btn.onclick = () => {
          const tid = btn.dataset.crelOpen;
          if (tid && typeof onOpenCard === "function") onOpenCard(tid);
        };
      });
      host.querySelectorAll("[data-crel-del]").forEach(btn => {
        btn.onclick = () => removeRelation(btn.dataset.crelDel);
      });

      if (dropdownOpen) renderDropdown(host, candidates);
    }

    return {
      setRelatedIds,
      getRelatedIds,
      render
    };
  }

  return {
    normalizeRelatedIds,
    syncBidirectionalLinks,
    removeCardFromAllRelations,
    resolveRelatedCards,
    getRelatedSearchText,
    openBoardPopover,
    closeBoardPopover,
    createController
  };
});
