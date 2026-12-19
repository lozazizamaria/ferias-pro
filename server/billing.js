"use strict";
/* ==========================================================================
   Ziza — Monetização (v119): planos, créditos de IA, limites, checkout
   --------------------------------------------------------------------------
   - Configuração 100% editável pelo Super Admin (db.billing.config).
   - Créditos de IA cobrados só quando a IA responde com sucesso
     (AsyncLocalStorage por requisição + gancho em callGeminiJSON).
   - Limites de armazenamento, projetos e colaboradores verificados no backend
     (respostas HTTP 402 com `paywall` para o app abrir o pop-up de upgrade).
   - Checkout em modo SIMULADO até o gateway real ser plugado
     (createCheckout / handleWebhook: pontos de extensão do provedor).
   ========================================================================== */
const crypto = require("node:crypto");
const { AsyncLocalStorage } = require("node:async_hooks");

const als = new AsyncLocalStorage();
const DAY = 24 * 3600 * 1000;
const CURRENCIES = ["BRL", "USD"];
const LEDGER_MAX = 20000;
const PAYMENTS_MAX = 5000;
const UNLIMITED = -1;
// v180: teto técnico de um anexo (envio em partes); o plano define o limite abaixo disso
const FILE_HARD_MAX_MB = 2048;

/* v218 (C-06): o checkout simulado nasce DESLIGADO (inclusive no "restaurar padrão").
   Só ambientes de desenvolvimento/teste podem ligá-lo por padrão com
   BILLING_SIMULATED_CHECKOUT=1 (nunca com NODE_ENV=production). */
function simulatedCheckoutDefault() {
  return process.env.BILLING_SIMULATED_CHECKOUT === "1" && process.env.NODE_ENV !== "production";
}

/* ---------- Configuração padrão (valores da proposta comercial) ---------- */
function defaultConfig() {
  return {
    version: 2,
    simulatedCheckout: simulatedCheckoutDefault(),
    exemptSuperAdmin: true,
    welcomeCredits: 100,
    storageWarnPct: 70,
    storageAlertPct: 90,
    defaultCurrencyByLang: { "pt-BR": "BRL" },
    plans: [
      {
        id: "free", name: "Free", active: true, order: 1, highlight: false, perSeat: false, minSeats: 1,
        tagline: "", extraBullets: "",
        prices: { BRL: { month: 0, year: 0 }, USD: { month: 0, year: 0 } },
        limits: { projects: 3, personalProjects: 10, storageMb: 250, fileMb: 10, collaborators: 2, aiCreditsMonthly: 0 },
        features: { customLogo: false, bizagiSimulation: false, byok: true, whatsappChip: false }
      },
      {
        id: "plus", name: "Plus", active: true, order: 2, highlight: false, perSeat: false, minSeats: 1,
        tagline: "", extraBullets: "",
        prices: { BRL: { month: 14.9, year: 149 }, USD: { month: 3.99, year: 39.9 } },
        limits: { projects: UNLIMITED, personalProjects: UNLIMITED, storageMb: 5120, fileMb: 100, collaborators: 5, aiCreditsMonthly: 600 },
        features: { customLogo: true, bizagiSimulation: true, byok: true, whatsappChip: false }
      },
      {
        id: "pro", name: "Pro", active: true, order: 3, highlight: true, perSeat: false, minSeats: 1,
        tagline: "", extraBullets: "",
        prices: { BRL: { month: 29.9, year: 299 }, USD: { month: 7.99, year: 79.9 } },
        limits: { projects: UNLIMITED, personalProjects: UNLIMITED, storageMb: 20480, fileMb: 500, collaborators: UNLIMITED, aiCreditsMonthly: 2000 },
        features: { customLogo: true, bizagiSimulation: true, byok: true, whatsappChip: true }
      },
      {
        id: "team", name: "Team", active: true, order: 4, highlight: false, perSeat: true, minSeats: 2,
        tagline: "", extraBullets: "",
        prices: { BRL: { month: 24.9, year: 249 }, USD: { month: 6.99, year: 69.9 } },
        limits: { projects: UNLIMITED, personalProjects: UNLIMITED, storageMb: 51200, fileMb: 1024, collaborators: UNLIMITED, aiCreditsMonthly: 1200 },
        features: { customLogo: true, bizagiSimulation: true, byok: true, whatsappChip: true }
      }
    ],
    packs: [
      { id: "p1000", credits: 1000, active: true, prices: { BRL: 14.9, USD: 2.99 } },
      { id: "p3000", credits: 3000, active: true, prices: { BRL: 39.9, USD: 7.99 } },
      { id: "p10000", credits: 10000, active: true, prices: { BRL: 119.9, USD: 23.99 } }
    ],
    aiCosts: {
      default: 10,
      "transcribe": 20, "import-calendar": 20, "plan-trip": 30, "vehicle-specs": 10,
      "analyze-activity": 20, "analyze-tickets": 20, "summarize-attachments": 30,
      "improve-minutes": 10, "improve-text": 5, "audio-to-minutes": 30, "generate-slides": 30,
      "travel-journey": 30, "card-presentation": 30, "report-draft": 30, "bizagi": 50, "mindmap": 30,
      "email-to-card": 10, "project-briefing": 20, "raid-suggest": 20, "ask-project": 10,
      "whatsapp-text": 20, "whatsapp-media": 40
    },
    /* v150: cobrança pelo uso real. O custo de cada ação vira o MÍNIMO; se a IA
       gastar mais tokens (áudio longo, relatório grande), cobra proporcionalmente:
       créditos = custo real em R$ / creditCostBrl. Preços do Gemini por 1M tokens (US$). */
    metering: { enabled: true, usdBrl: 5.5, inputUsdPerM: 1.5, outputUsdPerM: 7.5, creditCostBrl: 0.005 },
    trial: { enabled: true, planId: "pro", days: 14, credits: 300 },
    referral: { enabled: true, referrerCredits: 500, referredCredits: 250, maxPerMonth: 20, requirePayment: true },
    founder: { enabled: false, planId: "plus", seats: 100, sold: 0, prices: { BRL: 299, USD: 79 } }
  };
}

