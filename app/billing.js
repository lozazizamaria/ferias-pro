/* ==========================================================================
   Ziza — Planos, Créditos de IA & Paywall (v119)
   - Intercepta respostas HTTP 402 (`paywall`) de qualquer chamada /api/ e abre
     o pop-up de upgrade. Se o usuário assinar/comprar, a MESMA requisição é
     reenviada automaticamente (o conteúdo preparado não se perde).
   - Tela "Planos e créditos": planos, pacotes, minha assinatura, indicação.
   - Checkout SIMULADO enquanto o gateway real não estiver configurado.
   ========================================================================== */
(function (root) {
  "use strict";
  const doc = root.document;
  if (!doc) return;

  const T = (k, fb, vars) => {
    const v = root.MyPlanI18n?.t ? root.MyPlanI18n.t(k, vars || null, fb) : fb;
    const out = v && v !== k ? v : fb;
    return vars ? String(out).replace(/\{(\w+)\}/g, (m, n) => (vars[n] ?? m)) : out;
  };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const SVG = (inner, sz = 16) => `<svg class="mp-ico" viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  const ICO = {
    spark: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
    close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    box: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    disk: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/><path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3"/>',
    folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
    card: '<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>',
    pix: '<path d="M12 3 3 12l9 9 9-9z"/><path d="m8 12 4-4 4 4-4 4z"/>',
    flask: '<path d="M9 3h6"/><path d="M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V3"/><path d="M7 15h10"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    back: '<path d="m15 18-6-6 6-6"/>'
  };

  const state = { pricing: null, me: null, loadingPricing: null, interval: "month", seats: 2 };
  const api = () => root.FeriasApi;

  /* ---------- Indicação: ?ref=CODIGO fica guardado até o cadastro ---------- */
  try {
    const ref = new URLSearchParams(root.location.search).get("ref");
    if (ref && /^[A-Za-z0-9]{4,16}$/.test(ref)) root.localStorage.setItem("myplan-ref", ref.toUpperCase());
  } catch {}

  /* ---------- Moeda: pt-BR => BRL por padrão; resto do mundo => USD ---------- */
  function lang() { return root.MyPlanI18n?.getLang?.() || doc.documentElement.lang || "en-US"; }
  function currency() {
    try {
      const saved = root.localStorage.getItem("myplan-currency");
      if (saved === "BRL" || saved === "USD") return saved;
    } catch {}
    const map = state.pricing?.defaultCurrencyByLang || { "pt-BR": "BRL" };
    return map[lang()] || "USD";
  }
  function setCurrency(c) { try { root.localStorage.setItem("myplan-currency", c); } catch {} }
  function money(v, cur = currency()) {
    try { return new Intl.NumberFormat(lang(), { style: "currency", currency: cur, minimumFractionDigits: 2 }).format(Number(v) || 0); }
    catch { return `${cur} ${Number(v || 0).toFixed(2)}`; }
  }
  function sizeLabel(mb) {
    if (mb < 0) return T("billing.unlimited", "Ilimitado");
    return mb >= 1024 ? `${(mb / 1024).toFixed(mb % 1024 ? 1 : 0)} GB` : `${mb} MB`;
  }

  async function loadPricing(force) {
    if (state.pricing && !force) return state.pricing;
    if (!state.loadingPricing || force) {
      state.loadingPricing = api().billingPublic().then(r => { if (r.ok) state.pricing = r; return state.pricing; }).finally(() => { state.loadingPricing = null; });
    }
    return state.loadingPricing;
  }
  async function loadMe() {
    try {
      const r = await api().billingMe();
      if (r.ok) { state.me = r; updateMenuBadge(); storageNudge(); }
    } catch {}
    return state.me;
  }

  /* ---------- Textos dos planos (gerados dos limites editáveis) ---------- */
  function planBullets(p) {
    const L = p.limits;
    const out = [];
    if (p.id === "free") out.push(T("billing.b.allViews", "Todas as visões: Quadro, Timeline, Mapa, Gantt, Checklist e Bizagi"));
    out.push(L.projects < 0 ? T("billing.b.projectsUnl", "Projetos profissionais ilimitados") : T("billing.b.projects", "{n} projetos profissionais", { n: L.projects }));
    out.push(L.personalProjects < 0 ? T("billing.b.personalUnl", "Planejamentos pessoais ilimitados") : T("billing.b.personal", "{n} planejamentos pessoais", { n: L.personalProjects }));
    out.push(T("billing.b.storage", "{size} de armazenamento", { size: sizeLabel(L.storageMb) }));
    if (Number.isFinite(L.fileMb)) out.push(T("billing.b.file", "Anexos de até {size} por arquivo", { size: L.fileMb < 0 ? sizeLabel(2048) : sizeLabel(L.fileMb) }));
    out.push(L.collaborators < 0 ? T("billing.b.collabUnl", "Colaboradores ilimitados por projeto") : T("billing.b.collab", "Até {n} colaboradores por projeto", { n: L.collaborators }));
    if (L.aiCreditsMonthly > 0) out.push(p.perSeat ? T("billing.b.aiSeat", "{n} créditos de IA por mês, por usuário", { n: L.aiCreditsMonthly }) : T("billing.b.ai", "{n} créditos de IA por mês", { n: L.aiCreditsMonthly }));
    else if (state.pricing?.welcomeCredits) out.push(T("billing.b.aiWelcome", "{n} créditos de IA de boas-vindas", { n: state.pricing.welcomeCredits }));
    if (p.features.customLogo) out.push(T("billing.b.logo", "Logo próprio nos projetos e PDFs"));
    if (p.features.bizagiSimulation) out.push(T("billing.b.sim", "Simulação de fluxos Bizagi e geração no Gantt"));
    if (p.perSeat) out.push(T("billing.b.team", "Créditos compartilhados pela equipe"));
    return out.concat(p.extraBullets || []);
  }
  const planTagline = p => p.tagline || T(`billing.tag.${p.id}`, { free: "Para começar e organizar tudo", plus: "Para quem usa todo dia", pro: "Para profissionais e projetos grandes", team: "Para equipes, esquadrões e agências" }[p.id] || "");

  function cheapestPaid() {
    const cur = currency();
    return (state.pricing?.plans || []).filter(p => p.id !== "free").sort((a, b) => a.prices[cur].month - b.prices[cur].month)[0] || null;
  }

  /* ---------- Diálogo (top layer: fica acima de outros diálogos abertos) ---------- */
  let dlg = null;
  let resolver = null;
  let upgraded = false;
  let reasonCtx = null;

  function ensureDialog() {
    if (dlg && dlg.isConnected) return dlg;
    dlg = doc.createElement("dialog");
    dlg.className = "mpb-dialog";
    dlg.setAttribute("aria-labelledby", "mpbTitle");
    dlg.addEventListener("close", () => {
      const r = resolver;
      resolver = null;
      if (r) r(upgraded);
      if (upgraded) loadMe();
    });
    dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
    doc.body.appendChild(dlg);
    return dlg;
  }
  function openDialog(html) {
    const d = ensureDialog();
    d.innerHTML = html;
    if (!d.open) d.showModal();
    bind(d);
    return d;
  }
  function closeDialog() { if (dlg?.open) dlg.close(); }

  const head = (title, sub, back) => `
    <div class="mpb-head">
      ${back ? `<button type="button" class="mpb-icon-btn" data-mpb="${back}" aria-label="${esc(T("billing.back", "Voltar"))}">${SVG(ICO.back)}</button>` : ""}
      <div class="mpb-head-txt">${title ? `<h2 id="mpbTitle">${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ""}` : ""}</div>
      <button type="button" class="mpb-icon-btn" data-mpb="close" aria-label="${esc(T("billing.close", "Fechar"))}">${SVG(ICO.close)}</button>
    </div>`;

  /* ---------- Paywall contextual ---------- */
  const REASONS = {
    AI_CREDITS: { ico: ICO.spark, title: ["billing.pw.aiTitle", "Desbloqueie a IA do Ziza"], body: ["billing.pw.aiBody", "Transforme áudio, fotos, PDFs e textos em cartões, atas e fluxos em segundos. Seu conteúdo continua aqui: é só ativar e gerar."] },
    FILE_LIMIT: { ico: ICO.disk, title: ["billing.pw.fileTitle", "Arquivo maior que o seu plano permite"], body: ["billing.pw.fileBody", "Este arquivo tem {size}. O plano {plan} permite anexos de até {limit} por arquivo. Para anexar arquivos maiores, faça o upgrade."] },
    STORAGE_LIMIT: { ico: ICO.disk, title: ["billing.pw.storageTitle", "Seu espaço de armazenamento acabou"], body: ["billing.pw.storageBody", "Você usou {used} de {limit}. Faça upgrade para continuar anexando arquivos. Nada do que você já guardou será apagado."] },
    PROJECT_LIMIT: { ico: ICO.folder, title: ["billing.pw.projectTitle", "Você chegou ao limite de projetos"], body: ["billing.pw.projectBody", "Seu plano permite {limit} projeto(s) deste tipo. Faça upgrade para criar quantos quiser."] },
    COLLAB_LIMIT: { ico: ICO.users, title: ["billing.pw.collabTitle", "Convide mais pessoas"], body: ["billing.pw.collabBody", "Este projeto já tem {used} de {limit} colaboradores do seu plano. Faça upgrade para trabalhar com a equipe toda."] },
    SEATS_LIMIT: { ico: ICO.users, title: ["billing.pw.seatsTitle", "Adicione mais assentos"], body: ["billing.pw.seatsBody", "Seu plano de equipe comporta {limit} membro(s) além de você."] },
    FEATURE: { ico: ICO.lock, title: ["billing.pw.featureTitle", "Recurso dos planos pagos"], body: ["billing.pw.featureBody", "{feature} está disponível a partir do plano {plan}."] },
    WHATSAPP_CHIP: { ico: ICO.lock, title: ["wa.pw.title", "Chip WhatsApp exclusivo do projeto"], body: ["wa.pw.body", "Conecte um número dedicado a este projeto e receba mensagens, áudios e documentos direto no quadro. Disponível nos planos Pro e Team ou como add-on."] }
  };
  const FEATURE_NAMES = {
    customLogo: ["billing.f.customLogo", "Logo próprio"],
    bizagiSimulation: ["billing.f.bizagiSimulation", "A simulação de fluxos"]
  };

  function renderPaywall() {
    const info = reasonCtx || {};
    const r = REASONS[info.reason] || REASONS.AI_CREDITS;
    const cur = currency();
    const cheap = cheapestPaid();
    const featurePlan = info.feature ? (state.pricing?.plans || []).filter(p => p.id !== "free" && p.features[info.feature]).sort((a, b) => a.order - b.order)[0] : null;
    const vars = {
      used: info.reason === "STORAGE_LIMIT" ? sizeLabel(Number(info.usedMb) || 0) : info.used,
      limit: info.reason === "STORAGE_LIMIT" || info.reason === "FILE_LIMIT" ? sizeLabel(Number(info.limitMb) || 0) : info.limit,
      size: info.reason === "FILE_LIMIT" ? sizeLabel(Math.round((Number(info.fileMb) || 0) * 10) / 10) : "",
      feature: info.feature ? T(...FEATURE_NAMES[info.feature] || ["", info.feature]) : "",
      plan: info.reason === "FILE_LIMIT" ? (info.planName || "Free") : (featurePlan?.name || cheap?.name || "Plus")
    };
    // v180: comparação do limite por arquivo de cada plano (o que comporta o arquivo fica em destaque)
    const ladder = info.reason === "FILE_LIMIT" && Array.isArray(info.plans) && info.plans.length
      ? `<ul class="mpb-file-ladder">${info.plans.map(p => `<li class="${p.id === info.suggestedPlanId ? "fits" : ""}">${SVG(p.id === info.suggestedPlanId ? ICO.check : ICO.disk, 14)}<span>${esc(T("billing.pw.fileLadder", "{plan}: anexos de até {size} por arquivo", { plan: p.name, size: sizeLabel(Number(p.fileMb) || 0) }))}</span></li>`).join("")}</ul>` : "";
    const pack = (state.pricing?.packs || [])[0];
    const trial = state.pricing?.trial;
    const canTrial = trial && state.me && !state.me.subscription.trialUsed && state.me.subscription.planId === "free" && !state.me.exempt;
    const trialPlan = trial ? (state.pricing.plans.find(p => p.id === trial.planId) || null) : null;
    const costLine = info.reason === "AI_CREDITS" && info.cost
      ? `<div class="mpb-costline">${SVG(ICO.spark, 14)} ${esc(T("billing.pw.costLine", "Esta geração usa {cost} crédito(s) · seu saldo: {balance}", { cost: info.cost, balance: info.balance ?? 0 }))}</div>` : "";
    const ownerNote = info.ownerQuota ? `<p class="mpb-note">${esc(info.reason === "FILE_LIMIT" ? T("billing.pw.ownerFile", "O limite por arquivo é o do plano do dono deste projeto. Peça a ele para fazer upgrade.") : T("billing.pw.ownerQuota", "O espaço usado é o do dono deste projeto. Peça a ele para fazer upgrade."))}</p>` : "";
    // v153: créditos de boas-vindas retidos até confirmar o e-mail
    const welcomePending = Number(info.welcomePending || state.me?.credits?.welcomePending || 0);
    const verifyNote = info.reason === "AI_CREDITS" && welcomePending > 0
      ? `<div class="mpb-costline">${SVG(ICO.gift, 14)} ${esc(T("billing.pw.welcomePending", "Confirme seu e-mail para liberar {n} créditos grátis de boas-vindas.", { n: welcomePending }))}
          <button type="button" class="mpb-btn link" data-mpb="resend-verify">${esc(T("billing.pw.resendVerify", "Reenviar e-mail de confirmação"))}</button></div>` : "";
    openDialog(`
      ${head("", "", "")}
      <div class="mpb-paywall">
        <div class="mpb-hero-ico">${SVG(r.ico, 30)}</div>
        <h2 class="mpb-pw-title" id="mpbTitle">${esc(T(...r.title, vars))}</h2>
        <p class="mpb-pw-body">${esc(T(r.body[0], r.body[1], vars))}</p>
        ${costLine}${verifyNote}${ladder}${ownerNote}
        <div class="mpb-pw-actions">
          ${cheap ? `<button type="button" class="mpb-btn primary" data-mpb="plans">${esc(T("billing.pw.seePlans", "Ver planos a partir de {price}/mês", { price: money(cheap.prices[cur].month, cur) }))}</button>` : ""}
          ${info.reason === "AI_CREDITS" && pack ? `<button type="button" class="mpb-btn" data-mpb="buy-pack" data-pack="${esc(pack.id)}">${SVG(ICO.box, 15)} ${esc(T("billing.pw.buyPack", "Comprar só {n} créditos · {price}", { n: pack.credits, price: money(pack.prices[cur], cur) }))}</button>` : ""}
          ${canTrial && trialPlan ? `<button type="button" class="mpb-btn ghost" data-mpb="trial">${SVG(ICO.gift, 15)} ${esc(T("billing.pw.trial", "Testar {plan} grátis por {days} dias", { plan: trialPlan.name, days: trial.days }))}</button>` : ""}
          ${info.reason === "AI_CREDITS" ? `<button type="button" class="mpb-btn ghost" data-mpb="own-key">${SVG(ICO.key, 15)} ${esc(T("billing.pw.ownKey", "Usar minha própria chave do Gemini"))}</button>` : ""}
          <button type="button" class="mpb-btn link" data-mpb="close">${esc(T("billing.pw.notNow", "Agora não"))}</button>
        </div>
        ${info.reason === "AI_CREDITS" ? `<p class="mpb-note">${esc(T("billing.pw.ownKeyHint", "Com a sua chave do Gemini cadastrada em Meu Perfil & Credenciais, a IA funciona sem gastar créditos."))}</p>` : ""}
      </div>`);
  }

  /* ---------- Planos / Créditos / Minha assinatura ---------- */
  let tab = "plans";
  function tabsHtml() {
    const tabs = [["plans", T("billing.tab.plans", "Planos")], ["credits", T("billing.tab.credits", "Créditos de IA")], ["account", T("billing.tab.account", "Minha assinatura")]];
    return `<div class="mpb-tabs" role="tablist">${tabs.map(([id, l]) => `<button type="button" role="tab" aria-selected="${tab === id}" class="${tab === id ? "active" : ""}" data-mpb="tab" data-tab="${id}">${esc(l)}</button>`).join("")}</div>`;
  }
  function currencyToggle() {
    const cur = currency();
    return `<div class="mpb-seg" role="group" aria-label="${esc(T("billing.currency", "Moeda"))}">${["BRL", "USD"].map(c => `<button type="button" class="${c === cur ? "active" : ""}" data-mpb="currency" data-cur="${c}">${c === "BRL" ? "R$ BRL" : "US$ USD"}</button>`).join("")}</div>`;
  }
  function intervalToggle() {
    return `<div class="mpb-seg" role="group">${[["month", T("billing.monthly", "Mensal")], ["year", T("billing.yearly", "Anual")]].map(([v, l]) => `<button type="button" class="${state.interval === v ? "active" : ""}" data-mpb="interval" data-int="${v}">${esc(l)}</button>`).join("")}</div>`;
  }
  function simBanner() {
    return state.pricing?.checkoutMode === "simulated"
      ? `<div class="mpb-sim-banner">${SVG(ICO.flask, 14)} ${esc(T("billing.simBanner", "Ambiente de teste: os pagamentos são simulados e nenhum valor real é cobrado."))}</div>` : "";
  }

  function planCard(p) {
    const cur = currency();
    const me = state.me;
    const current = me && !me.exempt && me.subscription.planId === p.id;
    const pr = p.prices[cur];
    const yearly = state.interval === "year";
    const price = yearly ? pr.year : pr.month;
    const save = pr.month > 0 && pr.year > 0 ? Math.round((1 - pr.year / (pr.month * 12)) * 100) : 0;
    const seats = p.perSeat ? Math.max(p.minSeats, state.seats) : 1;
    let priceHtml;
    if (p.id === "free") priceHtml = `<div class="mpb-price"><strong>${esc(T("billing.free", "Grátis"))}</strong></div>`;
    else priceHtml = `<div class="mpb-price"><strong>${esc(money(price, cur))}</strong><span>/${esc(yearly ? T("billing.perYear", "ano") : T("billing.perMonth", "mês"))}${p.perSeat ? ` · ${esc(T("billing.perUser", "por usuário"))}` : ""}</span></div>
      ${yearly && save > 0 ? `<div class="mpb-save">${esc(T("billing.save", "Economize {pct}%", { pct: save }))}</div>` : ""}`;
    const seatsHtml = p.perSeat ? `<label class="mpb-seats">${esc(T("billing.seats", "Usuários"))}
        <input type="number" min="${p.minSeats}" max="1000" value="${seats}" data-mpb-seats></label>
        <div class="mpb-total">${esc(T("billing.total", "Total: {price}", { price: money(price * seats, cur) }))}</div>` : "";
    let cta;
    if (current) cta = `<button type="button" class="mpb-btn" disabled>${esc(T("billing.currentPlan", "Seu plano atual"))}</button>`;
    else if (p.id === "free") cta = "";
    else cta = `<button type="button" class="mpb-btn ${p.highlight ? "primary" : ""}" data-mpb="choose" data-plan="${esc(p.id)}">${esc(T("billing.choose", "Assinar {plan}", { plan: p.name }))}</button>`;
    return `<article class="mpb-plan ${p.highlight ? "highlight" : ""} ${current ? "current" : ""}">
      ${p.highlight ? `<span class="mpb-ribbon">${SVG(ICO.star, 12)} ${esc(T("billing.popular", "Mais escolhido"))}</span>` : ""}
      <h3>${esc(p.name)}</h3>
      <p class="mpb-tag">${esc(planTagline(p))}</p>
      ${priceHtml}${seatsHtml}
      <ul>${planBullets(p).map(b => `<li>${SVG(ICO.check, 14)}<span>${esc(b)}</span></li>`).join("")}</ul>
      ${cta}
    </article>`;
  }

  function founderHtml() {
    const f = state.pricing?.founder;
    if (!f) return "";
    const cur = currency();
    const plan = state.pricing.plans.find(p => p.id === f.planId);
    return `<div class="mpb-founder">${SVG(ICO.star, 18)}
      <div><strong>${esc(T("billing.founderTitle", "Oferta de fundador: {plan} vitalício", { plan: plan?.name || f.planId }))}</strong>
      <span>${esc(T("billing.founderBody", "Pague uma vez {price} e use para sempre. Restam {left} de {seats} vagas.", { price: money(f.prices[cur], cur), left: f.seatsLeft, seats: f.seats }))}</span></div>
      <button type="button" class="mpb-btn primary" data-mpb="founder">${esc(T("billing.founderCta", "Garantir vaga"))}</button></div>`;
  }

  function packsHtml() {
    const cur = currency();
    const packs = state.pricing?.packs || [];
    const costs = state.pricing?.aiCosts || {};
    const examples = [["bizagi", T("billing.ex.bizagi", "Bizagi a partir de arquivos")], ["audio-to-minutes", T("billing.ex.audio", "Ata a partir de áudio")], ["analyze-activity", T("billing.ex.photo", "Cartão a partir de foto ou ingresso")], ["improve-minutes", T("billing.ex.text", "Melhorar um texto")]];
    return `<div class="mpb-packs">${packs.map(k => `
        <article class="mpb-pack"><div class="mpb-pack-n">${SVG(ICO.spark, 18)} <strong>${k.credits}</strong> <span>${esc(T("billing.credits", "créditos"))}</span></div>
        <div class="mpb-pack-price">${esc(money(k.prices[cur], cur))}</div>
        <button type="button" class="mpb-btn primary" data-mpb="buy-pack" data-pack="${esc(k.id)}">${esc(T("billing.buy", "Comprar"))}</button></article>`).join("")}</div>
      <p class="mpb-note">${esc(T("billing.packsNote", "Créditos avulsos não expiram e são usados depois dos créditos mensais do plano."))}</p>
      <h4 class="mpb-sub">${esc(T("billing.howMuch", "Quanto custa cada uso"))}</h4>
      <ul class="mpb-costs">${examples.map(([k, l]) => `<li><span>${esc(l)}</span><strong>${esc(T("billing.nCredits", "{n} crédito(s)", { n: costs[k] ?? costs.default ?? 1 }))}</strong></li>`).join("")}</ul>
      <p class="mpb-note">${esc(T("billing.byokNote", "Tem sua própria chave do Gemini? Cadastre em Meu Perfil e use a IA sem gastar créditos."))}</p>`;
  }

  function bar(label, used, limit, fmt) {
    const unl = limit < 0;
    const pct = unl || !limit ? 0 : Math.min(100, Math.round(used / limit * 100));
    const cls = pct >= (state.me?.warn?.alertPct || 90) ? "alert" : pct >= (state.me?.warn?.warnPct || 70) ? "warn" : "";
    return `<div class="mpb-usage"><div class="mpb-usage-row"><span>${esc(label)}</span><strong>${esc(fmt(used))} / ${esc(unl ? T("billing.unlimited", "Ilimitado") : fmt(limit))}</strong></div>
      <div class="mpb-bar ${cls}"><span style="width:${unl ? 4 : pct}%"></span></div></div>`;
  }

  function accountHtml() {
    const me = state.me;
    if (!me) return `<p class="mpb-note">${esc(T("billing.loading", "Carregando..."))}</p>`;
    if (me.exempt) return `<div class="mpb-founder">${SVG(ICO.star, 18)}<div><strong>${esc(T("billing.exempt", "Conta Super Admin: sem limites e sem cobrança de créditos."))}</strong></div></div>`;
    const s = me.subscription;
    const fmtDate = ts => ts ? new Date(ts).toLocaleDateString(lang()) : "—";
    let status;
    if (s.lifetime) status = T("billing.st.lifetime", "Vitalício");
    else if (s.planId === "free") status = T("billing.st.free", "Plano gratuito");
    else if (s.status === "trialing") status = T("billing.st.trial", "Teste grátis até {date}", { date: fmtDate(s.periodEnd) });
    else if (s.pastDue) status = T("billing.st.pastDue", "Pagamento pendente: atualize sua forma de pagamento");
    else if (s.cancelAtPeriodEnd) status = T("billing.st.ends", "Ativo até {date} (não renova)", { date: fmtDate(s.periodEnd) });
    else status = T("billing.st.renews", "Renova em {date}", { date: fmtDate(s.periodEnd) });
    const u = me.usage;
    const refLink = `${root.location.origin}/?ref=${encodeURIComponent(me.referral.code || "")}`;
    const refInfo = state.pricing?.referral;
    const isTeamOwner = me.plan.perSeat && me.source === "own" && s.planId !== "free";
    return `
      <div class="mpb-acc-head"><div><span class="mpb-kicker">${esc(T("billing.yourPlan", "Seu plano"))}</span><h3>${esc(me.plan.name)}${me.source === "team" ? ` · ${esc(T("billing.viaTeam", "via equipe"))}` : ""}</h3><p>${esc(status)}${s.simulated ? ` · ${esc(T("billing.simulated", "simulado"))}` : ""}</p></div>
        <button type="button" class="mpb-btn" data-mpb="tab" data-tab="plans">${esc(s.planId === "free" ? T("billing.upgrade", "Fazer upgrade") : T("billing.changePlan", "Mudar de plano"))}</button></div>
      <div class="mpb-credit-box">${SVG(ICO.spark, 20)}<div><strong>${me.credits.balance}</strong> <span>${esc(T("billing.creditsAvail", "créditos de IA disponíveis"))}</span>
        <small>${esc(T("billing.creditsSplit", "{m} do plano (renova em {date}) + {b} avulsos", { m: me.credits.monthly, b: me.credits.bonus, date: fmtDate(me.credits.resetAt) }))}</small>
        ${me.byokActive ? `<small>${esc(T("billing.byokActive", "Sua chave própria do Gemini está ativa: suas gerações não consomem créditos."))}</small>` : ""}</div>
        <button type="button" class="mpb-btn" data-mpb="tab" data-tab="credits">${esc(T("billing.buyMore", "Comprar mais"))}</button></div>
      ${bar(T("billing.u.storage", "Armazenamento"), Math.round(u.storageBytes / 1048576 * 10) / 10, u.storageLimitMb, v => sizeLabel(v))}
      ${bar(T("billing.u.projects", "Projetos profissionais"), u.projects, u.projectsLimit, v => String(v))}
      ${bar(T("billing.u.personal", "Planejamentos pessoais"), u.personalProjects, u.personalProjectsLimit, v => String(v))}
      ${isTeamOwner ? `<div class="mpb-team"><h4 class="mpb-sub">${esc(T("billing.teamTitle", "Membros da equipe ({n} de {max})", { n: me.team.members.length, max: Math.max(0, me.team.seats - 1) }))}</h4>
        <textarea rows="3" data-mpb-team placeholder="${esc(T("billing.teamPh", "Um e-mail por linha"))}">${esc(me.team.members.join("\n"))}</textarea>
        <button type="button" class="mpb-btn" data-mpb="save-team">${esc(T("billing.saveTeam", "Salvar membros"))}</button></div>` : ""}
      ${refInfo ? `<div class="mpb-ref">${SVG(ICO.gift, 18)}<div><strong>${esc(T("billing.refTitle", "Indique e ganhe {n} créditos", { n: refInfo.referrerCredits }))}</strong>
        <span>${esc(T("billing.refBody", "Quem se cadastrar pelo seu link ganha {n} créditos. Indicações: {count}.", { n: refInfo.referredCredits, count: me.referral.count }))}</span>
        <div class="mpb-ref-link"><input readonly value="${esc(refLink)}" data-mpb-ref><button type="button" class="mpb-btn" data-mpb="copy-ref">${SVG(ICO.copy, 14)} ${esc(T("billing.copy", "Copiar"))}</button></div></div></div>` : ""}
      ${me.portal ? `<div class="mpb-cancel"><button type="button" class="mpb-btn" data-mpb="portal">${SVG(ICO.card, 14)} ${esc(T("billing.portal", "Gerenciar pagamento e faturas"))}</button></div>` : ""}
      ${s.planId !== "free" && !s.lifetime && s.status !== "trialing" ? `<div class="mpb-cancel">${s.cancelAtPeriodEnd
        ? `<button type="button" class="mpb-btn" data-mpb="resume">${esc(T("billing.resume", "Reativar renovação automática"))}</button>`
        : `<button type="button" class="mpb-btn link danger" data-mpb="cancel">${esc(T("billing.cancel", "Cancelar assinatura"))}</button>`}</div>` : ""}`;
  }

  function renderPlans() {
    let body;
    if (tab === "credits") body = `<div class="mpb-toolbar">${currencyToggle()}</div>${packsHtml()}`;
    else if (tab === "account") body = accountHtml();
    else {
      const plans = state.pricing?.plans || [];
      body = `<div class="mpb-toolbar">${intervalToggle()}${currencyToggle()}</div>${founderHtml()}
        <div class="mpb-plans">${plans.map(planCard).join("")}</div>
        <p class="mpb-note">${esc(T("billing.plansNote", "Cancele quando quiser. O plano gratuito continua com todas as visões do app."))}</p>`;
    }
    openDialog(`${head(T("billing.title", "Planos e créditos"), T("billing.subtitle", "Comece grátis e pague só quando precisar de mais."), reasonCtx ? "paywall" : "")}
      ${simBanner()}${tabsHtml()}<div class="mpb-body">${body}</div>`);
  }

  /* ---------- Checkout ---------- */
  let pendingOrder = null;
  function renderCheckout() {
    const o = pendingOrder;
    const cur = o.currency;
    let label;
    if (o.kind === "pack") label = T("billing.co.pack", "{n} créditos de IA", { n: o.credits });
    else if (o.kind === "founder") label = T("billing.co.founder", "{plan} vitalício (fundador)", { plan: o.planName });
    else label = T("billing.co.plan", "Plano {plan} · {interval}", { plan: o.planName, interval: o.interval === "year" ? T("billing.yearly", "Anual") : T("billing.monthly", "Mensal") }) + (o.seats > 1 ? ` · ${o.seats} ${T("billing.seats", "Usuários").toLowerCase()}` : "");
    const sim = state.pricing?.checkoutMode === "simulated";
    openDialog(`${head(T("billing.co.title", "Finalizar compra"), "", "plans-back")}
      ${simBanner()}
      <div class="mpb-body mpb-checkout">
        <div class="mpb-summary"><span>${esc(label)}</span><strong>${esc(money(o.amount, cur))}</strong></div>
        ${sim ? "" : `<p class="mpb-note mpb-secure">${SVG(ICO.card, 14)} ${esc(T("billing.co.secure", "Você será levado ao checkout seguro do Stripe para concluir o pagamento."))}</p>`}
        <div class="mpb-methods" ${sim ? "" : "hidden"} role="radiogroup" aria-label="${esc(T("billing.co.method", "Forma de pagamento"))}">
          ${[["card", ICO.card, T("billing.co.card", "Cartão de crédito")], ["pix", ICO.pix, "Pix"]].map(([v, ic, l]) => `<button type="button" role="radio" aria-checked="${o.method === v}" class="${o.method === v ? "active" : ""}" data-mpb="method" data-method="${v}">${SVG(ic, 18)} ${esc(l)}</button>`).join("")}
        </div>
        ${o.kind === "plan" && o.interval ? `<p class="mpb-note">${esc(T("billing.co.recurring", "Cobrança recorrente. Cancele quando quiser em Minha assinatura."))}</p>` : ""}
        <div class="mpb-co-actions">
          ${sim ? `<button type="button" class="mpb-btn primary" data-mpb="sim-pay" data-result="approved">${esc(T("billing.co.simApprove", "Simular pagamento aprovado"))}</button>
                   <button type="button" class="mpb-btn" data-mpb="sim-pay" data-result="declined">${esc(T("billing.co.simDecline", "Simular pagamento recusado"))}</button>`
                : `<button type="button" class="mpb-btn primary" data-mpb="pay">${esc(T("billing.co.pay", "Pagar {price}", { price: money(o.amount, cur) }))}</button>`}
        </div>
        <div class="mpb-co-msg" data-mpb-msg aria-live="polite"></div>
      </div>`);
  }

  async function startCheckout(order) {
    const res = await api().billingCheckout(order);
    if (!res.ok) { dlg?.querySelectorAll("[data-mpb=pay],[data-mpb=sim-pay]").forEach(b => { b.disabled = false; }); throw new Error(res.error || T("billing.err", "Não foi possível iniciar o pagamento.")); }
    if (res.checkout?.redirectUrl) { root.location.href = res.checkout.redirectUrl; return null; }
    return res.checkout;
  }

  function renderSuccess(msg) {
    openDialog(`${head("", "", "")}
      <div class="mpb-paywall"><div class="mpb-hero-ico ok">${SVG(ICO.check, 30)}</div>
      <h2 class="mpb-pw-title" id="mpbTitle">${esc(T("billing.co.successTitle", "Tudo pronto!"))}</h2>
      <p class="mpb-pw-body">${esc(msg)}</p>
      <div class="mpb-pw-actions"><button type="button" class="mpb-btn primary" data-mpb="done">${esc(resolver ? T("billing.co.continue", "Continuar de onde parei") : T("billing.close", "Fechar"))}</button></div></div>`);
  }

  /* ---------- Eventos ---------- */
  function bind(d) {
    d.querySelectorAll("[data-mpb]").forEach(el => { el.onclick = () => onAction(el.dataset.mpb, el).catch(err => showMsg(err.message)); });
    const seats = d.querySelector("[data-mpb-seats]");
    if (seats) seats.onchange = () => { state.seats = Math.max(1, Math.min(1000, Number(seats.value) || 2)); renderPlans(); };
  }
  function showMsg(m, ok) {
    const box = dlg?.querySelector("[data-mpb-msg]");
    if (box) { box.textContent = m; box.className = `mpb-co-msg ${ok ? "ok" : "err"}`; }
    else if (typeof root.toast === "function") root.toast(m);
  }

  async function onAction(act, el) {
    if (act === "close") return closeDialog();
    if (act === "done") return closeDialog();
    if (act === "paywall") return renderPaywall();
    if (act === "resend-verify") {
      el.disabled = true;
      const r = await api().resendEmailVerification().catch(err => ({ ok: false, error: err.message }));
      const m = r.ok ? T("billing.verifySent", "E-mail de confirmação enviado. Confira sua caixa de entrada.") : (r.error || T("billing.err", "Não foi possível concluir."));
      if (typeof root.toast === "function") root.toast(m);
      if (!r.ok) el.disabled = false;
      return;
    }
    if (act === "own-key") {
      closeDialog();
      const btn = doc.getElementById("btnMenuProfile") || doc.getElementById("btnOpenProfile");
      if (btn) btn.click();
      root.setTimeout(() => {
        const f = doc.getElementById("prof-geminiKey");
        if (!f) return;
        const det = f.closest("details");
        if (det) det.open = true;
        f.scrollIntoView({ block: "center" });
        f.focus();
      }, 300);
      return;
    }
    if (act === "plans") { tab = "plans"; return renderPlans(); }
    if (act === "plans-back") { return renderPlans(); }
    if (act === "tab") { tab = el.dataset.tab; if (tab === "account") loadMe().then(() => tab === "account" && dlg?.open && renderPlans()); return renderPlans(); }
    if (act === "currency") { setCurrency(el.dataset.cur); return renderPlans(); }
    if (act === "interval") { state.interval = el.dataset.int; return renderPlans(); }
    if (act === "method") { pendingOrder.method = el.dataset.method; return renderCheckout(); }
    if (act === "choose" || act === "founder" || act === "buy-pack") {
      const cur = currency();
      if (act === "buy-pack") {
        const k = state.pricing.packs.find(x => x.id === el.dataset.pack);
        pendingOrder = { kind: "pack", packId: k.id, credits: k.credits, currency: cur, amount: k.prices[cur], method: "card" };
      } else if (act === "founder") {
        const f = state.pricing.founder;
        const p = state.pricing.plans.find(x => x.id === f.planId);
        pendingOrder = { kind: "founder", planId: f.planId, planName: p?.name || f.planId, currency: cur, amount: f.prices[cur], method: "card" };
      } else {
        const p = state.pricing.plans.find(x => x.id === el.dataset.plan);
        const seats = p.perSeat ? Math.max(p.minSeats, state.seats) : 1;
        const unit = p.prices[cur][state.interval === "year" ? "year" : "month"];
        pendingOrder = { kind: "plan", planId: p.id, planName: p.name, interval: state.interval, seats, currency: cur, amount: Math.round(unit * seats * 100) / 100, method: "card" };
      }
      return renderCheckout();
    }
    if (act === "sim-pay" || act === "pay") {
      el.disabled = true;
      const o = pendingOrder;
      const co = await startCheckout({ kind: o.kind, planId: o.planId, packId: o.packId, interval: o.interval, seats: o.seats, currency: o.currency, method: o.method });
      if (!co) return;
      if (act === "pay") return showMsg(T("billing.co.redirect", "Redirecionando para o pagamento..."), true);
      const r = await api().billingSimulate(co.id, el.dataset.result);
      if (!r.ok) { el.disabled = false; return showMsg(r.error || T("billing.co.declined", "Pagamento recusado. Tente outra forma de pagamento.")); }
      upgraded = true;
      state.me = r.billing || state.me;
      updateMenuBadge();
      const msg = o.kind === "pack" ? T("billing.co.okPack", "{n} créditos adicionados à sua conta.", { n: o.credits }) : T("billing.co.okPlan", "Seu plano {plan} está ativo.", { plan: o.planName });
      return renderSuccess(msg);
    }
    if (act === "trial") {
      const r = await api().billingTrial();
      if (!r.ok) return root.toast ? root.toast(r.error) : null;
      upgraded = true;
      state.me = r.billing;
      updateMenuBadge();
      return renderSuccess(T("billing.co.okTrial", "Seu teste grátis do plano {plan} começou.", { plan: r.billing.plan.name }));
    }
    if (act === "cancel" || act === "resume") {
      if (act === "cancel" && !root.confirm(T("billing.cancelConfirm", "Cancelar a renovação? Você continua com o plano até o fim do período pago."))) return;
      const r = await api().billingCancel(act === "resume");
      if (r.ok) { state.me = r.billing; renderPlans(); }
      return;
    }
    if (act === "portal") {
      el.disabled = true;
      const r = await api().billingPortal();
      if (r.ok && r.url) { root.location.href = r.url; return; }
      el.disabled = false;
      if (root.toast) root.toast(r.error || T("billing.err", "Não foi possível iniciar o pagamento."));
      return;
    }
    if (act === "save-team") {
      const list = (dlg.querySelector("[data-mpb-team]").value || "").split(/[\s,;]+/).filter(Boolean);
      const r = await api().billingSetTeam(list);
      if (r.ok) { state.me = r.billing; renderPlans(); if (root.toast) root.toast(T("billing.teamSaved", "Membros da equipe atualizados.")); }
      else if (r.status !== 402 && root.toast) root.toast(r.error);
      return;
    }
    if (act === "copy-ref") {
      const inp = dlg.querySelector("[data-mpb-ref]");
      try { await root.navigator.clipboard.writeText(inp.value); } catch { inp.select(); doc.execCommand("copy"); }
      if (root.toast) root.toast(T("billing.copied", "Link copiado!"));
    }
  }

  /* ---------- API pública ---------- */
  async function open(opts = {}) {
    await Promise.all([loadPricing(true), loadMe()]);
    tab = opts.tab || "plans";
    reasonCtx = null;
    upgraded = false;
    renderPlans();
  }

  /** Abre o paywall; resolve `true` quando o usuário fez upgrade/comprou. */
  async function handlePaywall(info) {
    if (resolver) return false; // já existe um paywall aberto
    await Promise.all([loadPricing(), loadMe()]).catch(() => {});
    reasonCtx = info || { reason: "AI_CREDITS" };
    upgraded = false;
    return new Promise(resolve => {
      resolver = resolve;
      renderPaywall();
    });
  }

  /** Recursos liberados só em planos pagos (controle no app). */
  async function requireFeature(feature) {
    if (!state.me) await loadMe();
    if (!state.me || state.me.exempt || state.me.plan.features[feature]) return true;
    const ok = await handlePaywall({ reason: "FEATURE", feature });
    if (ok) await loadMe();
    return Boolean(ok && state.me?.plan.features[feature]);
  }

  /* ---------- Contador no menu + avisos de armazenamento ---------- */
  function updateMenuBadge() {
    const me = state.me;
    doc.querySelectorAll("[data-mpb-badge]").forEach(b => {
      if (!me) { b.textContent = ""; return; }
      b.textContent = me.exempt ? "∞" : String(me.credits.balance);
      b.title = T("billing.creditsAvail", "créditos de IA disponíveis");
    });
  }
  let nudged = false;
  function storageNudge() {
    const me = state.me;
    if (nudged || !me || me.exempt || me.usage.storageLimitMb < 0) return;
    const pct = me.usage.storageBytes / (me.usage.storageLimitMb * 1048576) * 100;
    if (pct >= (me.warn?.warnPct || 70)) {
      nudged = true;
      if (typeof root.toast === "function") root.toast(T("billing.storageNudge", "Você já usou {pct}% do seu armazenamento. Veja os planos em Planos e créditos.", { pct: Math.round(pct) }));
    }
  }

  /* ---------- Interceptor global de 402 (paywall) com reenvio ---------- */
  const nativeFetch = root.fetch ? root.fetch.bind(root) : null;
  if (nativeFetch) {
    root.fetch = async function (input, init) {
      const res = await nativeFetch(input, init);
      if (res.status !== 402) return res;
      let target = null;
      try { target = new URL(typeof input === "string" ? input : (input && input.url) || "", root.location.href); } catch {}
      if (!target || target.origin !== root.location.origin || !target.pathname.startsWith("/api/")) return res;
      if (init && init.__mpbRetry) return res;
      let data = null;
      try { data = await res.clone().json(); } catch {}
      if (!data || !data.paywall) return res;
      const ok = await handlePaywall(data.paywall);
      if (!ok) return res;
      const retryInit = Object.assign({}, init || {}, { __mpbRetry: true });
      delete retryInit.signal; // o timeout original pode ter expirado enquanto o pop-up estava aberto
      return nativeFetch(input, retryInit);
    };
  }

  function wireMenu() {
    const btn = doc.getElementById("btnMenuPlans");
    if (btn && !btn.__mpb) {
      btn.__mpb = true;
      btn.addEventListener("click", () => { doc.getElementById("menu")?.classList.remove("open"); open(); });
    }
  }

  /* ---------- Retorno do checkout do Stripe (?billing=success|cancel|portal) ---------- */
  async function handleGatewayReturn() {
    let params;
    try { params = new URLSearchParams(root.location.search); } catch { return; }
    // v153: retorno do link de confirmação de e-mail (?emailVerified=ok|expired|invalid)
    const ev = params.get("emailVerified");
    if (ev) {
      try {
        const clean = new URL(root.location.href);
        clean.searchParams.delete("emailVerified");
        root.history.replaceState(root.history.state, "", clean.pathname + clean.search + clean.hash);
      } catch {}
      const evMsg = ev === "ok" ? T("billing.emailVerifiedOk", "E-mail confirmado! Seus créditos de boas-vindas foram liberados.")
        : ev === "expired" ? T("billing.emailVerifyExpired", "O link de confirmação expirou. Peça um novo em Planos e créditos.")
          : T("billing.emailVerifyInvalid", "Link de confirmação inválido ou já utilizado.");
      if (typeof root.toast === "function") root.toast(evMsg);
      if (ev === "ok") loadMe();
    }
    const flag = params.get("billing");
    if (!flag) return;
    const coId = params.get("co") || "";
    try {
      const clean = new URL(root.location.href);
      ["billing", "co"].forEach(k => clean.searchParams.delete(k));
      root.history.replaceState(root.history.state, "", clean.pathname + clean.search + clean.hash);
    } catch {}
    if (flag === "cancel") { if (root.toast) root.toast(T("billing.co.canceled", "Pagamento cancelado. Nada foi cobrado.")); return; }
    if (flag === "portal") { loadMe(); return; }
    if (flag !== "success" || !/^co_[a-f0-9]+$/.test(coId)) return;
    await loadPricing().catch(() => {});
    let r = null;
    for (let i = 0; i < 10; i++) {
      r = await api().billingCheckoutStatus(coId).catch(() => null);
      if (!r || !r.ok || r.checkout.status === "paid") break;
      await new Promise(ok => setTimeout(ok, 1500));
    }
    if (!r || !r.ok) return;
    state.me = r.billing || state.me;
    updateMenuBadge();
    reasonCtx = null;
    if (r.checkout.status !== "paid") {
      if (root.toast) root.toast(T("billing.co.processing", "Pagamento em processamento. Seu plano é liberado assim que o Stripe confirmar."));
      return;
    }
    const plan = state.pricing?.plans?.find(p => p.id === r.checkout.planId);
    const msg = r.checkout.kind === "pack" ? T("billing.co.okPack", "{n} créditos adicionados à sua conta.", { n: r.checkout.credits })
      : T("billing.co.okPlan", "Seu plano {plan} está ativo.", { plan: plan?.name || r.checkout.planId });
    renderSuccess(msg);
  }

  function boot() {
    wireMenu();
    const A = api();
    if (A?.onStatus) {
      let lastUser = null;
      A.onStatus(info => {
        const id = info.currentUser?.id || null;
        if (id && id !== lastUser) { lastUser = id; loadPricing().catch(() => {}); loadMe(); handleGatewayReturn().catch(() => {}); }
        if (!id) { lastUser = null; state.me = null; updateMenuBadge(); }
      });
    }
    if (root.MyPlanI18n?.onChange) root.MyPlanI18n.onChange(() => { if (dlg?.open) { if (resolver && !doc.querySelector(".mpb-plans,.mpb-checkout,.mpb-packs,.mpb-acc-head")) renderPaywall(); } });
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", boot);
  else boot();

  root.MyPlanBilling = { open, handlePaywall, requireFeature, refresh: loadMe, currency, money, planBullets, _state: state };
})(typeof window !== "undefined" ? window : globalThis);
