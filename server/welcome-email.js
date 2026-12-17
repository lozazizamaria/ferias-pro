/* v193 — E-mail de boas-vindas do Ziza (7 idiomas, com o logo do app).
 * Montado aqui e enviado pelo server.js (uma vez por conta; o teste do Super Admin usa o mesmo modelo). */
"use strict";

const LANGS = ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"];

function normalizeLang(raw) {
  const s = String(raw || "").trim().toLowerCase().replace(/_/g, "-");
  if (s.startsWith("en")) return "en-US";
  if (s.startsWith("es")) return "es";
  if (s.startsWith("fr")) return "fr";
  if (s.startsWith("it")) return "it";
  if (s.startsWith("de")) return "de";
  if (s.startsWith("zh")) return "zh-CN";
  return "pt-BR";
}

/** Primeiro idioma suportado de um cabeçalho Accept-Language ("" se nenhum). */
function langFromAcceptLanguage(header) {
  for (const part of String(header || "").split(",")) {
    const tag = part.split(";")[0].trim().toLowerCase();
    if (/^(pt|en|es|fr|it|de|zh)\b/.test(tag)) return normalizeLang(tag);
  }
  return "";
}

const COPY = {
  "pt-BR": {
    subject: n => `Bem-vindo ao Ziza, ${n}!`,
    preheader: "Sua conta está pronta. Veja como começar em poucos minutos.",
    heading: "Bem-vindo ao Ziza",
    hi: n => `Olá, ${n}!`,
    intro: "Sua conta está pronta. O Ziza reúne seus projetos, viagens e rotina em um só lugar, no Modo Pessoal ou no Modo Profissional.",
    credits: c => `Você ganhou <b>${c} créditos de IA</b> para começar.`,
    creditsText: c => `Você ganhou ${c} créditos de IA para começar.`,
    stepsTitle: "Para começar",
    steps: [
      ["Crie seu primeiro projeto", "Uma viagem, uma obra, um evento: monte o cronograma em minutos ou descreva o que precisa e deixe a IA montar."],
      ["Fale com o Ziza no WhatsApp", "Mande texto, áudio, foto ou PDF e ele cria ou atualiza seus cartões na hora."],
      ["Conecte o Google Agenda", "Seus projetos aparecem na agenda e ficam sincronizados."],
      ["Convide quem participa", "Compartilhe projetos com a família ou a equipe, como editor ou só para visualizar."]
    ],
    cta: "Abrir o Ziza",
    help: "Dúvidas? Veja o guia",
    helpLink: "Como usar",
    footer: "Você recebeu este e-mail porque criou uma conta no Ziza.",
    test: "E-mail de teste enviado pelo painel do Super Admin. É assim que as contas novas recebem as boas-vindas."
  },
  "en-US": {
    subject: n => `Welcome to Ziza, ${n}!`,
    preheader: "Your account is ready. Here is how to get started in a few minutes.",
    heading: "Welcome to Ziza",
    hi: n => `Hi, ${n}!`,
    intro: "Your account is ready. Ziza brings your projects, trips and routine together in one place, in Personal Mode or Professional Mode.",
    credits: c => `You got <b>${c} AI credits</b> to get started.`,
    creditsText: c => `You got ${c} AI credits to get started.`,
    stepsTitle: "Getting started",
    steps: [
      ["Create your first project", "A trip, a renovation, an event: build the schedule in minutes, or describe what you need and let the AI build it."],
      ["Talk to Ziza on WhatsApp", "Send text, audio, a photo or a PDF and it creates or updates your cards right away."],
      ["Connect Google Calendar", "Your projects show up in your calendar and stay in sync."],
      ["Invite the people involved", "Share projects with family or your team, as editors or view-only."]
    ],
    cta: "Open Ziza",
    help: "Questions? See the guide",
    helpLink: "How to use",
    footer: "You received this email because you created a Ziza account.",
    test: "Test email sent from the Super Admin panel. This is how new accounts are welcomed."
  },
  es: {
    subject: n => `¡Bienvenido a Ziza, ${n}!`,
    preheader: "Tu cuenta está lista. Así puedes empezar en pocos minutos.",
    heading: "Bienvenido a Ziza",
    hi: n => `¡Hola, ${n}!`,
    intro: "Tu cuenta está lista. Ziza reúne tus proyectos, viajes y rutina en un solo lugar, en Modo Personal o Modo Profesional.",
    credits: c => `Recibiste <b>${c} créditos de IA</b> para empezar.`,
    creditsText: c => `Recibiste ${c} créditos de IA para empezar.`,
    stepsTitle: "Para empezar",
    steps: [
      ["Crea tu primer proyecto", "Un viaje, una obra, un evento: arma el cronograma en minutos o describe lo que necesitas y deja que la IA lo arme."],
      ["Habla con Ziza por WhatsApp", "Envía texto, audio, foto o PDF y crea o actualiza tus tarjetas al instante."],
      ["Conecta Google Calendar", "Tus proyectos aparecen en tu calendario y se mantienen sincronizados."],
      ["Invita a quienes participan", "Comparte proyectos con tu familia o tu equipo, como editores o solo lectura."]
    ],
    cta: "Abrir Ziza",
    help: "¿Dudas? Consulta la guía",
    helpLink: "Cómo usar",
    footer: "Recibiste este correo porque creaste una cuenta en Ziza.",
    test: "Correo de prueba enviado desde el panel del Super Admin. Así reciben la bienvenida las cuentas nuevas."
  },
  fr: {
    subject: n => `Bienvenue sur Ziza, ${n} !`,
    preheader: "Votre compte est prêt. Voici comment démarrer en quelques minutes.",
    heading: "Bienvenue sur Ziza",
    hi: n => `Bonjour ${n} !`,
    intro: "Votre compte est prêt. Ziza réunit vos projets, voyages et routine au même endroit, en Mode Personnel ou en Mode Professionnel.",
    credits: c => `Vous avez reçu <b>${c} crédits d'IA</b> pour commencer.`,
    creditsText: c => `Vous avez reçu ${c} crédits d'IA pour commencer.`,
    stepsTitle: "Pour commencer",
    steps: [
      ["Créez votre premier projet", "Un voyage, des travaux, un événement : montez le planning en quelques minutes ou décrivez votre besoin et laissez l'IA le faire."],
      ["Parlez à Ziza sur WhatsApp", "Envoyez un texte, un audio, une photo ou un PDF : il crée ou met à jour vos cartes aussitôt."],
      ["Connectez Google Agenda", "Vos projets apparaissent dans votre agenda et restent synchronisés."],
      ["Invitez les participants", "Partagez vos projets avec votre famille ou votre équipe, en édition ou en lecture seule."]
    ],
    cta: "Ouvrir Ziza",
    help: "Des questions ? Consultez le guide",
    helpLink: "Mode d'emploi",
    footer: "Vous recevez cet e-mail parce que vous avez créé un compte Ziza.",
    test: "E-mail de test envoyé depuis le panneau Super Admin. C'est ainsi que les nouveaux comptes sont accueillis."
  },
  it: {
    subject: n => `Benvenuto su Ziza, ${n}!`,
    preheader: "Il tuo account è pronto. Ecco come iniziare in pochi minuti.",
    heading: "Benvenuto su Ziza",
    hi: n => `Ciao ${n}!`,
    intro: "Il tuo account è pronto. Ziza riunisce progetti, viaggi e routine in un unico posto, in Modalità Personale o Professionale.",
    credits: c => `Hai ricevuto <b>${c} crediti IA</b> per iniziare.`,
    creditsText: c => `Hai ricevuto ${c} crediti IA per iniziare.`,
    stepsTitle: "Per iniziare",
    steps: [
      ["Crea il tuo primo progetto", "Un viaggio, un cantiere, un evento: crea il cronoprogramma in pochi minuti o descrivi ciò che ti serve e lascia fare all'IA."],
      ["Scrivi a Ziza su WhatsApp", "Invia testo, audio, foto o PDF e crea o aggiorna le tue schede all'istante."],
      ["Collega Google Calendar", "I tuoi progetti compaiono nel calendario e restano sincronizzati."],
      ["Invita chi partecipa", "Condividi i progetti con la famiglia o il team, come editor o in sola lettura."]
    ],
    cta: "Apri Ziza",
    help: "Domande? Consulta la guida",
    helpLink: "Come usare",
    footer: "Hai ricevuto questa e-mail perché hai creato un account Ziza.",
    test: "E-mail di prova inviata dal pannello Super Admin. Così vengono accolti i nuovi account."
  },
  de: {
    subject: n => `Willkommen bei Ziza, ${n}!`,
    preheader: "Ihr Konto ist bereit. So starten Sie in wenigen Minuten.",
    heading: "Willkommen bei Ziza",
    hi: n => `Hallo ${n}!`,
    intro: "Ihr Konto ist bereit. Ziza bündelt Ihre Projekte, Reisen und Ihren Alltag an einem Ort, im Privatmodus oder im Profimodus.",
    credits: c => `Sie haben <b>${c} KI-Credits</b> zum Start erhalten.`,
    creditsText: c => `Sie haben ${c} KI-Credits zum Start erhalten.`,
    stepsTitle: "Erste Schritte",
    steps: [
      ["Erstellen Sie Ihr erstes Projekt", "Eine Reise, ein Umbau, ein Event: Erstellen Sie den Zeitplan in Minuten oder beschreiben Sie, was Sie brauchen, und lassen Sie die KI ihn erstellen."],
      ["Schreiben Sie Ziza auf WhatsApp", "Senden Sie Text, Audio, ein Foto oder ein PDF, und Ziza legt Ihre Karten sofort an oder aktualisiert sie."],
      ["Google Kalender verbinden", "Ihre Projekte erscheinen im Kalender und bleiben synchron."],
      ["Beteiligte einladen", "Teilen Sie Projekte mit Familie oder Team, zum Bearbeiten oder nur zum Ansehen."]
    ],
    cta: "Ziza öffnen",
    help: "Fragen? Lesen Sie die Anleitung",
    helpLink: "So funktioniert's",
    footer: "Sie erhalten diese E-Mail, weil Sie ein Ziza-Konto erstellt haben.",
    test: "Test-E-Mail aus dem Super-Admin-Bereich. So werden neue Konten begrüßt."
  },
  "zh-CN": {
    subject: n => `欢迎使用 Ziza，${n}！`,
    preheader: "您的账户已就绪。几分钟即可上手。",
    heading: "欢迎使用 Ziza",
    hi: n => `${n}，您好！`,
    intro: "您的账户已就绪。Ziza 将您的项目、行程和日常安排集中在一处，支持个人模式和专业模式。",
    credits: c => `您已获得 <b>${c} 个 AI 积分</b>，可立即开始使用。`,
    creditsText: c => `您已获得 ${c} 个 AI 积分，可立即开始使用。`,
    stepsTitle: "快速开始",
    steps: [
      ["创建第一个项目", "旅行、装修、活动：几分钟即可排好日程，或描述您的需求，让 AI 帮您生成。"],
      ["在 WhatsApp 上与 Ziza 对话", "发送文字、语音、照片或 PDF，它会立即创建或更新您的卡片。"],
      ["连接 Google 日历", "您的项目会显示在日历中并保持同步。"],
      ["邀请参与者", "与家人或团队共享项目，可设为编辑者或仅查看。"]
    ],
    cta: "打开 Ziza",
    help: "有疑问？请查看",
    helpLink: "使用指南",
    footer: "您收到此邮件是因为您创建了 Ziza 账户。",
    test: "这是从超级管理员面板发送的测试邮件。新账户收到的欢迎邮件就是这样。"
  }
};