/* ---------- Sanitização (tudo que vem do Super Admin) ---------- */
const num = (v, d, min = -1, max = 1e9) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return d;
  return Math.min(max, Math.max(min, n));
};
const money = (v, d) => Math.round(num(v, d, 0, 1e7) * 100) / 100;
const int = (v, d, min = -1, max = 1e9) => Math.round(num(v, d, min, max));
const bool = (v, d) => (typeof v === "boolean" ? v : d);
const str = (v, d, max = 200) => (typeof v === "string" ? v.slice(0, max) : d);
const slug = v => String(v || "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 24);

function sanitizeConfig(input) {
  const def = defaultConfig();
  const src = input && typeof input === "object" ? input : {};
  const out = {
    version: 2,
    simulatedCheckout: bool(src.simulatedCheckout, def.simulatedCheckout),
    exemptSuperAdmin: bool(src.exemptSuperAdmin, def.exemptSuperAdmin),
    welcomeCredits: int(src.welcomeCredits, def.welcomeCredits, 0, 100000),
    storageWarnPct: int(src.storageWarnPct, def.storageWarnPct, 1, 100),
    storageAlertPct: int(src.storageAlertPct, def.storageAlertPct, 1, 100),
    defaultCurrencyByLang: {}
  };
  const dcl = src.defaultCurrencyByLang && typeof src.defaultCurrencyByLang === "object" ? src.defaultCurrencyByLang : def.defaultCurrencyByLang;
  for (const [lang, cur] of Object.entries(dcl)) {
    if (/^[a-z]{2}(-[A-Z]{2})?$/.test(lang) && CURRENCIES.includes(cur)) out.defaultCurrencyByLang[lang] = cur;
  }

  const srcPlans = Array.isArray(src.plans) ? src.plans : def.plans;
  const seen = new Set();
  out.plans = [];
  for (const p of srcPlans) {
    const id = slug(p?.id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const base = def.plans.find(x => x.id === id) || def.plans[1];
    const pr = p.prices || {};
    const lim = p.limits || {};
    const ft = p.features || {};
    out.plans.push({
      id,
      name: str(p.name, base.name, 40).trim() || id,
      active: id === "free" ? true : bool(p.active, base.active),
      order: int(p.order, base.order, 0, 999),
      highlight: bool(p.highlight, false),
      perSeat: bool(p.perSeat, base.perSeat),
      minSeats: int(p.minSeats, base.minSeats, 1, 1000),
      tagline: str(p.tagline, "", 160),
      extraBullets: str(p.extraBullets, "", 1200),
      prices: Object.fromEntries(CURRENCIES.map(c => [c, {
        month: id === "free" ? 0 : money(pr[c]?.month, base.prices[c].month),
        year: id === "free" ? 0 : money(pr[c]?.year, base.prices[c].year)
      }])),
      limits: {
        projects: int(lim.projects, base.limits.projects),
        personalProjects: int(lim.personalProjects, base.limits.personalProjects),
        storageMb: int(lim.storageMb, base.limits.storageMb),
        // v180: tamanho máximo de UM anexo (MB); -1 = até o teto técnico do servidor
        fileMb: int(lim.fileMb, Number.isFinite(base.limits.fileMb) ? base.limits.fileMb : 10, -1, FILE_HARD_MAX_MB),
        collaborators: int(lim.collaborators, base.limits.collaborators),
        aiCreditsMonthly: int(lim.aiCreditsMonthly, base.limits.aiCreditsMonthly, 0)
      },
      features: {
        customLogo: bool(ft.customLogo, base.features.customLogo),
        bizagiSimulation: bool(ft.bizagiSimulation, base.features.bizagiSimulation),
        byok: bool(ft.byok, base.features.byok),
        whatsappChip: bool(ft.whatsappChip, Boolean(base.features.whatsappChip))
      }
    });
  }
  if (!out.plans.some(p => p.id === "free")) out.plans.unshift(def.plans[0]);
  out.plans.sort((a, b) => a.order - b.order);

  const srcPacks = Array.isArray(src.packs) ? src.packs : def.packs;
  const seenPk = new Set();
  out.packs = [];
  for (const k of srcPacks) {
    const id = slug(k?.id);
    if (!id || seenPk.has(id)) continue;
    seenPk.add(id);
    out.packs.push({
      id,
      credits: int(k.credits, 100, 1, 1e7),
      active: bool(k.active, true),
      prices: Object.fromEntries(CURRENCIES.map(c => [c, money(k.prices?.[c], 0)]))
    });
  }

  out.aiCosts = { default: 1 };
  const srcCosts = src.aiCosts && typeof src.aiCosts === "object" ? src.aiCosts : def.aiCosts;
  for (const [k, v] of Object.entries({ ...def.aiCosts, ...srcCosts })) {
    const key = String(k).replace(/[^a-z0-9-]/g, "").slice(0, 40);
    if (key) out.aiCosts[key] = int(v, def.aiCosts[key] ?? 10, 0, 100000);
  }
  const mt = src.metering && typeof src.metering === "object" ? src.metering : {};
  out.metering = {
    enabled: bool(mt.enabled, def.metering.enabled),
    usdBrl: num(mt.usdBrl, def.metering.usdBrl, 0.5, 50),
    inputUsdPerM: num(mt.inputUsdPerM, def.metering.inputUsdPerM, 0, 1000),
    outputUsdPerM: num(mt.outputUsdPerM, def.metering.outputUsdPerM, 0, 1000),
    creditCostBrl: num(mt.creditCostBrl, def.metering.creditCostBrl, 0.0001, 100)
  };

  const tr = src.trial || {};
  out.trial = {
    enabled: bool(tr.enabled, def.trial.enabled),
    planId: slug(tr.planId) || def.trial.planId,
    days: int(tr.days, def.trial.days, 0, 365),
    credits: int(tr.credits, def.trial.credits, 0, 1e6)
  };
  const rf = src.referral || {};
  out.referral = {
    enabled: bool(rf.enabled, def.referral.enabled),
    referrerCredits: int(rf.referrerCredits, def.referral.referrerCredits, 0, 1e6),
    referredCredits: int(rf.referredCredits, def.referral.referredCredits, 0, 1e6),
    maxPerMonth: int(rf.maxPerMonth, def.referral.maxPerMonth, 0, 10000),
    requirePayment: bool(rf.requirePayment, def.referral.requirePayment)
  };
  const fd = src.founder || {};
  out.founder = {
    enabled: bool(fd.enabled, def.founder.enabled),
    planId: slug(fd.planId) || def.founder.planId,
    seats: int(fd.seats, def.founder.seats, 0, 1e6),
    sold: int(fd.sold, def.founder.sold, 0, 1e6),
    prices: Object.fromEntries(CURRENCIES.map(c => [c, money(fd.prices?.[c], def.founder.prices[c])]))
  };
  if (!out.plans.some(p => p.id === out.trial.planId)) out.trial.enabled = false;
  if (!out.plans.some(p => p.id === out.founder.planId)) out.founder.enabled = false;
  return out;
}

/* ---------- v150: escala de créditos ×10 + cobrança pelo uso real ----------
   Valores iguais aos padrões antigos viram os novos recomendados; valores
   personalizados pelo Super Admin são multiplicados por 10. Saldos também ×10. */
const OLD_PLAN_CREDITS = { plus: 150, pro: 500, team: 300 };
function migrateCreditsX10(b) {
  const def = defaultConfig();
  const c = b.config || {};
  const x10 = v => Math.round((Number(v) || 0) * 10);
  for (const p of Array.isArray(c.plans) ? c.plans : []) {
    if (!p || !p.limits) continue;
    const cur = Number(p.limits.aiCreditsMonthly) || 0;
    const nd = def.plans.find(d => d.id === p.id);
    p.limits.aiCreditsMonthly = nd && OLD_PLAN_CREDITS[p.id] === cur ? nd.limits.aiCreditsMonthly : x10(cur);
  }
  const oldPacks = JSON.stringify((c.packs || []).map(k => [k.id, k.credits, k.prices && k.prices.BRL]));
  if (oldPacks === JSON.stringify([["p100", 100, 9.9], ["p300", 300, 24.9], ["p1000", 1000, 59.9]])) c.packs = def.packs;
  else for (const k of Array.isArray(c.packs) ? c.packs : []) k.credits = x10(k.credits);
  const costs = c.aiCosts && typeof c.aiCosts === "object" ? c.aiCosts : {};
  for (const k of Object.keys(costs)) costs[k] = x10(costs[k]);
  c.aiCosts = { ...def.aiCosts, ...costs };
  if (c.trial) c.trial.credits = Number(c.trial.credits) === 50 ? def.trial.credits : x10(c.trial.credits);
  c.welcomeCredits = Number(c.welcomeCredits) === 15 ? def.welcomeCredits : x10(c.welcomeCredits);
  if (c.referral) {
    c.referral.referrerCredits = x10(c.referral.referrerCredits);
    c.referral.referredCredits = x10(c.referral.referredCredits);
    c.referral.requirePayment = true;
  }
  c.metering = def.metering;
  c.version = 2;
  b.config = c;
  for (const acc of Object.values(b.accounts || {})) {
    if (!acc) continue;
    acc.monthlyCredits = x10(acc.monthlyCredits);
    acc.bonusCredits = x10(acc.bonusCredits);
  }
  b.migratedX10At = Date.now();
}

/* ---------- Ações de IA (rota -> chave de custo) ---------- */
function aiActionFor(method, pathname) {
  if (method !== "POST") return null;
  if (pathname === "/api/bizagi/generate-ai") return "bizagi";
  if (pathname === "/api/mindmap/generate-ai") return "mindmap";
  if (pathname === "/api/reports/draft-ai") return "report-draft";
  const m = pathname.match(/^\/api\/ai\/([a-z0-9-]+)$/);
  return m ? m[1] : null;
}

const STRIPE_GRACE_MS = 3 * 24 * 60 * 60 * 1000;

function install(ctx) {
  const { getDb, saveDb, getAuthUser, sendJson, readBody, isSuperAdminEmail, getUserOwnGeminiKey, findUserByAnyEmail } = ctx;
  const now = () => (ctx.now ? ctx.now() : Date.now());

  function store() {
    const db = getDb();
    if (!db.billing || typeof db.billing !== "object") db.billing = {};
    const b = db.billing;
    if (!b.config) b.config = defaultConfig();
    if (!(Number(b.config.version) >= 2)) migrateCreditsX10(b);
    // v180: configuração salva antes do limite por arquivo ganha o padrão de cada plano
    if (Array.isArray(b.config.plans) && b.config.plans.some(pl => pl && pl.limits && !Number.isFinite(pl.limits.fileMb))) {
      const defs = defaultConfig().plans;
      for (const pl of b.config.plans) {
        if (!pl || !pl.limits || Number.isFinite(pl.limits.fileMb)) continue;
        const d = defs.find(x => x.id === pl.id);
        pl.limits.fileMb = d ? d.limits.fileMb : (pl.id === "free" ? 10 : 100);
      }
    }
    if (!b.accounts || typeof b.accounts !== "object") b.accounts = {};
    if (!b.checkouts || typeof b.checkouts !== "object") b.checkouts = {};
    if (!Array.isArray(b.ledger)) b.ledger = [];
    if (!Array.isArray(b.payments)) b.payments = [];
    if (!Array.isArray(b.referrals)) b.referrals = [];
    return b;
  }
  const config = () => store().config;
  const planById = id => config().plans.find(p => p.id === id) || null;
  const freePlan = () => planById("free");

  function newReferralCode() {
    const b = store();
    const taken = new Set(Object.values(b.accounts).map(a => a.referralCode));
    for (let i = 0; i < 20; i++) {
      const code = crypto.randomBytes(4).toString("hex").slice(0, 7).toUpperCase();
      if (!taken.has(code)) return code;
    }
    return crypto.randomBytes(6).toString("hex").toUpperCase();
  }

  function account(userId) {
    const b = store();
    let acc = b.accounts[userId];
    if (!acc) {
      // v153: cadastro por e-mail/senha só recebe os créditos de boas-vindas após confirmar o e-mail.
      const holdWelcome = Boolean(getDb().users?.[userId]?.welcomeHold);
      acc = b.accounts[userId] = {
        userId,
        planId: "free",
        status: "active",
        interval: "month",
        currency: "",
        seats: 1,
        periodStart: now(),
        periodEnd: null,
        cancelAtPeriodEnd: false,
        lifetime: false,
        trialUsed: false,
        monthlyCredits: 0,
        creditsResetAt: 0,
        bonusCredits: holdWelcome ? 0 : config().welcomeCredits,
        welcomeGranted: !holdWelcome,
        welcomePending: holdWelcome ? config().welcomeCredits : 0,
        teamMembers: [],
        referralCode: newReferralCode(),
        referredBy: "",
        createdAt: now()
      };
    }
    reconcile(acc);
    return acc;
  }

  /** Expiração/renovação de período e recarga mensal de créditos (preguiçosa). */
  function reconcile(acc) {
    const t = now();
    if (!planById(acc.planId)) acc.planId = "free";
    const stripeGrace = acc.stripeSubscriptionId && !acc.cancelAtPeriodEnd && acc.status !== "trialing" ? STRIPE_GRACE_MS : 0;
    /* v218 (C-07): assinatura sem pagamento definitivo volta para o Free na hora. */
    if (acc.planId !== "free" && (acc.status === "unpaid" || acc.status === "incomplete_expired")) {
      acc.planId = "free";
      acc.status = "active";
      acc.periodEnd = null;
      acc.cancelAtPeriodEnd = false;
      acc.lifetime = false;
      acc.seats = 1;
      acc.creditsResetAt = 0;
      acc.stripeSubscriptionId = "";
    }
    if (acc.planId !== "free" && !acc.lifetime && acc.periodEnd && t >= acc.periodEnd + stripeGrace) {
      const renewable = acc.status === "active" && !acc.cancelAtPeriodEnd && config().simulatedCheckout && acc.simulated;
      if (renewable) {
        while (acc.periodEnd <= t) {
          acc.periodStart = acc.periodEnd;
          acc.periodEnd = addInterval(acc.periodStart, acc.interval);
        }
      } else {
        acc.planId = "free";
        acc.status = "active";
        acc.periodEnd = null;
        acc.cancelAtPeriodEnd = false;
        acc.seats = 1;
        acc.creditsResetAt = 0;
        acc.stripeSubscriptionId = "";
      }
    }
    if (t >= (acc.creditsResetAt || 0)) {
      /* v218 (C-07): só recarrega a cota mensal com a assinatura em dia (active/trialing).
         Em atraso (past_due) a cota zera e é conferida de novo no dia seguinte. */
      if (acc.status === "active" || acc.status === "trialing") {
        const plan = planById(acc.planId) || freePlan();
        const seats = plan.perSeat ? Math.max(plan.minSeats, acc.seats || 1) : 1;
        acc.monthlyCredits = acc.status === "trialing" ? config().trial.credits : plan.limits.aiCreditsMonthly * seats;
        acc.creditsResetAt = t + 30 * DAY;
      } else {
        acc.monthlyCredits = 0;
        acc.creditsResetAt = t + DAY;
      }
    }
  }

  function addInterval(ts, interval) {
    const d = new Date(ts);
    if (interval === "year") d.setFullYear(d.getFullYear() + 1);
    else d.setMonth(d.getMonth() + 1);
    return d.getTime();
  }

  /** Dono do time (pagador) quando o usuário é membro de um plano por assento. */
  function teamOwnerFor(user) {
    const email = String(user?.email || "").toLowerCase();
    if (!email) return null;
    /* v218 (A-14): assento do Team só para e-mail confirmado — quem cadastra o e-mail
       de outra pessoa sem confirmá-lo não "herda" o plano pago da equipe. */
    if (!(user.emailVerified === true || user.googleSub)) return null;
    const b = store();
    for (const acc of Object.values(b.accounts)) {
      if (acc.userId === user.id || !Array.isArray(acc.teamMembers) || !acc.teamMembers.includes(email)) continue;
      reconcile(acc);
      const plan = planById(acc.planId);
      if (plan && plan.perSeat && acc.planId !== "free") return acc;
    }
    return null;
  }

  function entitlement(user) {
    if (!user) return null;
    if (config().exemptSuperAdmin && isSuperAdminEmail(user.email)) {
      const best = [...config().plans].sort((a, b) => b.order - a.order)[0];
      return { exempt: true, payerId: user.id, plan: { ...best, limits: { projects: UNLIMITED, personalProjects: UNLIMITED, storageMb: UNLIMITED, fileMb: UNLIMITED, collaborators: UNLIMITED, aiCreditsMonthly: 0 }, features: { customLogo: true, bizagiSimulation: true, byok: true, whatsappChip: true } }, acc: account(user.id), source: "exempt" };
    }
    const own = account(user.id);
    const ownPlan = planById(own.planId) || freePlan();
    if (own.planId === "free") {
      const team = teamOwnerFor(user);
      if (team) return { exempt: false, payerId: team.userId, plan: planById(team.planId), acc: team, ownAcc: own, source: "team" };
    }
    return { exempt: false, payerId: user.id, plan: ownPlan, acc: own, ownAcc: own, source: "own" };
  }

  const balanceOf = acc => Math.max(0, (acc.monthlyCredits || 0)) + Math.max(0, (acc.bonusCredits || 0));

  function storageUsedBytes(userId) {
    const db = getDb();
    const owned = new Set(Object.values(db.trips || {}).filter(t => t && t.ownerId === userId).map(t => t.id));
    let sum = 0;
    for (const a of Object.values(db.attachments || {})) if (a && owned.has(a.tripId)) sum += Number(a.size) || 0;
    return sum;
  }
  const jsonBytes = v => { try { return Buffer.byteLength(JSON.stringify(v ?? null), "utf8"); } catch { return 0; } };
  function attachmentCategory(a) {
    const mt = String(a?.mimeType || "").toLowerCase();
    const name = String(a?.fileName || "").toLowerCase();
    if (mt.startsWith("image/")) return "images";
    if (mt.startsWith("audio/") || mt.startsWith("video/")) return "media";
    if (/pdf|word|document|sheet|excel|presentation|powerpoint|text\/|csv|rtf|opendocument/.test(mt) || /\.(pdf|docx?|xlsx?|pptx?|csv|txt|odt|ods|odp|rtf)$/.test(name)) return "documents";
    return "files";
  }
  /** Uso de um projeto por tipo + total da conta do dono comparado ao limite do plano dele. */
  function storageBreakdown(trip) {
    const db = getDb();
    const data = trip.data || {};
    const cats = { documents: 0, images: 0, media: 0, files: 0, cards: 0, docs: 0, data: 0 };
    for (const a of Object.values(db.attachments || {})) {
      if (a && a.tripId === trip.id) cats[attachmentCategory(a)] += Number(a.size) || 0;
    }
    cats.cards = jsonBytes(data.activities) + jsonBytes(data.trash);
    cats.docs = jsonBytes(data.richDocs);
    cats.data = Math.max(0, jsonBytes(data) - cats.cards - cats.docs);
    const projectBytes = Object.values(cats).reduce((s, n) => s + n, 0);
    const owner = db.users?.[trip.ownerId] || null;
    const ent = owner ? entitlement(owner) : null;
    let ownerTotal = 0;
    for (const t of Object.values(db.trips || {})) {
      if (t && t.ownerId === trip.ownerId && !t.deletedAt) ownerTotal += jsonBytes(t.data);
    }
    ownerTotal += storageUsedBytes(trip.ownerId);
    const limitMb = ent ? ent.plan.limits.storageMb : UNLIMITED;
    const unlimited = !ent || ent.exempt || limitMb === UNLIMITED || limitMb < 0;
    return {
      ok: true,
      tripId: trip.id,
      categories: cats,
      projectBytes,
      otherProjectsBytes: Math.max(0, ownerTotal - projectBytes),
      accountBytes: ownerTotal,
      limitBytes: unlimited ? 0 : limitMb * 1048576,
      unlimited,
      planName: ent ? (ent.plan.name || ent.plan.id) : "",
      warn: { warnPct: config().storageWarnPct, alertPct: config().storageAlertPct }
    };
  }

  function projectCounts(userId) {
    const db = getDb();
    let pro = 0, personal = 0;
    for (const t of Object.values(db.trips || {})) {
      if (!t || t.ownerId !== userId || t.deletedAt) continue;
      if (t.mode === "professional") pro++; else personal++;
    }
    return { pro, personal };
  }

  const within = (limit, used) => limit === UNLIMITED || limit < 0 || used < limit;

  function paywall(code, error, extra = {}) {
    const suggested = [...config().plans].filter(p => p.active && p.id !== "free" && !p.perSeat).sort((a, b) => a.order - b.order)[0];
    return { status: 402, body: { ok: false, code, error, paywall: { reason: code, suggestedPlanId: suggested?.id || "", ...extra } } };
  }

  /* ---------- Portões (chamados pelas rotas existentes) ---------- */
  function checkProjectCreate(user, mode) {
    const ent = entitlement(user);
    if (!ent || ent.exempt) return null;
    const counts = projectCounts(user.id);
    const isPro = mode === "professional";
    const limit = isPro ? ent.plan.limits.projects : ent.plan.limits.personalProjects;
    const used = isPro ? counts.pro : counts.personal;
    if (within(limit, used)) return null;
    return paywall("PROJECT_LIMIT", "Limite de projetos do seu plano atingido.", { limit, used, mode: isPro ? "professional" : "personal", planId: ent.plan.id });
  }

  function checkCollaborator(ownerUser, trip) {
    const ent = entitlement(ownerUser);
    if (!ent || ent.exempt) return null;
    const db = getDb();
    const used = (db.shares || []).filter(s => s.tripId === trip.id && s.status !== "declined").length;
    const limit = ent.plan.limits.collaborators;
    if (within(limit, used)) return null;
    return paywall("COLLAB_LIMIT", "Limite de colaboradores por projeto do seu plano atingido.", { limit, used, planId: ent.plan.id });
  }

  function checkStorage(ownerUser, addBytes) {
    const ent = entitlement(ownerUser);
    if (!ent || ent.exempt) return null;
    const limitMb = ent.plan.limits.storageMb;
    if (limitMb === UNLIMITED || limitMb < 0) return null;
    const used = storageUsedBytes(ownerUser.id);
    if (used + addBytes <= limitMb * 1024 * 1024) return null;
    return paywall("STORAGE_LIMIT", "Espaço de armazenamento do seu plano esgotado.", { limitMb, usedMb: Math.round(used / 1048576 * 10) / 10, planId: ent.plan.id });
  }

  /* v180: tamanho máximo de um anexo pelo plano do dono do projeto (abre a janela de upgrade) */
  function fileLimitMb(ownerUser) {
    const ent = entitlement(ownerUser);
    if (!ent || ent.exempt) return FILE_HARD_MAX_MB;
    const mb = Number(ent.plan.limits.fileMb);
    if (!Number.isFinite(mb)) return 10;
    return mb < 0 ? FILE_HARD_MAX_MB : Math.min(mb, FILE_HARD_MAX_MB);
  }
  function checkFileSize(ownerUser, bytes) {
    const limitMb = fileLimitMb(ownerUser);
    if (bytes <= limitMb * 1048576) return null;
    const ent = entitlement(ownerUser);
    const ladder = [...config().plans].filter(p => p.active && p.id !== "free")
      .sort((a, b) => a.order - b.order)
      .map(p => ({ id: p.id, name: p.name, fileMb: p.limits.fileMb < 0 ? FILE_HARD_MAX_MB : p.limits.fileMb }));
    const fits = ladder.find(p => p.fileMb * 1048576 >= bytes);
    const gate = paywall("FILE_LIMIT", `Arquivo maior que o limite do plano (${limitMb} MB por arquivo).`, {
      limitMb, fileMb: Math.round(bytes / 1048576 * 10) / 10, planId: ent?.plan?.id || "free", planName: ent?.plan?.name || "Free", plans: ladder
    });
    if (fits) gate.body.paywall.suggestedPlanId = fits.id;
    return gate;
  }

  /** Antes da rota de IA: confere saldo e prepara a cobrança no contexto da requisição. */
  function aiPrecheck(req, pathname) {
    const action = aiActionFor(req.method, pathname);
    if (!action) return null;
    const auth = getAuthUser(req);
    if (!auth) return null; // a própria rota responde 401
    const ent = entitlement(auth.user);
    const costs = config().aiCosts;
    const cost = Number.isFinite(costs[action]) ? costs[action] : (costs.default ?? 1);
    const ownKey = String(getUserOwnGeminiKey(auth.user) || "").trim();
    const byok = Boolean(ownKey) && Boolean(ent.plan.features.byok);
    const pending = { userId: auth.user.id, payerId: ent.payerId, action, cost, ownKey, byok, exempt: ent.exempt, charged: false, chargedCredits: 0, costUsd: 0, ledgerEntry: null };
    if (!ent.exempt && !byok && cost > 0 && balanceOf(ent.acc) < cost) {
      return { gate: paywall("AI_CREDITS", "Créditos de IA insuficientes.", { action, cost, balance: balanceOf(ent.acc), planId: ent.plan.id, welcomePending: Math.max(0, Number((ent.ownAcc || ent.acc).welcomePending) || 0) }) };
    }
    als.enterWith(pending);
    return { pending };
  }

  /* v150: custo real em US$ a partir dos tokens que o Gemini informa. */
  function costUsdOf(usage) {
    const m = config().metering || defaultConfig().metering;
    const tin = Math.max(0, Number(usage?.promptTokenCount) || 0);
    const tout = Math.max(0, Number(usage?.candidatesTokenCount) || 0) + Math.max(0, Number(usage?.thoughtsTokenCount) || 0);
    return (tin * m.inputUsdPerM + tout * m.outputUsdPerM) / 1e6;
  }
  /** Créditos a cobrar: o maior entre o mínimo da ação e o custo real convertido. */
  function meteredCredits(minCost, costUsd) {
    const m = config().metering || defaultConfig().metering;
    if (!m.enabled || !(costUsd > 0)) return minCost;
    return Math.max(minCost, Math.ceil((costUsd * m.usdBrl) / m.creditCostBrl));
  }
  /** Debita até o saldo disponível (mensal primeiro, depois bônus); nunca fica negativo. */
  function debit(acc, credits) {
    let rest = Math.max(0, credits);
    const fromMonthly = Math.min(rest, Math.max(0, acc.monthlyCredits || 0));
    acc.monthlyCredits = (acc.monthlyCredits || 0) - fromMonthly;
    rest -= fromMonthly;
    const fromBonus = Math.min(rest, Math.max(0, acc.bonusCredits || 0));
    acc.bonusCredits = Math.max(0, (acc.bonusCredits || 0) - fromBonus);
    return fromMonthly + fromBonus;
  }
  const currentAction = () => (als.getStore() ? als.getStore().action : "");
  /** Soma o uso de cada chamada ao Gemini da requisição atual (antes do onAiSuccess). */
  function addAiUsage(usage) {
    const p = als.getStore();
    if (p) p.costUsd = (p.costUsd || 0) + costUsdOf(usage);
  }
  /** Chamado após cada resposta bem-sucedida do Gemini: a requisição paga o mínimo
      da ação ou o uso real (o que for maior); chamadas extras cobram só a diferença. */
  function onAiSuccess(apiKey) {
    const p = als.getStore();
    if (!p) return;
    if (p.exempt || p.cost <= 0) { p.charged = true; return; }
    if (p.byok && apiKey && apiKey === p.ownKey) { p.charged = true; return; }
    const target = meteredCredits(p.cost, p.costUsd || 0);
    const delta = target - (p.chargedCredits || 0);
    p.charged = true;
    if (delta <= 0) return;
    const acc = account(p.payerId);
    const took = debit(acc, delta);
    p.chargedCredits = (p.chargedCredits || 0) + delta;
    const b = store();
    const costUsd = Math.round((p.costUsd || 0) * 1e6) / 1e6;
    if (p.ledgerEntry) { p.ledgerEntry.credits = p.chargedCredits; p.ledgerEntry.costUsd = costUsd; if (took < delta) p.ledgerEntry.short = (p.ledgerEntry.short || 0) + (delta - took); }
    else {
      p.ledgerEntry = { ts: now(), userId: p.userId, payerId: p.payerId, action: p.action, credits: p.chargedCredits, costUsd, ...(took < delta ? { short: delta - took } : {}) };
      b.ledger.push(p.ledgerEntry);
      if (b.ledger.length > LEDGER_MAX) b.ledger.splice(0, b.ledger.length - LEDGER_MAX);
    }
    saveDb();
  }

  /** v218 (A-13): a tarefa de IA em andamento ainda tem saldo para a próxima chamada?
      (atas longas fazem várias chamadas; o débito é medido a cada resposta) */
  function aiBudgetLeft() {
    const p = als.getStore();
    if (!p || p.exempt || p.byok || !(p.cost > 0)) return true;
    return balanceOf(account(p.payerId)) > 0;
  }

  /** Débito direto (fora de uma requisição /api/ai, ex.: Copiloto WhatsApp). */
  function balanceFor(user) {
    const ent = entitlement(user);
    return ent ? { exempt: ent.exempt, payerId: ent.payerId, balance: balanceOf(ent.acc), planId: ent.plan.id, byok: Boolean(ent.plan.features.byok) } : null;
  }
  function costOf(action) {
    const costs = config().aiCosts;
    if (Number.isFinite(costs[action])) return costs[action];
    // Configuração salva antes da ação existir: usa o custo padrão da ação
    const def = defaultConfig().aiCosts;
    return Number.isFinite(def[action]) ? def[action] : (costs.default ?? 1);
  }
  /** costUsd (opcional): custo real das chamadas já feitas — cobra o maior entre mínimo e uso real. */
  function chargeCredits(user, action, cost, costUsd = 0) {
    const ent = entitlement(user);
    if (!ent) return { ok: false, code: "NO_USER" };
    if (ent.exempt || !(cost > 0)) return { ok: true, charged: 0 };
    const acc = ent.acc;
    if (balanceOf(acc) < cost) return { ok: false, code: "AI_CREDITS", balance: balanceOf(acc), cost };
    const total = meteredCredits(cost, costUsd);
    const took = debit(acc, total);
    cost = total;
    const b = store();
    b.ledger.push({ ts: now(), userId: user.id, payerId: ent.payerId, action, credits: cost, ...(costUsd > 0 ? { costUsd: Math.round(costUsd * 1e6) / 1e6 } : {}), ...(took < cost ? { short: cost - took } : {}) });
    if (b.ledger.length > LEDGER_MAX) b.ledger.splice(0, b.ledger.length - LEDGER_MAX);
    saveDb();
    return { ok: true, charged: cost, balance: balanceOf(acc) };
  }
  /** Recurso liberado pelo plano ou por add-on avulso da conta (ex.: whatsappChip). */
  function hasFeature(user, feature) {
    const ent = entitlement(user);
    if (!ent) return false;
    if (ent.exempt) return true;
    if (ent.plan.features && ent.plan.features[feature]) return true;
    const own = ent.ownAcc || ent.acc;
    return Boolean(own && own.addons && own.addons[feature]);
  }
  function featurePaywall(feature) {
    return paywall(feature === "whatsappChip" ? "WHATSAPP_CHIP" : "FEATURE_LOCKED", "Recurso disponível como add-on pago.", { feature });
  }

  /** v153: libera os créditos de boas-vindas retidos (e-mail confirmado). Retorna quantos liberou. */
  function releaseWelcome(user) {
    if (!user) return 0;
    const acc = account(user.id);
    const n = Math.max(0, Number(acc.welcomePending) || 0);
    if (!n) return 0;
    acc.bonusCredits = (acc.bonusCredits || 0) + n;
    acc.welcomePending = 0;
    acc.welcomeGranted = true;
    saveDb();
    return n;
  }

  function onRegister(user, refCode) {
    const acc = account(user.id);
    const cfg = config();
    const code = String(refCode || "").trim().toUpperCase();
    if (!code || !cfg.referral.enabled) return;
    const b = store();
    const refAcc = Object.values(b.accounts).find(a => a.referralCode === code && a.userId !== user.id);
    if (!refAcc || acc.referredBy) return;
    acc.referredBy = refAcc.userId;
    // v150: com requirePayment, os bônus só saem no primeiro pagamento do indicado (evita contas falsas)
    if (cfg.referral.requirePayment) {
      b.referrals.push({ ts: now(), referrerId: refAcc.userId, referredId: user.id, rewarded: false, pending: true });
      return;
    }
    acc.bonusCredits += cfg.referral.referredCredits;
    const monthAgo = now() - 30 * DAY;
    const recent = b.referrals.filter(r => r.referrerId === refAcc.userId && r.ts >= monthAgo).length;
    const rewarded = recent < cfg.referral.maxPerMonth;
    if (rewarded) refAcc.bonusCredits += cfg.referral.referrerCredits;
    b.referrals.push({ ts: now(), referrerId: refAcc.userId, referredId: user.id, rewarded });
  }

  /* ---------- Visões públicas ---------- */
  function publicPlan(p) {
    return {
      id: p.id, name: p.name, order: p.order, highlight: p.highlight, perSeat: p.perSeat, minSeats: p.minSeats,
      tagline: p.tagline, extraBullets: p.extraBullets.split(/\r?\n/).map(s => s.trim()).filter(Boolean),
      prices: p.prices, limits: p.limits, features: p.features
    };
  }
  function publicPricing() {
    const cfg = config();
    const founderLeft = Math.max(0, cfg.founder.seats - cfg.founder.sold);
    return {
      ok: true,
      currencies: CURRENCIES,
      defaultCurrencyByLang: cfg.defaultCurrencyByLang,
      plans: cfg.plans.filter(p => p.active).map(publicPlan),
      packs: cfg.packs.filter(k => k.active),
      aiCosts: cfg.aiCosts,
      welcomeCredits: cfg.welcomeCredits,
      trial: cfg.trial.enabled && cfg.trial.days > 0 ? { planId: cfg.trial.planId, days: cfg.trial.days, credits: cfg.trial.credits } : null,
      referral: cfg.referral.enabled ? { referrerCredits: cfg.referral.referrerCredits, referredCredits: cfg.referral.referredCredits } : null,
      founder: cfg.founder.enabled && founderLeft > 0 ? { planId: cfg.founder.planId, prices: cfg.founder.prices, seatsLeft: founderLeft, seats: cfg.founder.seats } : null,
      checkoutMode: cfg.simulatedCheckout ? "simulated" : (ctx.gateway && ctx.gateway.configured() ? "gateway" : "unavailable")
    };
  }

  function meView(user) {
    const ent = entitlement(user);
    const acc = ent.acc;
    const counts = projectCounts(user.id);
    const used = storageUsedBytes(user.id);
    const own = ent.ownAcc || acc;
    return {
      ok: true,
      exempt: ent.exempt,
      source: ent.source,
      plan: publicPlan(ent.plan),
      subscription: {
        planId: own.planId, status: own.status, interval: own.interval, currency: own.currency, seats: own.seats,
        periodEnd: own.periodEnd, cancelAtPeriodEnd: own.cancelAtPeriodEnd, lifetime: own.lifetime, trialUsed: own.trialUsed,
        simulated: Boolean(own.simulated),
        gateway: own.gateway || "",
        pastDue: own.status === "past_due"
      },
      portal: Boolean(own.stripeCustomerId && gatewayReady()),
      credits: { monthly: Math.max(0, acc.monthlyCredits || 0), bonus: Math.max(0, acc.bonusCredits || 0), balance: balanceOf(acc), resetAt: acc.creditsResetAt, monthlyQuota: ent.plan.limits.aiCreditsMonthly, welcomePending: Math.max(0, Number(own.welcomePending) || 0) },
      usage: {
        storageBytes: used, storageLimitMb: ent.plan.limits.storageMb,
        projects: counts.pro, projectsLimit: ent.plan.limits.projects,
        personalProjects: counts.personal, personalProjectsLimit: ent.plan.limits.personalProjects,
        collaboratorsLimit: ent.plan.limits.collaborators
      },
      addons: { ...((own && own.addons) || {}) },
      byokActive: Boolean(String(getUserOwnGeminiKey(user) || "").trim()) && Boolean(ent.plan.features.byok),
      team: { members: own.teamMembers || [], seats: own.seats || 1, ownerId: ent.source === "team" ? ent.payerId : "" },
      referral: { code: own.referralCode, enabled: config().referral.enabled, count: store().referrals.filter(r => r.referrerId === user.id).length },
      warn: { warnPct: config().storageWarnPct, alertPct: config().storageAlertPct }
    };
  }

  /* ---------- Checkout ---------- */
  const gatewayReady = () => Boolean(ctx.gateway && ctx.gateway.configured());
  const baseUrl = req => String((ctx.getAppBaseUrl && ctx.getAppBaseUrl(req)) || "").replace(/\/+$/, "");
  function productName(co) {
    const plan = co.planId ? planById(co.planId) : null;
    if (co.kind === "pack") return `Ziza · ${co.credits} AI credits`;
    if (co.kind === "founder") return `Ziza ${plan ? plan.name : co.planId} · Lifetime`;
    return `Ziza ${plan ? plan.name : co.planId} · ${co.interval === "year" ? "Annual" : "Monthly"}`;
  }
  async function startGatewayCheckout(req, user, co) {
    const base = baseUrl(req);
    const out = await ctx.gateway.createCheckout({
      co, user, plan: co.planId ? planById(co.planId) : null, acc: account(user.id), productName: productName(co),
      successUrl: `${base}/?billing=success&co=${co.id}`,
      cancelUrl: `${base}/?billing=cancel&co=${co.id}`
    });
    co.gateway = "stripe";
    co.sessionId = out.sessionId;
    co.redirectUrl = out.redirectUrl;
    return co;
  }
  function priceFor(kind, item, interval, currency, seats) {
    if (kind === "pack") return item.prices[currency];
    if (kind === "founder") return item.prices[currency];
    const base = item.prices[currency][interval === "year" ? "year" : "month"];
    return Math.round(base * (item.perSeat ? seats : 1) * 100) / 100;
  }

  function createCheckout(user, body) {
    const cfg = config();
    const kind = ["plan", "pack", "founder"].includes(body.kind) ? body.kind : "plan";
    const currency = CURRENCIES.includes(body.currency) ? body.currency : "USD";
    const interval = body.interval === "year" ? "year" : "month";
    let item = null, seats = 1, planId = "";
    if (kind === "plan") {
      item = planById(slug(body.planId));
      if (!item || !item.active || item.id === "free") return { status: 400, body: { ok: false, error: "Plano inválido." } };
      seats = item.perSeat ? Math.max(item.minSeats, int(body.seats, item.minSeats, 1, 1000)) : 1;
      planId = item.id;
    } else if (kind === "pack") {
      item = cfg.packs.find(k => k.id === slug(body.packId) && k.active);
      if (!item) return { status: 400, body: { ok: false, error: "Pacote inválido." } };
    } else {
      if (!cfg.founder.enabled || cfg.founder.sold >= cfg.founder.seats) return { status: 400, body: { ok: false, error: "Oferta de fundador encerrada." } };
      item = cfg.founder;
      planId = cfg.founder.planId;
    }
    const amount = priceFor(kind, item, interval, currency, seats);
    const method = ["pix", "card"].includes(body.method) ? body.method : "card";
    const co = {
      id: "co_" + crypto.randomBytes(9).toString("hex"),
      userId: user.id, kind, planId, packId: kind === "pack" ? item.id : "", credits: kind === "pack" ? item.credits : 0,
      interval: kind === "plan" ? interval : (kind === "founder" ? "lifetime" : ""), seats, currency, amount, method,
      status: "pending", createdAt: now(), mode: cfg.simulatedCheckout ? "simulated" : "gateway"
    };
    if (!cfg.simulatedCheckout) {
      if (!ctx.gateway || !ctx.gateway.configured()) {
        return { status: 503, body: { ok: false, code: "GATEWAY_UNAVAILABLE", error: "Pagamentos temporariamente indisponíveis." } };
      }
    }
    store().checkouts[co.id] = co;
    pruneCheckouts();
    return { status: 201, body: { ok: true, checkout: co } };
  }

  function pruneCheckouts() {
    const b = store();
    const cutoff = now() - 7 * DAY;
    for (const [id, c] of Object.entries(b.checkouts)) if (c.createdAt < cutoff && c.status !== "paid") delete b.checkouts[id];
  }

  /** v150: libera o bônus de indicação pendente no primeiro pagamento do indicado. */
  function releaseReferral(userId) {
    const b = store();
    const cfg = config();
    const ref = b.referrals.find(r => r.referredId === userId && r.pending);
    if (!ref) return;
    ref.pending = false;
    ref.paidAt = now();
    const acc = account(userId);
    acc.bonusCredits = (acc.bonusCredits || 0) + cfg.referral.referredCredits;
    const monthAgo = now() - 30 * DAY;
    const recent = b.referrals.filter(r => r !== ref && r.referrerId === ref.referrerId && r.rewarded && (r.paidAt || r.ts) >= monthAgo).length;
    ref.rewarded = recent < cfg.referral.maxPerMonth;
    if (ref.rewarded) { const refAcc = account(ref.referrerId); refAcc.bonusCredits = (refAcc.bonusCredits || 0) + cfg.referral.referrerCredits; }
  }

  /** Aplica um pagamento aprovado (simulado agora; webhook do gateway depois). */
  function applyPaidCheckout(co) {
    if (co.status === "paid") return;
    co.status = "paid";
    co.paidAt = now();
    const acc = account(co.userId);
    try { releaseReferral(co.userId); } catch {}
    if (co.kind === "pack") {
      acc.bonusCredits = (acc.bonusCredits || 0) + co.credits;
    } else {
      const plan = planById(co.planId);
      acc.planId = co.planId;
      acc.status = "active";
      acc.currency = co.currency;
      acc.seats = co.seats || 1;
      acc.cancelAtPeriodEnd = false;
      acc.simulated = co.mode === "simulated";
      acc.periodStart = now();
      if (co.kind === "founder") {
        acc.lifetime = true;
        acc.interval = "lifetime";
        acc.periodEnd = null;
        config().founder.sold += 1;
      } else {
        acc.lifetime = false;
        acc.interval = co.interval;
        acc.periodEnd = addInterval(acc.periodStart, co.interval);
      }
      acc.monthlyCredits = (plan?.limits.aiCreditsMonthly || 0) * (plan?.perSeat ? acc.seats : 1);
      acc.creditsResetAt = now() + 30 * DAY;
    }
    const b = store();
    b.payments.push({ id: co.id, ts: co.paidAt, userId: co.userId, kind: co.kind, planId: co.planId, packId: co.packId, interval: co.interval, seats: co.seats, currency: co.currency, amount: co.amount, method: co.method, mode: co.mode });
    if (b.payments.length > PAYMENTS_MAX) b.payments.splice(0, b.payments.length - PAYMENTS_MAX);
  }

  /* ---------- Estatísticas (Super Admin) ---------- */
  function adminOverview() {
    const db = getDb();
    const b = store();
    const t = now();
    const byPlan = {};
    const mrr = { BRL: 0, USD: 0 };
    const accounts = [];
    for (const u of Object.values(db.users || {})) {
      if (!u || !u.id) continue;
      const acc = account(u.id);
      byPlan[acc.planId] = (byPlan[acc.planId] || 0) + 1;
      const plan = planById(acc.planId);
      if (plan && acc.planId !== "free" && acc.status === "active" && !acc.lifetime && acc.currency) {
        const p = plan.prices[acc.currency];
        const seats = plan.perSeat ? acc.seats : 1;
        mrr[acc.currency] += (acc.interval === "year" ? p.year / 12 : p.month) * seats;
      }
      accounts.push({
        userId: u.id, name: u.name || "", email: u.email || "", planId: acc.planId, status: acc.status, interval: acc.interval,
        periodEnd: acc.periodEnd, balance: balanceOf(acc), storageMb: Math.round(storageUsedBytes(u.id) / 1048576 * 10) / 10,
        simulated: Boolean(acc.simulated), lifetime: acc.lifetime
      });
    }
    const since = t - 30 * DAY;
    const usage = {};
    let creditsUsed = 0;
    // v150: custo real (US$) por ação e por usuário, a partir do livro de créditos
    const costByAction = {};
    const costByUser = {};
    let costUsd30 = 0;
    for (const e of b.ledger) {
      if (e.ts < since) continue;
      usage[e.action] = (usage[e.action] || 0) + e.credits;
      creditsUsed += e.credits;
      const c = Number(e.costUsd) || 0;
      const a = costByAction[e.action] || (costByAction[e.action] = { n: 0, credits: 0, usd: 0 });
      a.n += 1; a.credits += e.credits; a.usd += c;
      const uu = costByUser[e.payerId || e.userId] || (costByUser[e.payerId || e.userId] = { n: 0, credits: 0, usd: 0 });
      uu.n += 1; uu.credits += e.credits; uu.usd += c;
      costUsd30 += c;
    }
    const mt = config().metering || defaultConfig().metering;
    const aiu = db.aiUsage && db.aiUsage.months ? db.aiUsage.months : {};
    const monthKey = new Date(t).toISOString().slice(0, 7);
    const sysMonth = aiu[monthKey] || {};
    const topUsers = Object.entries(costByUser).sort((x, y) => y[1].usd - x[1].usd || y[1].credits - x[1].credits).slice(0, 10).map(([id, v]) => {
      const u = (db.users || {})[id] || {};
      return { userId: id, name: u.name || "", email: u.email || "", planId: account(id).planId, calls: v.n, credits: v.credits, costBrl: Math.round(v.usd * mt.usdBrl * 100) / 100 };
    });
    const revenue = { BRL: 0, USD: 0 };
    for (const p of b.payments) if (p.ts >= since && revenue[p.currency] !== undefined) revenue[p.currency] += p.amount;
    accounts.sort((a, c) => (a.planId === "free") - (c.planId === "free") || c.balance - a.balance);
    return {
      ok: true,
      config: b.config,
      defaults: defaultConfig(),
      stats: {
        users: accounts.length, byPlan,
        mrr: { BRL: Math.round(mrr.BRL * 100) / 100, USD: Math.round(mrr.USD * 100) / 100 },
        revenue30d: { BRL: Math.round(revenue.BRL * 100) / 100, USD: Math.round(revenue.USD * 100) / 100 },
        creditsUsed30d: creditsUsed, usageByAction30d: usage,
        aiCost: {
          usdBrl: mt.usdBrl,
          cost30dBrl: Math.round(costUsd30 * mt.usdBrl * 100) / 100,
          systemMonth: { calls: sysMonth.calls || 0, in: sysMonth.in || 0, out: sysMonth.out || 0, think: sysMonth.think || 0, costBrl: Math.round((sysMonth.usd || 0) * mt.usdBrl * 100) / 100 },
          byAction: Object.fromEntries(Object.entries(costByAction).map(([k, v]) => [k, { calls: v.n, credits: v.credits, costBrl: Math.round(v.usd * mt.usdBrl * 100) / 100 }])),
          topUsers
        },
        payments30d: b.payments.filter(p => p.ts >= since).length,
        referrals: b.referrals.length
      },
      accounts: accounts.slice(0, 500),
      recentPayments: b.payments.slice(-50).reverse(),
      gatewayConfigured: gatewayReady(),
      gateway: gatewayReady() ? { name: "stripe", live: Boolean(ctx.gateway.liveMode && ctx.gateway.liveMode()) } : null
    };
  }

  /* ---------- Rotas ---------- */
  async function handle(req, res, pathname) {
    if (pathname === "/api/billing/public" && req.method === "GET") {
      return sendJson(res, 200, publicPricing()), true;
    }
    if ((pathname === "/api/billing/webhook" || pathname === "/api/billing/stripe/webhook") && req.method === "POST") {
      if (ctx.gateway) {
        const out = await ctx.gateway.handleWebhook(req, { applyPaidCheckout, store, saveDb, account, planById, now });
        return sendJson(res, out.status || 200, out.body || { ok: true }), true;
      }
      return sendJson(res, 501, { ok: false, error: "Gateway de pagamento ainda não configurado." }), true;
    }

    const isAdmin = pathname.startsWith("/api/admin/billing");
    if (!pathname.startsWith("/api/billing/") && !isAdmin) return false;
    const auth = getAuthUser(req);
    if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." }), true;
    const user = auth.user;

    if (isAdmin) {
      if (!isSuperAdminEmail(user.email)) return sendJson(res, 403, { ok: false, error: "Acesso exclusivo do Super Admin." }), true;
      if (pathname === "/api/admin/billing" && req.method === "GET") return sendJson(res, 200, adminOverview()), true;
      if (pathname === "/api/admin/billing/config" && req.method === "PUT") {
        const body = await readBody(req);
        const b = store();
        const next = body.reset ? defaultConfig() : sanitizeConfig(body.config);
        if (!body.reset) next.founder.sold = Math.max(next.founder.sold, b.config.founder?.sold || 0);
        b.config = next;
        saveDb();
        if (ctx.auditLog) ctx.auditLog("billing.config_updated", { userId: user.id, email: user.email, detail: body.reset ? "reset" : "update" });
        return sendJson(res, 200, { ok: true, config: b.config }), true;
      }
      if (pathname === "/api/admin/billing/grant" && req.method === "POST") {
        const body = await readBody(req);
        const db = getDb();
        const target = body.userId ? db.users[body.userId] : (body.email ? findUserByAnyEmail(String(body.email).trim().toLowerCase()) : null);
        if (!target) return sendJson(res, 404, { ok: false, error: "Usuário não encontrado." }), true;
        const acc = account(target.id);
        const credits = int(body.credits, 0, -1e6, 1e6);
        if (credits) acc.bonusCredits = Math.max(0, (acc.bonusCredits || 0) + credits);
        if (body.addons && typeof body.addons === "object") {
          acc.addons = acc.addons && typeof acc.addons === "object" ? acc.addons : {};
          for (const [k, v] of Object.entries(body.addons)) {
            const key = String(k).replace(/[^a-zA-Z0-9]/g, "").slice(0, 32);
            if (key) acc.addons[key] = Boolean(v);
          }
        }
        if (body.planId) {
          const plan = planById(slug(body.planId));
          if (!plan) return sendJson(res, 400, { ok: false, error: "Plano inválido." }), true;
          const days = int(body.days, 30, 0, 3650);
          acc.planId = plan.id;
          acc.status = "active";
          acc.cancelAtPeriodEnd = false;
          acc.simulated = false;
          acc.lifetime = plan.id !== "free" && days === 0;
          acc.interval = acc.lifetime ? "lifetime" : "month";
          acc.periodStart = now();
          acc.periodEnd = plan.id === "free" || acc.lifetime ? null : now() + days * DAY;
          acc.seats = plan.perSeat ? Math.max(plan.minSeats, int(body.seats, plan.minSeats, 1, 1000)) : 1;
          acc.creditsResetAt = 0;
          reconcile(acc);
        }
        saveDb();
        if (ctx.auditLog) ctx.auditLog("billing.grant", { userId: user.id, email: user.email, detail: `${target.email}: ${credits} créditos${body.planId ? `, plano ${body.planId}` : ""}` });
        return sendJson(res, 200, { ok: true, account: meView(target) }), true;
      }
      return false;
    }

    if (pathname === "/api/billing/me" && req.method === "GET") return sendJson(res, 200, meView(user)), true;

    // v132: armazenamento do projeto por tipo (barra em Documentos e Gestão)
    if (pathname === "/api/billing/storage" && req.method === "GET") {
      const tripId = String(new URL(req.url, "http://x").searchParams.get("tripId") || "");
      const trip = getDb().trips?.[tripId];
      const access = trip && ctx.getTripAccess ? ctx.getTripAccess(trip, user) : (trip && trip.ownerId === user.id ? "owner" : null);
      if (!trip || !access) return sendJson(res, 404, { ok: false, error: "Projeto não encontrado." }), true;
      return sendJson(res, 200, storageBreakdown(trip)), true;
    }

    if (pathname === "/api/billing/checkout" && req.method === "POST") {
      const body = await readBody(req);
      const out = createCheckout(user, body);
      if (out.status === 201 && out.body.checkout.mode === "gateway") {
        try {
          await startGatewayCheckout(req, user, out.body.checkout);
        } catch (err) {
          delete store().checkouts[out.body.checkout.id];
          if (ctx.auditLog) ctx.auditLog("billing.gateway_error", { userId: user.id, detail: String(err.message || err).slice(0, 200) });
          return sendJson(res, 502, { ok: false, code: "GATEWAY_ERROR", error: "Não foi possível abrir o pagamento agora. Tente novamente em instantes." }), true;
        }
      }
      if (out.status === 201) saveDb();
      return sendJson(res, out.status, out.body), true;
    }

    const coStatus = pathname.match(/^\/api\/billing\/checkout\/(co_[a-f0-9]+)$/);
    if (coStatus && req.method === "GET") {
      const co = store().checkouts[coStatus[1]];
      if (!co || co.userId !== user.id) return sendJson(res, 404, { ok: false, error: "Checkout não encontrado." }), true;
      return sendJson(res, 200, { ok: true, checkout: { id: co.id, status: co.status, kind: co.kind, planId: co.planId, credits: co.credits }, billing: meView(user) }), true;
    }

    if (pathname === "/api/billing/portal" && req.method === "POST") {
      const acc = account(user.id);
      if (!acc.stripeCustomerId || !gatewayReady()) return sendJson(res, 400, { ok: false, error: "Nenhum pagamento registrado no Stripe." }), true;
      try {
        const url = await ctx.gateway.createPortal(acc.stripeCustomerId, `${baseUrl(req)}/?billing=portal`);
        return sendJson(res, 200, { ok: true, url }), true;
      } catch {
        return sendJson(res, 502, { ok: false, code: "GATEWAY_ERROR", error: "Não foi possível abrir o portal de pagamentos agora." }), true;
      }
    }

    const simMatch = pathname.match(/^\/api\/billing\/checkout\/(co_[a-f0-9]+)\/simulate$/);
    if (simMatch && req.method === "POST") {
      const co = store().checkouts[simMatch[1]];
      if (!co || co.userId !== user.id) return sendJson(res, 404, { ok: false, error: "Checkout não encontrado." }), true;
      if (!config().simulatedCheckout || co.mode !== "simulated") return sendJson(res, 403, { ok: false, error: "Simulação desativada." }), true;
      /* v218 (C-06): com o Stripe configurado ninguém aprova pagamento simulado —
         só o Super Admin, e apenas com chave de teste (sk_test_/rk_test_). */
      if (gatewayReady() && !(isSuperAdminEmail(user.email) && !(ctx.gateway.liveMode && ctx.gateway.liveMode()))) {
        return sendJson(res, 403, { ok: false, code: "SIMULATION_LOCKED", error: "Simulação desativada: pagamentos reais estão ativos." }), true;
      }
      const body = await readBody(req);
      if (body.result === "declined") {
        co.status = "declined";
        saveDb();
        return sendJson(res, 200, { ok: false, code: "PAYMENT_DECLINED", error: "Pagamento recusado (simulação)." }), true;
      }
      applyPaidCheckout(co);
      saveDb();
      return sendJson(res, 200, { ok: true, checkout: co, billing: meView(user) }), true;
    }

    if (pathname === "/api/billing/trial" && req.method === "POST") {
      const cfg = config();
      const acc = account(user.id);
      if (!cfg.trial.enabled || cfg.trial.days <= 0) return sendJson(res, 400, { ok: false, error: "Teste grátis indisponível." }), true;
      if (acc.trialUsed) return sendJson(res, 409, { ok: false, error: "Você já usou o teste grátis." }), true;
      if (acc.planId !== "free") return sendJson(res, 409, { ok: false, error: "Você já tem um plano ativo." }), true;
      acc.planId = cfg.trial.planId;
      acc.status = "trialing";
      acc.trialUsed = true;
      acc.interval = "month";
      acc.periodStart = now();
      acc.periodEnd = now() + cfg.trial.days * DAY;
      acc.cancelAtPeriodEnd = true;
      acc.simulated = false;
      acc.creditsResetAt = 0;
      reconcile(acc);
      saveDb();
      return sendJson(res, 200, { ok: true, billing: meView(user) }), true;
    }

    if ((pathname === "/api/billing/cancel" || pathname === "/api/billing/resume") && req.method === "POST") {
      const acc = account(user.id);
      if (acc.planId === "free" || acc.lifetime) return sendJson(res, 400, { ok: false, error: "Nenhuma assinatura recorrente ativa." }), true;
      const wantCancel = pathname.endsWith("/cancel");
      if (acc.stripeSubscriptionId && gatewayReady()) {
        try { await ctx.gateway.setCancelAtPeriodEnd(acc.stripeSubscriptionId, wantCancel); }
        catch { return sendJson(res, 502, { ok: false, code: "GATEWAY_ERROR", error: "Não foi possível falar com o Stripe agora. Tente novamente." }), true; }
      }
      acc.cancelAtPeriodEnd = wantCancel;
      saveDb();
      return sendJson(res, 200, { ok: true, billing: meView(user) }), true;
    }

    if (pathname === "/api/billing/team" && req.method === "PUT") {
      const acc = account(user.id);
      const plan = planById(acc.planId);
      if (!plan || !plan.perSeat || acc.planId === "free") return sendJson(res, 400, { ok: false, error: "Disponível apenas no plano de equipe." }), true;
      const body = await readBody(req);
      const own = String(user.email || "").toLowerCase();
      const list = [...new Set((Array.isArray(body.members) ? body.members : [])
        .map(e => String(e || "").trim().toLowerCase())
        .filter(e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e !== own))];
      const max = Math.max(0, (acc.seats || 1) - 1);
      if (list.length > max) return sendJson(res, 402, paywall("SEATS_LIMIT", `Seu plano tem ${acc.seats} assento(s).`, { limit: max, used: list.length, planId: plan.id }).body), true;
      acc.teamMembers = list;
      saveDb();
      return sendJson(res, 200, { ok: true, billing: meView(user) }), true;
    }

    return false;
  }

  return {
    handle, aiPrecheck, onAiSuccess, onRegister, releaseWelcome, entitlement, account, meView, publicPricing,
    balanceFor, costOf, chargeCredits, hasFeature, aiBudgetLeft, featurePaywall, costUsdOf, meteredCredits, addAiUsage, currentAction,
    checkProjectCreate, checkCollaborator, checkStorage, checkFileSize, fileLimitMb, applyPaidCheckout, adminOverview, store
  };
}

module.exports = { install, defaultConfig, sanitizeConfig, aiActionFor, UNLIMITED, FILE_HARD_MAX_MB };
