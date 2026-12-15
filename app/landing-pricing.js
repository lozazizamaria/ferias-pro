/* ==========================================================================
   Ziza — Landing: seção "Planos / Prices" (v119)
   Lê GET /api/billing/public: o que o Super Admin edita aparece aqui na hora.
   Moeda: Português (pt-BR) => Real por padrão; demais idiomas => Dólar.
   O visitante pode trocar a moeda (fica salvo no navegador).
   ========================================================================== */
(function () {
  "use strict";
  const box = document.getElementById("lpPricing");
  if (!box) return;

  const T = (k, fb, vars) => {
    const v = window.MyPlanI18n?.t ? window.MyPlanI18n.t(k, vars || null, fb) : fb;
    const out = v && v !== k ? v : fb;
    return vars ? String(out).replace(/\{(\w+)\}/g, (m, n) => (vars[n] ?? m)) : out;
  };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const CHECK = '<svg class="mp-ico" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
  const STAR = '<svg class="mp-ico" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
  const SPARK = '<svg class="mp-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/></svg>';

  let data = null;
  let interval = "month";

  // Indicação também vale vindo pela landing (?ref=CODIGO)
  try {
    const ref = new URLSearchParams(location.search).get("ref");
    if (ref && /^[A-Za-z0-9]{4,16}$/.test(ref)) localStorage.setItem("myplan-ref", ref.toUpperCase());
  } catch {}

  const lang = () => window.MyPlanI18n?.getLang?.() || document.documentElement.lang || "en-US";
  function currency() {
    try { const c = localStorage.getItem("myplan-currency"); if (c === "BRL" || c === "USD") return c; } catch {}
    return (data?.defaultCurrencyByLang || { "pt-BR": "BRL" })[lang()] || "USD";
  }
  function money(v, cur) {
    try { return new Intl.NumberFormat(lang(), { style: "currency", currency: cur, minimumFractionDigits: 2 }).format(Number(v) || 0); }
    catch { return `${cur} ${Number(v || 0).toFixed(2)}`; }
  }
  const size = mb => mb < 0 ? T("billing.unlimited", "Ilimitado") : (mb >= 1024 ? `${(mb / 1024).toFixed(mb % 1024 ? 1 : 0)} GB` : `${mb} MB`);

  function bullets(p) {
    const L = p.limits;
    const out = [];
    if (p.id === "free") out.push(T("billing.b.allViews", "Todas as visões: Quadro, Timeline, Mapa, Gantt, Checklist e Bizagi"));
    out.push(L.projects < 0 ? T("billing.b.projectsUnl", "Projetos profissionais ilimitados") : T("billing.b.projects", "{n} projetos profissionais", { n: L.projects }));
    out.push(L.personalProjects < 0 ? T("billing.b.personalUnl", "Planejamentos pessoais ilimitados") : T("billing.b.personal", "{n} planejamentos pessoais", { n: L.personalProjects }));
    out.push(T("billing.b.storage", "{size} de armazenamento", { size: size(L.storageMb) }));
    if (Number.isFinite(L.fileMb)) out.push(T("billing.b.file", "Anexos de até {size} por arquivo", { size: size(L.fileMb < 0 ? 2048 : L.fileMb) }));
    out.push(L.collaborators < 0 ? T("billing.b.collabUnl", "Colaboradores ilimitados por projeto") : T("billing.b.collab", "Até {n} colaboradores por projeto", { n: L.collaborators }));
    if (L.aiCreditsMonthly > 0) out.push(p.perSeat ? T("billing.b.aiSeat", "{n} créditos de IA por mês, por usuário", { n: L.aiCreditsMonthly }) : T("billing.b.ai", "{n} créditos de IA por mês", { n: L.aiCreditsMonthly }));
    else if (data.welcomeCredits) out.push(T("billing.b.aiWelcome", "{n} créditos de IA de boas-vindas", { n: data.welcomeCredits }));
    if (p.features.customLogo) out.push(T("billing.b.logo", "Logo próprio nos projetos e PDFs"));
    if (p.features.bizagiSimulation) out.push(T("billing.b.sim", "Simulação de fluxos Bizagi e geração no Gantt"));
    if (p.perSeat) out.push(T("billing.b.team", "Créditos compartilhados pela equipe"));
    return out.concat(p.extraBullets || []);
  }
  const tagline = p => p.tagline || T(`billing.tag.${p.id}`, { free: "Para começar e organizar tudo", plus: "Para quem usa todo dia", pro: "Para profissionais e projetos grandes", team: "Para equipes, esquadrões e agências" }[p.id] || "");

  function seg(attr, items, active, key) {
    const el = box.querySelector(`[${attr}]`);
    el.setAttribute("aria-label", key === "cur" ? T("billing.currency", "Moeda") : T("billing.period", "Período"));
    el.innerHTML = items.map(([v, l]) => `<button type="button" class="${v === active ? "is-active" : ""}" data-${key}="${v}" aria-pressed="${v === active}">${esc(l)}</button>`).join("");
  }

  function render() {
    if (!data) return;
    const cur = currency();
    seg("data-lp-interval", [["month", T("billing.monthly", "Mensal")], ["year", T("billing.yearly", "Anual")]], interval, "int");
    seg("data-lp-currency", [["BRL", "R$ BRL"], ["USD", "US$ USD"]], cur, "cur");

    box.querySelector("[data-lp-plans]").innerHTML = data.plans.map(p => {
      const pr = p.prices[cur];
      const yearly = interval === "year";
      const price = yearly ? pr.year : pr.month;
      const save = pr.month > 0 && pr.year > 0 ? Math.round((1 - pr.year / (pr.month * 12)) * 100) : 0;
      const priceHtml = p.id === "free"
        ? `<div class="lp-price"><strong>${esc(T("billing.free", "Grátis"))}</strong></div>`
        : `<div class="lp-price"><strong>${esc(money(price, cur))}</strong><span>/${esc(yearly ? T("billing.perYear", "ano") : T("billing.perMonth", "mês"))}${p.perSeat ? ` · ${esc(T("billing.perUser", "por usuário"))}` : ""}</span></div>
           ${yearly && save > 0 ? `<div class="lp-price-save">${esc(T("billing.save", "Economize {pct}%", { pct: save }))}</div>` : ""}`;
      const isTrial = data.trial && data.trial.planId === p.id;
      const cta = p.id === "free" ? T("landing.navStart", "Começar Grátis") : (isTrial ? T("billing.trialCta", "Testar {days} dias grátis", { days: data.trial.days }) : T("billing.choose", "Assinar {plan}", { plan: p.name }));
      return `<article class="lp-price-card ${p.highlight ? "is-highlight" : ""}">
        ${p.highlight ? `<span class="lp-price-ribbon">${STAR} ${esc(T("billing.popular", "Mais escolhido"))}</span>` : ""}
        <h3>${esc(p.name)}</h3>
        <p class="lp-price-tag">${esc(tagline(p))}</p>
        ${priceHtml}
        <ul>${bullets(p).map(b => `<li>${CHECK}<span>${esc(b)}</span></li>`).join("")}</ul>
        <a class="lp-btn ${p.highlight ? "lp-btn-primary" : "lp-btn-ghost"}" href="/">${esc(cta)}</a>
      </article>`;
    }).join("");

    const fBox = box.querySelector("[data-lp-founder]");
    const f = data.founder;
    fBox.hidden = !f;
    if (f) {
      const plan = data.plans.find(p => p.id === f.planId);
      fBox.innerHTML = `${STAR}<div><strong>${esc(T("billing.founderTitle", "Oferta de fundador: {plan} vitalício", { plan: plan?.name || f.planId }))}</strong>
        <span>${esc(T("billing.founderBody", "Pague uma vez {price} e use para sempre. Restam {left} de {seats} vagas.", { price: money(f.prices[cur], cur), left: f.seatsLeft, seats: f.seats }))}</span></div>
        <a class="lp-btn lp-btn-primary" href="/">${esc(T("billing.founderCta", "Garantir vaga"))}</a>`;
    }

    const pBox = box.querySelector("[data-lp-packs]");
    pBox.hidden = !data.packs.length;
    pBox.innerHTML = `<h3>${SPARK} ${esc(T("billing.packsTitle", "Créditos de IA avulsos"))}</h3>
      <div class="lp-packs-row">${data.packs.map(k => `<div class="lp-pack"><strong>${k.credits}</strong> <span>${esc(T("billing.credits", "créditos"))}</span><em>${esc(money(k.prices[cur], cur))}</em></div>`).join("")}</div>
      <p>${esc(T("billing.packsNote", "Créditos avulsos não expiram e são usados depois dos créditos mensais do plano."))}</p>`;

    box.querySelector("[data-lp-note]").textContent = [
      T("billing.plansNote", "Cancele quando quiser. O plano gratuito continua com todas as visões do app."),
      data.referral ? T("billing.refLanding", "Indique amigos e ganhe {n} créditos de IA por cadastro.", { n: data.referral.referrerCredits }) : ""
    ].filter(Boolean).join(" ");
  }

  box.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.int) { interval = b.dataset.int; render(); }
    if (b.dataset.cur) { try { localStorage.setItem("myplan-currency", b.dataset.cur); } catch {} render(); }
  });

  async function load() {
    try {
      const r = await fetch("/api/billing/public", { cache: "no-store", credentials: "same-origin" });
      const j = await r.json();
      if (!j.ok) throw new Error();
      data = j;
      render();
    } catch {
      box.querySelector("[data-lp-plans]").innerHTML = `<p class="lp-price-loading">${esc(T("billing.loadErr", "Não foi possível carregar os preços agora."))}</p>`;
    }
  }
  if (window.MyPlanI18n?.onChange) window.MyPlanI18n.onChange(() => render());
  // Atualiza ao voltar para a aba (reflete edições recentes do Super Admin)
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") load(); });
  load();
})();