const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

/**
 * @param {{name?:string, lang?:string, baseUrl:string, credits?:number, test?:boolean}} opts
 * @returns {{subject:string, text:string, html:string, lang:string}}
 */
function buildWelcomeEmail({ name, lang, baseUrl, credits = 0, test = false } = {}) {
  const L = normalizeLang(lang);
  const c = COPY[L];
  const base = String(baseUrl || "https://zizaplan.com").replace(/\/+$/, "");
  const rawName = String(name || "").trim().split(/\s+/)[0] || (L === "zh-CN" ? "用户" : "Ziza");
  const nameText = rawName.replace(/[\r\n<>]/g, "").slice(0, 60);
  const nameHtml = esc(nameText);
  const n = Math.max(0, Math.round(Number(credits) || 0));
  const appUrl = `${base}/`;
  const helpUrl = `${base}/como-usar.html`;
  const logoUrl = `${base}/icons/icon-192.png`;
  const subject = (test ? "[Teste] " : "") + c.subject(nameText);

  const text = [
    ...(test ? [c.test, ""] : []),
    c.hi(nameText),
    "",
    c.intro,
    ...(n ? ["", c.creditsText(n)] : []),
    "",
    `${c.stepsTitle}:`,
    ...c.steps.map(([t, d], i) => `${i + 1}. ${t}: ${d}`),
    "",
    `${c.cta}: ${appUrl}`,
    `${c.help} ${c.helpLink}: ${helpUrl}`,
    "",
    c.footer
  ].join("\n");

  const steps = c.steps.map(([t, d], i) => `
            <tr>
              <td valign="top" style="padding:0 12px 14px 0;width:28px">
                <div style="width:26px;height:26px;border-radius:13px;background:#e8eef7;color:#3f5b8a;font-weight:700;font-size:13px;line-height:26px;text-align:center">${i + 1}</div>
              </td>
              <td valign="top" style="padding:0 0 14px 0">
                <div style="font-weight:700;color:#0f172a;font-size:15px;line-height:1.35">${esc(t)}</div>
                <div style="color:#475569;font-size:14px;line-height:1.5;margin-top:2px">${esc(d)}</div>
              </td>
            </tr>`).join("");

  const html = `<!DOCTYPE html>
<html lang="${L}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(c.heading)}</title></head>
<body style="margin:0;padding:0;background:#f1f5f9">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(c.preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9">
    <tr><td align="center" style="padding:28px 12px">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;font-family:Inter,'Segoe UI',Arial,sans-serif">
        ${test ? `<tr><td style="padding:0 0 12px"><div style="background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;border-radius:10px;padding:10px 14px;font-size:13px;line-height:1.45">${esc(c.test)}</div></td></tr>` : ""}
        <tr><td style="background:#3f5b8a;background-image:linear-gradient(135deg,#3f5b8a,#6f8db8);border-radius:16px 16px 0 0;padding:28px 28px 24px;text-align:center">
          <img src="${esc(logoUrl)}" width="64" height="64" alt="Ziza" style="display:inline-block;width:64px;height:64px;border-radius:16px;border:0">
          <div style="color:#ffffff;font-size:22px;font-weight:700;margin-top:14px">${esc(c.heading)}</div>
        </td></tr>
        <tr><td style="background:#ffffff;border:1px solid #e2e8f0;border-top:0;border-radius:0 0 16px 16px;padding:26px 28px">
          <p style="margin:0 0 12px;font-size:16px;color:#0f172a">${esc(c.hi(nameText)).replace(esc(nameText), `<b>${nameHtml}</b>`)}</p>
          <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155">${esc(c.intro)}</p>
          ${n ? `<div style="margin:0 0 20px;padding:12px 14px;border-radius:10px;background:#ecfdf5;border:1px solid #bbf7d0;color:#14532d;font-size:14px;line-height:1.5">${c.credits(n)}</div>` : ""}
          <div style="font-size:13px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#64748b;margin:0 0 12px">${esc(c.stepsTitle)}</div>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">${steps}
          </table>
          <p style="margin:10px 0 18px;text-align:center">
            <a href="${esc(appUrl)}" style="display:inline-block;padding:13px 28px;border-radius:10px;background:#3f5b8a;color:#ffffff;font-weight:700;font-size:15px;text-decoration:none">${esc(c.cta)}</a>
          </p>
          <p style="margin:0;text-align:center;font-size:13px;color:#64748b">${esc(c.help)} <a href="${esc(helpUrl)}" style="color:#3f5b8a">${esc(c.helpLink)}</a></p>
        </td></tr>
        <tr><td style="padding:16px 8px;text-align:center;font-size:12px;color:#94a3b8">${esc(c.footer)}<br><a href="${esc(appUrl)}" style="color:#94a3b8">${esc(base.replace(/^https?:\/\//, ""))}</a></td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  return { subject, text, html, lang: L };
}

module.exports = { buildWelcomeEmail, normalizeLang, langFromAcceptLanguage, LANGS, COPY };
