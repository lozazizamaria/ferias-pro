/* ==========================================================================
   Ziza — Super Admin: Monetização (v119)
   Editor de planos, preços (BRL/USD), limites, créditos de IA, pacotes,
   teste grátis, indicação, oferta de fundador e concessões manuais.
   Tudo o que é salvo aqui aparece na hora na landing page e no app
   (GET /api/billing/public).
   ========================================================================== */
(function (root) {
  "use strict";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const api = () => root.FeriasApi;
  let data = null;
  let cfg = null;
  let host = null;

  const AI_LABELS = {
    default: "Padrão (ações não listadas)", "transcribe": "Transcrever áudio", "import-calendar": "Importar agenda", "plan-trip": "Planejar viagem",
    "vehicle-specs": "Dados do veículo", "analyze-activity": "Cartão a partir de foto/ingresso", "analyze-tickets": "Ler ingressos",
    "summarize-attachments": "Resumir anexos", "improve-minutes": "Melhorar ata", "audio-to-minutes": "Ata a partir de áudio",
    "generate-slides": "Gerar slides", "travel-journey": "Diário de viagem", "card-presentation": "Apresentação do cartão",
    "report-draft": "Rascunho de relatório", "bizagi": "Bizagi com IA", "mindmap": "Mapa mental com IA", "email-to-card": "E-mail para cartão",
    "project-briefing": "Briefing do projeto", "raid-suggest": "Sugestões RAID", "ask-project": "Perguntar ao projeto",
    "whatsapp-text": "WhatsApp: mensagem de texto", "whatsapp-media": "WhatsApp: áudio, foto ou PDF"
  };

  const money = (v, c) => { try { return new Intl.NumberFormat("pt-BR", { style: "currency", currency: c }).format(v || 0); } catch { return `${c} ${v}`; } };
  const fld = (label, path, val, type = "num", extra = "") => {
    if (type === "bool") return `<label class="bza-chk"><input type="checkbox" data-p="${path}" data-t="bool" ${val ? "checked" : ""} ${extra}> ${esc(label)}</label>`;
    if (type === "text") return `<label class="bza-fld bza-wide"><span>${esc(label)}</span><textarea rows="3" data-p="${path}" data-t="str">${esc(val)}</textarea></label>`;
    if (type === "cur") return `<label class="bza-fld"><span>${esc(label)}</span><select data-p="${path}" data-t="str">${["BRL", "USD"].map(c => `<option ${c === val ? "selected" : ""}>${c}</option>`).join("")}</select></label>`;
    if (type === "plan") return `<label class="bza-fld"><span>${esc(label)}</span><select data-p="${path}" data-t="str">${cfg.plans.map(p => `<option value="${esc(p.id)}" ${p.id === val ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label>`;
    return `<label class="bza-fld"><span>${esc(label)}</span><input type="${type === "num" ? "number" : "text"}" ${type === "num" ? 'step="any"' : ""} data-p="${path}" data-t="${type === "num" ? "num" : "str"}" value="${esc(val)}" ${extra}></label>`;
  };

  function planHtml(p, i) {
    const b = `plans.${i}`;
    return `<details class="bza-card" ${i < 1 ? "" : "open"}>
      <summary><strong>${esc(p.name)}</strong> <code>${esc(p.id)}</code> ${p.active ? '<span class="pill ok">ativo</span>' : '<span class="pill">oculto</span>'} ${p.highlight ? '<span class="pill">destaque</span>' : ""}
        ${p.id !== "free" ? `<button type="button" class="btn ghost small bza-del" data-del-plan="${i}">Remover</button>` : ""}</summary>
      <div class="bza-grid">
        ${fld("Nome exibido", `${b}.name`, p.name, "str")}
        ${fld("Ordem", `${b}.order`, p.order)}
        ${p.id !== "free" ? fld("Plano ativo (visível)", `${b}.active`, p.active, "bool") : ""}
        ${fld("Destacar como “Mais escolhido”", `${b}.highlight`, p.highlight, "bool")}
        ${fld("Cobrança por usuário (equipe)", `${b}.perSeat`, p.perSeat, "bool")}
        ${p.perSeat ? fld("Mínimo de usuários", `${b}.minSeats`, p.minSeats) : ""}
      </div>
      ${p.id !== "free" ? `<h5>Preços</h5><div class="bza-grid">
        ${fld("R$ mensal", `${b}.prices.BRL.month`, p.prices.BRL.month)}
        ${fld("R$ anual (total)", `${b}.prices.BRL.year`, p.prices.BRL.year)}
        ${fld("US$ mensal", `${b}.prices.USD.month`, p.prices.USD.month)}
        ${fld("US$ anual (total)", `${b}.prices.USD.year`, p.prices.USD.year)}
      </div>` : ""}
      <h5>Limites <small class="muted">(-1 = ilimitado)</small></h5><div class="bza-grid">
        ${fld("Projetos profissionais", `${b}.limits.projects`, p.limits.projects)}
        ${fld("Planejamentos pessoais", `${b}.limits.personalProjects`, p.limits.personalProjects)}
        ${fld("Armazenamento (MB)", `${b}.limits.storageMb`, p.limits.storageMb)}
        ${fld("Tamanho máximo por arquivo (MB)", `${b}.limits.fileMb`, p.limits.fileMb ?? 10)}
        ${fld("Colaboradores por projeto", `${b}.limits.collaborators`, p.limits.collaborators)}
        ${fld(p.perSeat ? "Créditos de IA/mês por usuário" : "Créditos de IA por mês", `${b}.limits.aiCreditsMonthly`, p.limits.aiCreditsMonthly)}
      </div>
      <h5>Recursos</h5><div class="bza-grid">
        ${fld("Logo próprio", `${b}.features.customLogo`, p.features.customLogo, "bool")}
        ${fld("Simulação Bizagi + gerar no Gantt", `${b}.features.bizagiSimulation`, p.features.bizagiSimulation, "bool")}
        ${fld("Chave própria do Gemini sem gastar créditos", `${b}.features.byok`, p.features.byok, "bool")}
        ${fld("Assistente no WhatsApp (Chip QR)", `${b}.features.whatsappChip`, p.features.whatsappChip, "bool")}
      </div>
      <div class="bza-grid">
        ${fld("Frase do plano (vazio = texto padrão traduzido)", `${b}.tagline`, p.tagline, "str")}
        ${fld("Itens extras na lista (um por linha, exibidos como escritos)", `${b}.extraBullets`, p.extraBullets, "text")}
      </div>
    </details>`;
  }

  function statsHtml() {
    const s = data.stats;
    const box = (l, v) => `<div class="bza-stat"><span>${esc(l)}</span><strong>${esc(v)}</strong></div>`;
    return `<div class="bza-stats">
      ${box("Usuários", s.users)}
      ${box("Por plano", Object.entries(s.byPlan).map(([k, v]) => `${k}: ${v}`).join(" · ") || "—")}
      ${box("Receita recorrente (MRR)", `${money(s.mrr.BRL, "BRL")} · ${money(s.mrr.USD, "USD")}`)}
      ${box("Vendas 30 dias", `${money(s.revenue30d.BRL, "BRL")} · ${money(s.revenue30d.USD, "USD")} (${s.payments30d})`)}
      ${box("Créditos de IA usados (30 dias)", s.creditsUsed30d)}
      ${box("Indicações", s.referrals)}
    </div>
    ${aiCostHtml()}
    <p class="muted small">Gateway: ${data.gatewayConfigured ? "<strong>configurado</strong>" : "<strong>não configurado</strong>"} · Checkout: ${cfg.simulatedCheckout ? "<strong>simulado (teste)</strong>" : "real"}.
      Valores de pagamentos simulados entram nas estatísticas para você testar o fluxo.</p>`;
  }

  /* v150: custo real da IA × receita */
  function aiCostHtml() {
    const c = data.stats.aiCost;
    if (!c) return "";
    const box = (l, v, hint) => `<div class="bza-stat"><span>${esc(l)}</span><strong>${esc(v)}</strong>${hint ? `<small class="muted">${esc(hint)}</small>` : ""}</div>`;
    const rev = data.stats.revenue30d.BRL + data.stats.revenue30d.USD * (c.usdBrl || 5.5);
    const margin = rev - c.cost30dBrl;
    const rows = Object.entries(c.byAction || {}).sort((a, b) => b[1].costBrl - a[1].costBrl);
    const sm = c.systemMonth || {};
    return `<details class="bza-card" open>
      <summary><strong>Custo real da IA × receita</strong> <span class="muted small">últimos 30 dias</span></summary>
      <div class="bza-stats">
        ${box("Custo do Gemini (30 dias)", money(c.cost30dBrl, "BRL"), "pago à Google pelas ações cobradas")}
        ${box("Receita (30 dias)", money(rev, "BRL"), "BRL + USD convertido")}
        ${box("Margem bruta", money(margin, "BRL"), rev > 0 ? `${Math.round((margin / rev) * 100)}% da receita` : "")}
        ${box("Chave do sistema neste mês", `${sm.calls || 0} chamadas · ${money(sm.costBrl || 0, "BRL")}`, `entrada ${(sm.in || 0).toLocaleString("pt-BR")} · saída ${(sm.out || 0).toLocaleString("pt-BR")} · raciocínio ${(sm.think || 0).toLocaleString("pt-BR")} tokens`)}
      </div>
      ${rows.length ? `<div class="table-wrap"><table class="bza-table"><thead><tr><th>Ação</th><th>Usos</th><th>Créditos</th><th>Custo real</th><th>Custo por uso</th></tr></thead><tbody>
        ${rows.map(([k, v]) => `<tr><td>${esc(AI_LABELS[k] || k)}</td><td>${v.calls}</td><td>${v.credits}</td><td>${money(v.costBrl, "BRL")}</td><td>${money(v.calls ? v.costBrl / v.calls : 0, "BRL")}</td></tr>`).join("")}
      </tbody></table></div>` : `<p class="muted small">Ainda não há uso de IA cobrado nos últimos 30 dias.</p>`}
      ${(c.topUsers || []).length ? `<h4>Quem mais usa IA</h4><div class="table-wrap"><table class="bza-table"><thead><tr><th>Usuário</th><th>Plano</th><th>Usos</th><th>Créditos</th><th>Custo real</th></tr></thead><tbody>
        ${c.topUsers.map(u => `<tr><td>${esc(u.name || u.email || u.userId)}<br><small class="muted">${esc(u.email)}</small></td><td>${esc(u.planId)}</td><td>${u.calls}</td><td>${u.credits}</td><td>${money(u.costBrl, "BRL")}</td></tr>`).join("")}
      </tbody></table></div>` : ""}
    </details>`;
  }

  function render() {
    if (!host) return;
    const usage = Object.entries(data.stats.usageByAction30d).sort((a, b) => b[1] - a[1]);
    host.innerHTML = `
      <div class="bza">
        <div class="bza-top">
          <div><h3>Monetização: planos, créditos e limites</h3>
            <p class="muted small">Tudo o que você salvar aqui atualiza na hora a página de preços da landing page e a tela de planos do app.</p></div>
          <div class="bza-actions">
            <button type="button" class="btn ghost small" data-bza="preview">Ver como o usuário vê</button>
            <a class="btn ghost small" href="/como-usar.html#planos" target="_blank" rel="noopener">Abrir landing (Planos)</a>
          </div>
        </div>
        ${statsHtml()}
        <form class="bza-form" onsubmit="return false">
          <section><h4>Geral</h4><div class="bza-grid">
            ${fld("Checkout simulado (modo de teste, sem gateway)", "simulatedCheckout", cfg.simulatedCheckout, "bool")}
            ${fld("Super Admin sem limites e sem cobrança", "exemptSuperAdmin", cfg.exemptSuperAdmin, "bool")}
            ${fld("Créditos de boas-vindas (novas contas)", "welcomeCredits", cfg.welcomeCredits)}
            ${fld("Aviso de armazenamento em (%)", "storageWarnPct", cfg.storageWarnPct)}
            ${fld("Alerta de armazenamento em (%)", "storageAlertPct", cfg.storageAlertPct)}
            ${fld("Moeda padrão para Português (pt-BR)", "defaultCurrencyByLang.pt-BR", cfg.defaultCurrencyByLang["pt-BR"] || "BRL", "cur")}
          </div><p class="muted small">Os demais idiomas usam dólar (USD) por padrão. O usuário sempre pode trocar a moeda na tela de preços.</p></section>

          <section><div class="bza-sec-head"><h4>Planos</h4><button type="button" class="btn ghost small" data-bza="add-plan">+ Novo plano</button></div>
            ${cfg.plans.map(planHtml).join("")}</section>

          <section><div class="bza-sec-head"><h4>Pacotes avulsos de créditos</h4><button type="button" class="btn ghost small" data-bza="add-pack">+ Novo pacote</button></div>
            ${cfg.packs.map((k, i) => `<div class="bza-grid bza-row">
              ${fld("Créditos", `packs.${i}.credits`, k.credits)}
              ${fld("Preço R$", `packs.${i}.prices.BRL`, k.prices.BRL)}
              ${fld("Preço US$", `packs.${i}.prices.USD`, k.prices.USD)}
              ${fld("Ativo", `packs.${i}.active`, k.active, "bool")}
              <button type="button" class="btn ghost small bza-del" data-del-pack="${i}">Remover</button></div>`).join("")}</section>

          <section><h4>Cobrança pelo uso real da IA</h4>
            <p class="muted small">Cada ação cobra o seu custo mínimo (abaixo) ou o uso real, o que for maior: créditos = custo real em R$ ÷ "custo coberto por crédito". Atualize os preços quando a Google mudar a tabela do Gemini.</p>
            <div class="bza-grid">
              ${fld("Cobrar pelo uso real", "metering.enabled", cfg.metering?.enabled !== false, "bool")}
              ${fld("Cotação do dólar (R$)", "metering.usdBrl", cfg.metering?.usdBrl ?? 5.5)}
              ${fld("Gemini: entrada (US$ por 1M tokens)", "metering.inputUsdPerM", cfg.metering?.inputUsdPerM ?? 1.5)}
              ${fld("Gemini: saída + raciocínio (US$ por 1M tokens)", "metering.outputUsdPerM", cfg.metering?.outputUsdPerM ?? 7.5)}
              ${fld("Custo coberto por crédito (R$)", "metering.creditCostBrl", cfg.metering?.creditCostBrl ?? 0.005)}
            </div></section>

          <section><h4>Custo mínimo de cada ação de IA (em créditos)</h4>
            <p class="muted small">Cobrado só quando a IA responde com sucesso. Use 0 para deixar uma ação gratuita.</p>
            <div class="bza-grid">${Object.keys(cfg.aiCosts).map(k => fld(AI_LABELS[k] || k, `aiCosts.${k}`, cfg.aiCosts[k])).join("")}</div></section>

          <section><h4>Teste grátis</h4><div class="bza-grid">
            ${fld("Ativo", "trial.enabled", cfg.trial.enabled, "bool")}
            ${fld("Plano do teste", "trial.planId", cfg.trial.planId, "plan")}
            ${fld("Dias", "trial.days", cfg.trial.days)}
            ${fld("Créditos de IA durante o teste", "trial.credits", cfg.trial.credits)}
          </div></section>

          <section><h4>Indicação</h4><div class="bza-grid">
            ${fld("Ativo", "referral.enabled", cfg.referral.enabled, "bool")}
            ${fld("Créditos para quem indica", "referral.referrerCredits", cfg.referral.referrerCredits)}
            ${fld("Créditos para quem é indicado", "referral.referredCredits", cfg.referral.referredCredits)}
            ${fld("Máx. de recompensas por mês (quem indica)", "referral.maxPerMonth", cfg.referral.maxPerMonth)}
            ${fld("Só liberar após o 1º pagamento do indicado", "referral.requirePayment", cfg.referral.requirePayment !== false, "bool")}
          </div></section>

          <section><h4>Oferta de fundador (vitalício)</h4><div class="bza-grid">
            ${fld("Ativa", "founder.enabled", cfg.founder.enabled, "bool")}
            ${fld("Plano liberado", "founder.planId", cfg.founder.planId, "plan")}
            ${fld("Vagas", "founder.seats", cfg.founder.seats)}
            ${fld("Vendidas", "founder.sold", cfg.founder.sold)}
            ${fld("Preço R$ (pagamento único)", "founder.prices.BRL", cfg.founder.prices.BRL)}
            ${fld("Preço US$ (pagamento único)", "founder.prices.USD", cfg.founder.prices.USD)}
          </div></section>

          <div class="bza-save">
            <button type="button" class="btn primary" data-bza="save">Salvar e publicar</button>
            <button type="button" class="btn ghost" data-bza="reset">Restaurar valores padrão</button>
            <span class="muted small" data-bza-msg></span>
          </div>
        </form>

        <section><h4>Conceder créditos ou plano a um usuário</h4>
          <div class="bza-grid">
            <label class="bza-fld"><span>E-mail do usuário</span><input type="email" data-g="email"></label>
            <label class="bza-fld"><span>Créditos (+/-)</span><input type="number" data-g="credits" value="0"></label>
            <label class="bza-fld"><span>Plano (opcional)</span><select data-g="planId"><option value="">— manter —</option>${cfg.plans.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select></label>
            <label class="bza-fld"><span>Duração em dias (0 = vitalício)</span><input type="number" data-g="days" value="30"></label>
          </div>
          <button type="button" class="btn ghost small" data-bza="grant">Conceder</button> <span class="muted small" data-bza-gmsg></span>
        </section>

        <section><h4>Uso de IA nos últimos 30 dias</h4>
          ${usage.length ? `<div class="table-scroll"><table class="bza-table"><thead><tr><th>Ação</th><th>Créditos</th></tr></thead><tbody>${usage.map(([k, v]) => `<tr><td>${esc(AI_LABELS[k] || k)}</td><td>${v}</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted small">Nenhum uso registrado ainda.</p>'}
        </section>

        <section><h4>Contas</h4><div class="table-scroll"><table class="bza-table"><thead><tr><th>Usuário</th><th>Plano</th><th>Válido até</th><th>Créditos</th><th>Armazenamento</th></tr></thead><tbody>
          ${data.accounts.map(a => `<tr><td>${esc(a.name)}<br><small class="muted">${esc(a.email)}</small></td><td>${esc(a.planId)}${a.simulated ? ' <small class="muted">(simulado)</small>' : ""}${a.lifetime ? ' <small class="muted">(vitalício)</small>' : ""}</td><td>${a.periodEnd ? new Date(a.periodEnd).toLocaleDateString("pt-BR") : "—"}</td><td>${a.balance}</td><td>${a.storageMb} MB</td></tr>`).join("")}
        </tbody></table></div></section>

        <section><h4>Pagamentos recentes</h4>
          ${data.recentPayments.length ? `<div class="table-scroll"><table class="bza-table"><thead><tr><th>Data</th><th>Tipo</th><th>Item</th><th>Valor</th><th>Modo</th></tr></thead><tbody>${data.recentPayments.map(p => `<tr><td>${new Date(p.ts).toLocaleString("pt-BR")}</td><td>${esc(p.kind)}</td><td>${esc(p.planId || p.packId)}${p.interval ? ` · ${esc(p.interval)}` : ""}</td><td>${money(p.amount, p.currency)}</td><td>${esc(p.mode)}</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted small">Nenhum pagamento ainda.</p>'}
        </section>
      </div>`;
    bind();
  }

  function setPath(obj, path, val) {
    const parts = path.split(".");
    let o = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      const k = /^\d+$/.test(parts[i]) ? Number(parts[i]) : parts[i];
      if (o[k] == null) o[k] = {};
      o = o[k];
    }
    o[parts[parts.length - 1]] = val;
  }
  function collect() {
    const next = JSON.parse(JSON.stringify(cfg));
    host.querySelectorAll("[data-p]").forEach(el => {
      const t = el.dataset.t;
      const v = t === "bool" ? el.checked : t === "num" ? Number(el.value) : el.value;
      // "defaultCurrencyByLang.pt-BR" tem ponto só no nível 1
      if (el.dataset.p.startsWith("defaultCurrencyByLang.")) next.defaultCurrencyByLang[el.dataset.p.slice(22)] = v;
      else setPath(next, el.dataset.p, v);
    });
    return next;
  }
  const msg = (sel, m) => { const el = host.querySelector(sel); if (el) el.textContent = m; };

  function bind() {
    host.querySelectorAll("[data-bza]").forEach(el => {
      el.onclick = async () => {
        const act = el.dataset.bza;
        if (act === "preview") return root.MyPlanBilling?.open();
        if (act === "add-plan") {
          cfg = collect();
          const id = (root.prompt("Identificador do novo plano (letras minúsculas, ex.: business):") || "").toLowerCase().replace(/[^a-z0-9_-]/g, "");
          if (!id || cfg.plans.some(p => p.id === id)) return;
          const base = JSON.parse(JSON.stringify(cfg.plans.find(p => p.id === "plus") || cfg.plans[cfg.plans.length - 1]));
          cfg.plans.push({ ...base, id, name: id.charAt(0).toUpperCase() + id.slice(1), order: cfg.plans.length + 1, highlight: false, active: false });
          return render();
        }
        if (act === "add-pack") {
          cfg = collect();
          cfg.packs.push({ id: `p${Date.now().toString(36)}`, credits: 500, active: true, prices: { BRL: 39.9, USD: 9.99 } });
          return render();
        }
        if (act === "save" || act === "reset") {
          if (act === "reset" && !root.confirm("Restaurar todos os planos, preços e limites para os valores padrão?")) return;
          el.disabled = true;
          try {
            const r = await api().adminSaveBilling(act === "reset" ? null : collect(), act === "reset");
            if (!r.ok) throw new Error(r.error || "Falha ao salvar.");
            cfg = r.config;
            data.config = r.config;
            render();
            msg("[data-bza-msg]", "Salvo e publicado na landing page e no app.");
          } catch (err) { msg("[data-bza-msg]", err.message); el.disabled = false; }
          return;
        }
        if (act === "grant") {
          const g = k => host.querySelector(`[data-g="${k}"]`).value;
          const r = await api().adminBillingGrant({ email: g("email"), credits: Number(g("credits")) || 0, planId: g("planId"), days: Number(g("days")) });
          msg("[data-bza-gmsg]", r.ok ? "Concedido." : (r.error || "Falha."));
          if (r.ok) load(host);
        }
      };
    });
    host.querySelectorAll("[data-del-plan]").forEach(el => {
      el.onclick = e => { e.preventDefault(); cfg = collect(); cfg.plans.splice(Number(el.dataset.delPlan), 1); render(); };
    });
    host.querySelectorAll("[data-del-pack]").forEach(el => {
      el.onclick = () => { cfg = collect(); cfg.packs.splice(Number(el.dataset.delPack), 1); render(); };
    });
  }

  async function load(box) {
    host = box;
    box.innerHTML = '<p class="muted">Carregando monetização...</p>';
    try {
      data = await api().adminBilling();
      if (!data.ok) throw new Error(data.error || "Falha ao carregar.");
      cfg = data.config;
      render();
    } catch (err) {
      box.innerHTML = `<div class="auth-error">${esc(err.message)}</div>`;
    }
  }

  root.MyPlanBillingAdmin = { load };
})(window);
