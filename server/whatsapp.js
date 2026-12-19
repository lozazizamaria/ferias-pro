"use strict";
/* ==========================================================================
   Ziza — Copiloto WhatsApp (v126) via Evolution API v2
   --------------------------------------------------------------------------
   1. Copiloto Central: o usuário vincula o próprio WhatsApp (OTP de 6 dígitos,
      10 min) e conversa com TODOS os seus projetos Pessoal/Profissional pelo
      número oficial do SaaS (instância master).
   2. Chip Exclusivo por Projeto (add-on pago): o dono conecta um número
      dedicado (QR Code); as mensagens recebidas ficam presas àquele projeto.
   - Dados em db.whatsapp { instances, links, sessions, log, usage, notices }
     (persistidos no SQLite WAL / db.json pelo storage existente).
   - Agente Gemini com Function Calling (mesma lista de modelos/fallback do app,
     chave no header x-goog-api-key, nunca na URL).
   - Cobrança: WHATSAPP_FREE_INTERACTIONS grátis; depois créditos de IA da
     monetização v119 (texto 20, mídia 40 créditos no mínimo; v150: cobra pelo uso real — editáveis pelo Super Admin).
   ========================================================================== */
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Phone = require("./utils/phone-e164");
const Triage = require("./whatsapp-triage");
const CardMerge = require("./card-merge");

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_MS = 60 * 1000;
const LOG_MAX = 5000;
const HISTORY_MAX = 8; // v150: histórico menor = menos tokens reenviados a cada mensagem
const SESSION_TTL_MS = 6 * 3600 * 1000;
const NOTICE_TTL_MS = 12 * 3600 * 1000;
const MEDIA_MAX_BYTES = 20 * 1024 * 1024; // v158: qualquer arquivo até 20 MB vira anexo
/* v218 (C-12): ferramentas vedadas a números externos (não membros) no chip do projeto */
const RESTRICTED_TOOLS = new Set(["send_file", "export_file", "search_files", "next_boarding_pass", "delete_card", "manage_lists", "restore_card"]);
/* v218 (C-12): a mensagem seguinte é uma confirmação explícita? (7 idiomas) */
function isConfirmationText(text) {
  // ignora linhas de contexto do app ("[App context: ...]", "[Replying to: ...]")
  const own = String(text || "").split(/\r?\n/).filter(l => !/^\s*\[/.test(l)).join(" ");
  const t = own.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (!t || t.length > 80) return false;
  return /^(sim|s|yes|y|yep|confirmo|confirmar|confirmado|confirm|confirmed|pode( apagar| excluir)?|ok|si|claro|oui|d'accord|ja|jawohl|bestatige|是|是的|确认|好的?)([\s!.,，。！]|$)/.test(t);
}
const LANGS = ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"];
const WEBHOOK_EVENTS = ["QRCODE_UPDATED", "CONNECTION_UPDATE", "MESSAGES_UPSERT"];

/* ---------- Mensagens do sistema (7 idiomas, sem emojis) ---------- */
const MSG = {
  "pt-BR": {
    otp: "Ziza: seu código de verificação é {code}. Ele vale por 10 minutos. Não compartilhe este código com ninguém.",
    welcome: "Ziza: WhatsApp vinculado! Eu sou o seu Copiloto. O que posso fazer por aqui:\n\n*1. Projetos e cartões* - resumos, busca e criação, edição, conclusão, subtarefas, listas e lixeira.\n*2. Áudio, foto e PDF* - mande um bilhete, comprovante ou recado de voz e eu crio ou preencho o cartão.\n*3. Arquivos* - peço e envio os anexos dos seus cartões, ou anexo o que você me mandar.\n*4. Links diretos* - qualquer projeto, cartão ou evento abre no app com um toque.\n*5. Exportações* - calendário anual em imagem (PNG), relatório Word e planilha dos cartões.\n*6. Lembretes* - resumo diário, prazos e aviso antes de reuniões e embarques, com links e anexos. Diga \"ativar notificações\".\n*7. Google Agenda* - sincronização automática dos projetos.\n\nExperimente: \"o que tenho para hoje?\", \"resumo do projeto Férias\", \"me manda o calendário anual em PNG\".",
    notLinked: "Ziza: este número ainda não está vinculado a uma conta. No app, abra Meu Perfil & Credenciais > Copiloto WhatsApp para vincular: {url}",
    paywall: "Ziza: seus créditos de IA acabaram (necessário: {cost}, saldo: {balance}). Para continuar usando o Copiloto você pode:\n1) assinar um plano ou comprar um pacote de créditos em {url}\n2) cadastrar sua própria chave do Gemini em Meu Perfil & Credenciais e usar a IA sem gastar créditos.",
    slowDown: "Ziza: recebi muitas mensagens em pouco tempo. Aguarde alguns instantes antes de enviar novos comandos, por favor.",
    audioTooLong: "Ziza: este áudio passa de {max} minutos. Envie áudios de até {max} minutos ou escreva um resumo em texto.",
    error: "Ziza: não consegui processar sua mensagem agora. Tente novamente em instantes.",
    noAi: "Ziza: a IA não está configurada nesta conta. Cadastre uma chave Gemini em Meu Perfil & Credenciais ou fale com o administrador.",
    aiLimit: "Ziza: a IA atingiu o limite de uso por agora. Tente novamente mais tarde.",
    cardCreated: "Ziza: cartão \"{title}\" criado na lista \"{list}\" do projeto \"{project}\".",
    fileFailed: "Ziza: não consegui enviar o arquivo \"{name}\" agora. Baixe-o pelo aplicativo.",
    unsupported: "Ziza: este tipo de mensagem ainda não é suportado. Envie texto, áudio, imagem ou PDF.",
    unlinked: "Ziza: este WhatsApp foi desvinculado da sua conta."
  },
  "en-US": {
    otp: "Ziza: your verification code is {code}. It is valid for 10 minutes. Do not share this code with anyone.",
    welcome: "Ziza: WhatsApp linked! I am your Copilot. Here is what I can do:\n\n*1. Projects and cards* - summaries, search and creation, editing, completing, subtasks, lists and trash.\n*2. Audio, photo and PDF* - send a ticket, receipt or voice note and I create or fill in the card.\n*3. Files* - I send the attachments of your cards, or attach what you send me.\n*4. Direct links* - any project, card or event opens in the app with one tap.\n*5. Exports* - annual calendar as an image (PNG), Word report and card spreadsheet.\n*6. Reminders* - daily summary, deadlines and alerts before meetings and boarding, with links and attachments. Say \"turn on notifications\".\n*7. Google Calendar* - automatic sync of your projects.\n\nTry: \"what do I have today?\", \"summary of the Vacation project\", \"send me the annual calendar as PNG\".",
    notLinked: "Ziza: this number is not linked to an account yet. In the app, open My Profile & Credentials > WhatsApp Copilot to link it: {url}",
    paywall: "Ziza: your AI credits have run out (required: {cost}, balance: {balance}). To keep using the Copilot you can:\n1) subscribe to a plan or buy a credit pack at {url}\n2) add your own Gemini key in My Profile & Credentials and use the AI without spending credits.",
    slowDown: "Ziza: I received many messages in a short time. Please wait a few moments before sending new commands.",
    audioTooLong: "Ziza: this audio is longer than {max} minutes. Send audios of up to {max} minutes or write a short summary.",
    error: "Ziza: I could not process your message right now. Please try again shortly.",
    noAi: "Ziza: AI is not configured for this account. Add a Gemini key in My Profile & Credentials or contact the administrator.",
    aiLimit: "Ziza: the AI has reached its usage limit for now. Please try again later.",
    cardCreated: "Ziza: card \"{title}\" created in list \"{list}\" of project \"{project}\".",
    fileFailed: "Ziza: I could not send the file \"{name}\" right now. Download it in the app.",
    unsupported: "Ziza: this message type is not supported yet. Send text, audio, image or PDF.",
    unlinked: "Ziza: this WhatsApp has been unlinked from your account."
  },
  es: {
    otp: "Ziza: tu código de verificación es {code}. Es válido por 10 minutos. No compartas este código con nadie.",
    welcome: "Ziza: ¡WhatsApp vinculado! Soy tu Copiloto. Esto es lo que puedo hacer:\n\n*1. Proyectos y tarjetas* - resúmenes, búsqueda y creación, edición, conclusión, subtareas, listas y papelera.\n*2. Audio, foto y PDF* - envía un billete, recibo o nota de voz y creo o completo la tarjeta.\n*3. Archivos* - te envío los adjuntos de tus tarjetas o adjunto lo que me mandes.\n*4. Enlaces directos* - cualquier proyecto, tarjeta o evento se abre en la app con un toque.\n*5. Exportaciones* - calendario anual en imagen (PNG), informe Word y hoja de cálculo de tarjetas.\n*6. Recordatorios* - resumen diario, plazos y avisos antes de reuniones y embarques, con enlaces y adjuntos. Di \"activar notificaciones\".\n*7. Google Calendar* - sincronización automática de los proyectos.\n\nPrueba: \"¿qué tengo hoy?\", \"resumen del proyecto Vacaciones\", \"envíame el calendario anual en PNG\".",
    notLinked: "Ziza: este número todavía no está vinculado a una cuenta. En la app, abre Mi Perfil y Credenciales > Copiloto WhatsApp para vincularlo: {url}",
    paywall: "Ziza: tus créditos de IA se agotaron (necesario: {cost}, saldo: {balance}). Para seguir usando el Copiloto puedes:\n1) suscribirte a un plan o comprar un paquete de créditos en {url}\n2) registrar tu propia clave de Gemini en Mi Perfil y Credenciales y usar la IA sin gastar créditos.",
    slowDown: "Ziza: recibí muchos mensajes en poco tiempo. Espera unos instantes antes de enviar nuevos comandos, por favor.",
    audioTooLong: "Ziza: este audio supera los {max} minutos. Envía audios de hasta {max} minutos o escribe un resumen.",
    error: "Ziza: no pude procesar tu mensaje ahora. Inténtalo de nuevo en unos instantes.",
    noAi: "Ziza: la IA no está configurada en esta cuenta. Registra una clave Gemini en Mi Perfil y Credenciales o contacta al administrador.",
    aiLimit: "Ziza: la IA alcanzó su límite de uso por ahora. Inténtalo de nuevo más tarde.",
    cardCreated: "Ziza: tarjeta \"{title}\" creada en la lista \"{list}\" del proyecto \"{project}\".",
    fileFailed: "Ziza: no pude enviar el archivo \"{name}\" ahora. Descárgalo en la aplicación.",
    unsupported: "Ziza: este tipo de mensaje aún no es compatible. Envía texto, audio, imagen o PDF.",
    unlinked: "Ziza: este WhatsApp fue desvinculado de tu cuenta."
  },
  fr: {
    otp: "Ziza : votre code de vérification est {code}. Il est valable 10 minutes. Ne partagez ce code avec personne.",
    welcome: "Ziza : WhatsApp associé ! Je suis votre Copilote. Voici ce que je peux faire :\n\n*1. Projets et cartes* - résumés, recherche et création, modification, clôture, sous-tâches, listes et corbeille.\n*2. Audio, photo et PDF* - envoyez un billet, un reçu ou un message vocal et je crée ou complète la carte.\n*3. Fichiers* - j'envoie les pièces jointes de vos cartes ou j'ajoute ce que vous m'envoyez.\n*4. Liens directs* - tout projet, carte ou événement s'ouvre dans l'app en un geste.\n*5. Exports* - calendrier annuel en image (PNG), rapport Word et tableur des cartes.\n*6. Rappels* - résumé quotidien, échéances et alertes avant réunions et embarquements, avec liens et pièces jointes. Dites \"activer les notifications\".\n*7. Google Agenda* - synchronisation automatique des projets.\n\nEssayez : \"qu'est-ce que j'ai aujourd'hui ?\", \"résumé du projet Vacances\", \"envoie-moi le calendrier annuel en PNG\".",
    notLinked: "Ziza : ce numéro n'est pas encore associé à un compte. Dans l'app, ouvrez Mon Profil et Identifiants > Copilote WhatsApp pour l'associer : {url}",
    paywall: "Ziza : vos crédits IA sont épuisés (requis : {cost}, solde : {balance}). Pour continuer à utiliser le Copilote, vous pouvez :\n1) souscrire une offre ou acheter un pack de crédits sur {url}\n2) ajouter votre propre clé Gemini dans Mon Profil et Identifiants et utiliser l'IA sans dépenser de crédits.",
    slowDown: "Ziza : j'ai reçu beaucoup de messages en peu de temps. Merci de patienter quelques instants avant d'envoyer de nouvelles commandes.",
    audioTooLong: "Ziza : cet audio dépasse {max} minutes. Envoyez des audios de {max} minutes maximum ou écrivez un résumé.",
    error: "Ziza : je n'ai pas pu traiter votre message pour le moment. Réessayez dans un instant.",
    noAi: "Ziza : l'IA n'est pas configurée pour ce compte. Ajoutez une clé Gemini dans Mon Profil et Identifiants ou contactez l'administrateur.",
    aiLimit: "Ziza : l'IA a atteint sa limite d'utilisation pour le moment. Réessayez plus tard.",
    cardCreated: "Ziza : carte \"{title}\" créée dans la liste \"{list}\" du projet \"{project}\".",
    fileFailed: "Ziza : impossible d’envoyer le fichier \"{name}\" maintenant. Téléchargez-le dans l’application.",
    unsupported: "Ziza : ce type de message n'est pas encore pris en charge. Envoyez du texte, un audio, une image ou un PDF.",
    unlinked: "Ziza : ce WhatsApp a été dissocié de votre compte."
  },
  it: {
    otp: "Ziza: il tuo codice di verifica è {code}. È valido per 10 minuti. Non condividere questo codice con nessuno.",
    welcome: "Ziza: WhatsApp collegato! Sono il tuo Copilota. Ecco cosa posso fare:\n\n*1. Progetti e schede* - riepiloghi, ricerca e creazione, modifica, completamento, sottoattività, liste e cestino.\n*2. Audio, foto e PDF* - invia un biglietto, una ricevuta o un vocale e creo o compilo la scheda.\n*3. File* - ti invio gli allegati delle schede o allego ciò che mi mandi.\n*4. Link diretti* - ogni progetto, scheda o evento si apre nell'app con un tocco.\n*5. Esportazioni* - calendario annuale come immagine (PNG), report Word e foglio delle schede.\n*6. Promemoria* - riepilogo giornaliero, scadenze e avvisi prima di riunioni e imbarchi, con link e allegati. Scrivi \"attiva notifiche\".\n*7. Google Calendar* - sincronizzazione automatica dei progetti.\n\nProva: \"cosa ho oggi?\", \"riepilogo del progetto Vacanze\", \"mandami il calendario annuale in PNG\".",
    notLinked: "Ziza: questo numero non è ancora collegato a un account. Nell'app apri Il mio profilo e credenziali > Copilota WhatsApp per collegarlo: {url}",
    paywall: "Ziza: i tuoi crediti IA sono esauriti (necessari: {cost}, saldo: {balance}). Per continuare a usare il Copilota puoi:\n1) abbonarti a un piano o acquistare un pacchetto di crediti su {url}\n2) inserire la tua chiave Gemini in Il mio profilo e credenziali e usare l'IA senza consumare crediti.",
    slowDown: "Ziza: ho ricevuto molti messaggi in poco tempo. Attendi qualche istante prima di inviare nuovi comandi.",
    audioTooLong: "Ziza: questo audio supera i {max} minuti. Invia audio fino a {max} minuti o scrivi un riassunto.",
    error: "Ziza: non sono riuscito a elaborare il tuo messaggio. Riprova tra poco.",
    noAi: "Ziza: l'IA non è configurata per questo account. Aggiungi una chiave Gemini in Il mio profilo e credenziali o contatta l'amministratore.",
    aiLimit: "Ziza: l'IA ha raggiunto il limite di utilizzo per ora. Riprova più tardi.",
    cardCreated: "Ziza: scheda \"{title}\" creata nella lista \"{list}\" del progetto \"{project}\".",
    fileFailed: "Ziza: non sono riuscito a inviare il file \"{name}\" ora. Scaricalo dall’app.",
    unsupported: "Ziza: questo tipo di messaggio non è ancora supportato. Invia testo, audio, immagine o PDF.",
    unlinked: "Ziza: questo WhatsApp è stato scollegato dal tuo account."
  },
  de: {
    otp: "Ziza: Ihr Bestätigungscode lautet {code}. Er ist 10 Minuten gültig. Geben Sie diesen Code an niemanden weiter.",
    welcome: "Ziza: WhatsApp verknüpft! Ich bin Ihr Copilot. Das kann ich hier für Sie tun:\n\n*1. Projekte und Karten* - Zusammenfassungen, Suche und Erstellung, Bearbeitung, Abschluss, Unteraufgaben, Listen und Papierkorb.\n*2. Audio, Foto und PDF* - senden Sie ein Ticket, einen Beleg oder eine Sprachnachricht und ich lege die Karte an oder fülle sie aus.\n*3. Dateien* - ich sende die Anhänge Ihrer Karten oder hänge an, was Sie mir schicken.\n*4. Direktlinks* - jedes Projekt, jede Karte und jedes Ereignis öffnet sich mit einem Tipp in der App.\n*5. Exporte* - Jahreskalender als Bild (PNG), Word-Bericht und Kartentabelle.\n*6. Erinnerungen* - Tageszusammenfassung, Fristen und Hinweise vor Meetings und Boarding, mit Links und Anhängen. Schreiben Sie \"Benachrichtigungen aktivieren\".\n*7. Google Kalender* - automatische Synchronisierung der Projekte.\n\nProbieren Sie: \"Was habe ich heute?\", \"Zusammenfassung des Projekts Urlaub\", \"schick mir den Jahreskalender als PNG\".",
    notLinked: "Ziza: Diese Nummer ist noch mit keinem Konto verknüpft. Öffnen Sie in der App Mein Profil und Zugangsdaten > WhatsApp-Copilot, um sie zu verknüpfen: {url}",
    paywall: "Ziza: Ihr KI-Guthaben ist aufgebraucht (benötigt: {cost}, Guthaben: {balance}). Um den Copiloten weiter zu nutzen, können Sie:\n1) einen Tarif abschließen oder ein Guthabenpaket kaufen unter {url}\n2) Ihren eigenen Gemini-Schlüssel unter Mein Profil und Zugangsdaten hinterlegen und die KI ohne Guthaben nutzen.",
    slowDown: "Ziza: Ich habe in kurzer Zeit viele Nachrichten erhalten. Bitte warten Sie einen Moment, bevor Sie neue Befehle senden.",
    audioTooLong: "Ziza: Diese Audiodatei ist länger als {max} Minuten. Senden Sie Audios bis {max} Minuten oder schreiben Sie eine kurze Zusammenfassung.",
    error: "Ziza: Ihre Nachricht konnte gerade nicht verarbeitet werden. Bitte versuchen Sie es gleich noch einmal.",
    noAi: "Ziza: Für dieses Konto ist keine KI eingerichtet. Hinterlegen Sie einen Gemini-Schlüssel unter Mein Profil und Zugangsdaten oder wenden Sie sich an den Administrator.",
    aiLimit: "Ziza: Die KI hat ihr Nutzungslimit vorerst erreicht. Bitte versuchen Sie es später erneut.",
    cardCreated: "Ziza: Karte \"{title}\" in der Liste \"{list}\" des Projekts \"{project}\" erstellt.",
    fileFailed: "Ziza: Die Datei \"{name}\" konnte gerade nicht gesendet werden. Lade sie in der App herunter.",
    unsupported: "Ziza: Dieser Nachrichtentyp wird noch nicht unterstützt. Senden Sie Text, Audio, Bild oder PDF.",
    unlinked: "Ziza: Dieses WhatsApp wurde von Ihrem Konto getrennt."
  },
  "zh-CN": {
    otp: "Ziza：您的验证码是 {code}，10 分钟内有效。请勿将此验证码告诉任何人。",
    welcome: "Ziza：WhatsApp 绑定成功！我是您的助手，可以帮您：\n\n*1. 项目和卡片* - 摘要、搜索与创建、编辑、完成、子任务、列表和回收站。\n*2. 语音、照片和 PDF* - 发送票据、收据或语音，我来创建或填写卡片。\n*3. 文件* - 发送卡片附件，或把您发来的文件附加到卡片。\n*4. 直达链接* - 任何项目、卡片或事件一点即可在应用中打开。\n*5. 导出* - 年度日历图片（PNG）、Word 报告和卡片表格。\n*6. 提醒* - 每日摘要、截止日期以及会议和登机前的提醒，附带链接和附件。发送“开启通知”即可。\n*7. Google 日历* - 项目自动同步。\n\n试试：“我今天有什么安排？”、“度假项目摘要”、“把年度日历以 PNG 发给我”。",
    notLinked: "Ziza：此号码尚未绑定任何账户。请在应用中打开“我的资料与凭据 > WhatsApp 助手”进行绑定：{url}",
    paywall: "Ziza：您的 AI 点数已用完（需要：{cost}，余额：{balance}）。如需继续使用助手，您可以：\n1) 在 {url} 订阅套餐或购买点数包\n2) 在“我的资料与凭据”中添加您自己的 Gemini 密钥，使用 AI 不消耗点数。",
    slowDown: "Ziza：短时间内收到的消息过多。请稍候片刻再发送新指令。",
    audioTooLong: "Ziza：此语音超过 {max} 分钟。请发送不超过 {max} 分钟的语音，或改用文字简述。",
    error: "Ziza：暂时无法处理您的消息，请稍后再试。",
    noAi: "Ziza：此账户尚未配置 AI。请在“我的资料与凭据”中添加 Gemini 密钥，或联系管理员。",
    aiLimit: "Ziza：AI 暂时已达到使用上限，请稍后再试。",
    cardCreated: "Ziza：已在项目“{project}”的列表“{list}”中创建卡片“{title}”。",
    fileFailed: "Ziza：暂时无法发送文件“{name}”，请在应用中下载。",
    unsupported: "Ziza：暂不支持此类消息。请发送文字、语音、图片或 PDF。",
    unlinked: "Ziza：此 WhatsApp 已与您的账户解除绑定。"
  }
};
const LANG_LABEL = {
  "pt-BR": "Brazilian Portuguese", "en-US": "English", es: "Spanish", fr: "French", it: "Italian", de: "German", "zh-CN": "Simplified Chinese"
};

/* ---------- v136: textos das notificações proativas (7 idiomas, sem emojis) ---------- */
const NOTIFY = {
  "pt-BR": { empty: "Nada agendado para hoje, sem prazos nem atrasos. Bom dia!", title: "Ziza - seu dia {date}", today: "Hoje", due: "Prazo em {n} dia(s)", overdue: "Atrasados", tomorrow: "Amanhã", more: "...e mais {n}", soon: "Ziza - lembrete: *{title}* começa às {time}.", project: "Projeto", place: "Local / link", files: "Anexos do cartão a seguir." },
  "en-US": { empty: "Nothing scheduled today, no deadlines or overdue items. Have a good day!", title: "Ziza - your day {date}", today: "Today", due: "Due in {n} day(s)", overdue: "Overdue", tomorrow: "Tomorrow", more: "...and {n} more", soon: "Ziza - reminder: *{title}* starts at {time}.", project: "Project", place: "Place / link", files: "Card attachments below." },
  es: { empty: "Nada programado para hoy, sin plazos ni atrasos. ¡Buen día!", title: "Ziza - tu día {date}", today: "Hoy", due: "Vence en {n} día(s)", overdue: "Atrasadas", tomorrow: "Mañana", more: "...y {n} más", soon: "Ziza - recordatorio: *{title}* empieza a las {time}.", project: "Proyecto", place: "Lugar / enlace", files: "Adjuntos de la tarjeta a continuación." },
  fr: { empty: "Rien de prévu aujourd'hui, ni échéance ni retard. Bonne journée !", title: "Ziza - votre journée {date}", today: "Aujourd'hui", due: "Échéance dans {n} jour(s)", overdue: "En retard", tomorrow: "Demain", more: "...et {n} de plus", soon: "Ziza - rappel : *{title}* commence à {time}.", project: "Projet", place: "Lieu / lien", files: "Pièces jointes de la carte ci-dessous." },
  it: { empty: "Niente in programma oggi, nessuna scadenza o ritardo. Buona giornata!", title: "Ziza - la tua giornata {date}", today: "Oggi", due: "Scadenza tra {n} giorno/i", overdue: "In ritardo", tomorrow: "Domani", more: "...e altri {n}", soon: "Ziza - promemoria: *{title}* inizia alle {time}.", project: "Progetto", place: "Luogo / link", files: "Allegati della scheda qui sotto." },
  de: { empty: "Heute nichts geplant, keine Fristen oder Überfälliges. Einen schönen Tag!", title: "Ziza - Ihr Tag {date}", today: "Heute", due: "Fällig in {n} Tag(en)", overdue: "Überfällig", tomorrow: "Morgen", more: "...und {n} weitere", soon: "Ziza - Erinnerung: *{title}* beginnt um {time}.", project: "Projekt", place: "Ort / Link", files: "Anhänge der Karte folgen." },
  "zh-CN": { empty: "今天没有安排，也没有到期或逾期事项。祝您愉快！", title: "Ziza - 您的日程 {date}", today: "今天", due: "{n} 天后到期", overdue: "已逾期", tomorrow: "明天", more: "……还有 {n} 项", soon: "Ziza 提醒：*{title}* 将于 {time} 开始。", project: "项目", place: "地点 / 链接", files: "卡片附件如下。" }
};
const NOTIFY_DEFAULTS = { enabled: false, dailyOn: true, dailyTime: "08:00", dueDays: 1, overdueOn: true, eventsOn: true, eventMinutes: 30, eventFiles: true, tz: "America/Sao_Paulo", projects: [], people: "all", peopleNames: [], meNames: [], unassigned: true, peopleReminders: true };
const NOTIFY_FILTER = { "pt-BR": "Filtro", "en-US": "Filter", es: "Filtro", fr: "Filtre", it: "Filtro", de: "Filter", "zh-CN": "筛选" };
const NOTIFY_ME = { "pt-BR": "só você", "en-US": "only you", es: "solo tú", fr: "vous seulement", it: "solo tu", de: "nur Sie", "zh-CN": "仅自己" };

function normLang(l) {
  const s = String(l || "").trim();
  if (LANGS.includes(s)) return s;
  const base = s.split(/[-_]/)[0].toLowerCase();
  if (base === "pt") return "pt-BR";
  if (base === "en") return "en-US";
  if (base === "zh") return "zh-CN";
  return LANGS.includes(base) ? base : "";
}
function msg(lang, key, vars = {}) {
  const dict = MSG[normLang(lang) || "en-US"] || MSG["en-US"];
  return String(dict[key] || MSG["en-US"][key] || "").replace(/\{(\w+)\}/g, (m, n) => (vars[n] ?? m));
}
const sha256 = s => crypto.createHash("sha256").update(String(s)).digest("hex");
function intEnv(v, d) {
  const n = parseInt(v ?? "", 10);
  return Number.isFinite(n) ? n : d;
}
/** "2000-6000" -> [2000, 6000]; "0" -> [0, 0]. */
function rangeEnv(v, d) {
  if (v === undefined || v === null || v === "") return d;
  const p = String(v).split("-").map(x => Math.max(0, parseInt(x, 10) || 0));
  return [p[0], Math.max(p[0], p[1] ?? p[0])];
}
const randIn = ([a, b]) => a + Math.floor(Math.random() * (b - a + 1));
const sleep = ms => new Promise(r => { const t = setTimeout(r, ms); if (t.unref) t.unref(); });
function safeEqual(a, b) {
  const x = Buffer.from(String(a || ""));
  const y = Buffer.from(String(b || ""));
  return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y);
}

function install(ctx) {
  const env = ctx.env || process.env;
  const now = () => (ctx.now ? ctx.now() : Date.now());
  const doFetch = (...a) => (ctx.fetchImpl || globalThis.fetch)(...a);
  const log = (...a) => (ctx.logger || console).error("[whatsapp]", ...a);
  const pending = new Set();

  const cfg = () => ({
    apiUrl: String(env.EVOLUTION_API_URL || "http://127.0.0.1:8080").replace(/\/+$/, ""),
    globalKey: String(env.EVOLUTION_GLOBAL_KEY || "").trim(),
    // v218 (M-09): segredo próprio do webhook; sem EVOLUTION_WEBHOOK_SECRET, deriva um HMAC
    // da chave global (a chave crua não vai mais no cabeçalho do webhook).
    webhookSecret: String(env.EVOLUTION_WEBHOOK_SECRET || "").trim()
      || (String(env.EVOLUTION_GLOBAL_KEY || "").trim()
        ? crypto.createHmac("sha256", String(env.EVOLUTION_GLOBAL_KEY).trim()).update("ziza-evolution-webhook-v1").digest("hex")
        : ""),
    master: String(env.WHATSAPP_MASTER_INSTANCE || "myplan_copilot_master").trim(),
    // v153: créditos unificados — o WhatsApp desconta do mesmo saldo do app (0 interações grátis à parte).
    freeInteractions: Math.max(0, parseInt(env.WHATSAPP_FREE_INTERACTIONS ?? "0", 10) || 0),
    // v153: ritmo natural e proteção do número (configuráveis pelo .env)
    debounceMs: Math.max(0, intEnv(env.WHATSAPP_DEBOUNCE_MS, 3500)),
    replyDelay: rangeEnv(env.WHATSAPP_REPLY_DELAY_MS, [1000, 3000]),
    sendGap: rangeEnv(env.WHATSAPP_SEND_GAP_MS, [2000, 6000]),
    turns5m: Math.max(1, intEnv(env.WHATSAPP_TURNS_5MIN, 10)),
    turnsHour: Math.max(1, intEnv(env.WHATSAPP_TURNS_HOUR, 40)),
    // v218 (A-14): teto de créditos por dia, por chip de projeto
    chipDailyCredits: Math.max(1, intEnv(env.WHATSAPP_CHIP_DAILY_CREDITS, 600)),
    audioMaxSec: Math.max(30, intEnv(env.WHATSAPP_AUDIO_MAX_SECONDS, 300)),
    webhookUrl: String(env.WHATSAPP_WEBHOOK_URL || "").trim(),
    appUrl: String(env.APP_BASE_URL || "https://zizaplan.com").replace(/\/+$/, "")
  });
  const configured = () => Boolean(cfg().globalKey);
  const billing = () => ctx.getBilling();

  function store() {
    const db = ctx.getDb();
    if (!db.whatsapp || typeof db.whatsapp !== "object") db.whatsapp = {};
    const w = db.whatsapp;
    for (const k of ["instances", "links", "sessions", "log", "usage", "notices", "sent", "triage"]) {
      if (!w[k] || typeof w[k] !== "object" || Array.isArray(w[k])) w[k] = {};
    }
    return w;
  }
  const save = () => ctx.saveDb();

  /* ---------- Cliente Evolution API v2 ---------- */
  async function evo(method, pathPart, body) {
    const c = cfg();
    if (!c.globalKey) throw Object.assign(new Error("WA_NOT_CONFIGURED"), { code: "WA_NOT_CONFIGURED" });
    const resp = await doFetch(`${c.apiUrl}${pathPart}`, {
      method,
      headers: { "Content-Type": "application/json", apikey: c.globalKey },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined
    });
    const json = await resp.json().catch(() => null);
    if (!resp.ok) {
      const m = json?.response?.message || json?.message || json?.error || `HTTP ${resp.status}`;
      throw Object.assign(new Error(`Evolution: ${Array.isArray(m) ? m.join("; ") : m}`), { status: resp.status, body: json });
    }
    return json;
  }
  function webhookUrlFor(req) {
    const c = cfg();
    if (c.webhookUrl) return c.webhookUrl;
    const base = req && ctx.getAppBaseUrl ? ctx.getAppBaseUrl(req) : c.appUrl;
    return `${String(base || c.appUrl).replace(/\/+$/, "")}/api/webhooks/evolution`;
  }
  function webhookConfig(req) {
    const c = cfg();
    return { enabled: true, url: webhookUrlFor(req), byEvents: false, base64: true, headers: { apikey: c.webhookSecret }, events: WEBHOOK_EVENTS };
  }
  /* Brasil/México/Argentina: o WhatsApp registra muitas contas sem o 9º dígito (ou com 521/549).
     Pergunta à Evolution qual variante existe antes de enviar. */
  const jidCache = new Map();
  async function resolveNumber(instance, number) {
    const d = Phone.onlyDigits(number);
    const vars = Phone.phoneVariants(d);
    if (vars.length < 2) return d;
    const hit = jidCache.get(d);
    if (hit && hit.exp > now()) return hit.digits;
    try {
      const r = await evo("POST", `/chat/whatsappNumbers/${encodeURIComponent(instance)}`, { numbers: vars });
      const found = (Array.isArray(r) ? r : []).find(x => x && x.exists && x.jid);
      const digits = (found && Phone.phoneFromJid(found.jid)) || d;
      jidCache.set(d, { digits, exp: now() + 24 * 3600 * 1000 });
      return digits;
    } catch {
      return d;
    }
  }
  async function sendText(instance, number, text) {
    const to = await resolveNumber(instance, number);
    return evo("POST", `/message/sendText/${encodeURIComponent(instance)}`, { number: to, text: String(text).slice(0, 4000) });
  }
  async function evoCreate(name, req) {
    const w = store();
    let created = null;
    try {
      created = await evo("POST", "/instance/create", {
        instanceName: name, integration: "WHATSAPP-BAILEYS", qrcode: true, groupsIgnore: true,
        rejectCall: false, alwaysOnline: false, readMessages: false, syncFullHistory: false,
        webhook: webhookConfig(req)
      });
    } catch (err) {
      if (!(err.status === 403 || err.status === 409 || /already|in use|existe/i.test(err.message))) throw err;
    }
    try { await evo("POST", `/webhook/set/${encodeURIComponent(name)}`, { webhook: webhookConfig(req) }); } catch (err) { log("webhook/set:", err.message); }
    const inst = w.instances[name];
    const token = typeof created?.hash === "string" ? created.hash : (created?.hash?.apikey || "");
    if (inst && token) inst.tokenHash = sha256(token);
    const qr = created?.qrcode?.base64 || "";
    if (inst && qr) { inst.qr = qr; inst.qrAt = now(); inst.status = "qr"; }
    return created;
  }
  async function refreshInstance(inst) {
    if (!configured() || !inst) return inst;
    try {
      const st = await evo("GET", `/instance/connectionState/${encodeURIComponent(inst.name)}`);
      const state = st?.instance?.state || st?.state || "";
      if (state === "open") {
        if (inst.status !== "open") inst.connectedAt = now();
        inst.status = "open";
        inst.qr = "";
        if (!inst.phone) {
          try {
            const list = await evo("GET", `/instance/fetchInstances?instanceName=${encodeURIComponent(inst.name)}`);
            const row = Array.isArray(list) ? list[0] : list;
            inst.phone = Phone.phoneFromJid(row?.ownerJid || row?.instance?.owner || "") || Phone.onlyDigits(row?.number || "") || "";
          } catch {}
        }
      } else {
        inst.status = inst.qr ? "qr" : (state === "connecting" ? "connecting" : "close");
        if (!inst.qr || now() - (inst.qrAt || 0) > 35000) {
          const c = await evo("GET", `/instance/connect/${encodeURIComponent(inst.name)}`);
          if (c?.base64) { inst.qr = c.base64; inst.qrAt = now(); inst.status = "qr"; }
        }
      }
      inst.updatedAt = now();
    } catch (err) {
      inst.lastError = String(err.message || err).slice(0, 200);
      if (err.status === 404) inst.status = "missing";
    }
    return inst;
  }

  /* ---------- Vínculos e uso ---------- */
  function linkOf(userId) { return store().links[userId] || null; }
  function findLinkByPhone(digits) {
    return Object.values(store().links).find(l => l && l.verified && Phone.samePhone(l.digits, digits)) || null;
  }
  function usageOf(userId) {
    const u = store().usage;
    if (!u[userId]) u[userId] = { freeUsed: 0, interactions: 0, charged: 0 };
    return u[userId];
  }
  function logHas(id) { return Boolean(id && store().log[id]); }
  function logPut(entry) {
    const l = store().log;
    l[entry.id] = entry;
    const keys = Object.keys(l);
    if (keys.length > LOG_MAX) {
      keys.sort((a, b) => (l[a].ts || 0) - (l[b].ts || 0)).slice(0, keys.length - LOG_MAX).forEach(k => delete l[k]);
    }
  }

  /* ---------- Projetos (trips) ---------- */
  const userTrips = user => Object.values(ctx.getDb().trips || {}).filter(t => t && !t.deletedAt && !t.isDemoTrip && ctx.getTripAccess(t, user));
  const tripTitle = t => String(t?.data?.title || t?.name || "Projeto");
  const tripMode = t => (ctx.getTripMode ? ctx.getTripMode(t) : ((t?.mode || t?.data?.mode) === "professional" ? "professional" : "personal"));
  function tripColumns(trip) {
    const isPro = tripMode(trip) === "professional";
    const cols = isPro ? trip.data?.columns : trip.data?.personalColumns;
    return Array.isArray(cols) && cols.length ? cols : [isPro ? { id: "assuntos", title: "Assuntos" } : { id: "pcol_assuntos", title: "Assuntos" }];
  }
  const isDone = a => Boolean(a.completed || a.done || Number(a.progress) >= 100 || a.status === "Concluído" || a.status === "done");
  const liveActs = trip => (Array.isArray(trip?.data?.activities) ? trip.data.activities : []).filter(a => a && !a.archived && !a.deletedAt);
  const todayIso = () => new Date(now()).toISOString().slice(0, 10);

  /** v135: links diretos que o app abre (projeto, cartão, documento). */
  function linkTo(trip, extra = {}) {
    const q = new URLSearchParams({ project: trip.id, mode: tripMode(trip) });
    for (const [k, v] of Object.entries(extra)) if (v) q.set(k, v);
    return `${cfg().appUrl}/?${q.toString()}`;
  }

  /** v151: tipos de cartão e pessoas já usados no projeto (para preencher campos estruturados). */
  function projectTypes(trip) {
    const out = new Map();
    const add = v => { const t = String(v || "").trim(); if (t && !out.has(normTxt(t))) out.set(normTxt(t), t); };
    (trip.data?.customCardTypes || []).forEach(ct => add(ct?.id || ct?.name));
    liveActs(trip).forEach(a => add(a.type));
    return [...out.values()].slice(0, 40);
  }
  function projectPeople(trip) {
    const out = new Map();
    const add = v => String(v || "").split(/[,;]/).forEach(x => { const t = x.trim(); if (t && !out.has(normTxt(t))) out.set(normTxt(t), t); });
    (trip.data?.assignees || []).forEach(add);
    liveActs(trip).forEach(a => add(a.assignee));
    return [...out.values()].slice(0, 60);
  }
  function matchExisting(list, v) {
    const k = normTxt(String(v || "").trim());
    if (!k) return "";
    return list.find(x => normTxt(x) === k) || list.find(x => normTxt(x).startsWith(k) || k.startsWith(normTxt(x))) || String(v).trim().slice(0, 60);
  }

  function projectSummary(trip) {
    const acts = liveActs(trip);
    const today = todayIso();
    const in7 = new Date(now() + 7 * 86400000).toISOString().slice(0, 10);
    const cols = tripColumns(trip);
    const done = acts.filter(isDone);
    const open = acts.filter(a => !isDone(a));
    const overdue = open.filter(a => a.end && a.end < today);
    const upcoming = open.filter(a => a.start && a.start >= today && a.start <= in7).sort((a, b) => String(a.start).localeCompare(String(b.start)));
    let income = 0, expense = 0;
    for (const a of acts) {
      const v = Number(a.amount) || 0;
      if (a.finDirection === "income") income += v;
      else if (a.finDirection === "expense") expense += v;
      else expense += Number(a.extraCost) || 0;
    }
    return {
      project_id: trip.id, title: tripTitle(trip), mode: tripMode(trip), link: linkTo(trip),
      cards_total: acts.length, cards_done: done.length, cards_open: open.length, cards_overdue: overdue.length,
      progress_pct: acts.length ? Math.round(done.length / acts.length * 100) : 0,
      lists: cols.map(c => ({ name: c.title || c.name || c.id, cards: acts.filter(a => a.columnId === c.id).length })),
      card_types: projectTypes(trip),
      people: projectPeople(trip),
      overdue: overdue.slice(0, 8).map(a => ({ card_id: a.id, title: a.name, end: a.end, assignee: a.assignee || "", link: linkTo(trip, { card: a.id }) })),
      next_7_days: upcoming.slice(0, 8).map(a => ({ card_id: a.id, title: a.name, start: a.start, type: a.type || "", link: linkTo(trip, { card: a.id }) })),
      finance: { income: Math.round(income * 100) / 100, expense: Math.round(expense * 100) / 100 }
    };
  }

  function searchCards(trips, query) {
    const terms = String(query || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/\s+/).filter(Boolean);
    const out = [];
    for (const trip of trips) {
      const cols = tripColumns(trip);
      for (const a of liveActs(trip)) {
        const hay = [a.name, a.notes, a.type, a.assignee, a.client, ...(a.tags || []), a.location].filter(Boolean).join(" ")
          .toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
        if (terms.length && !terms.every(t => hay.includes(t))) continue;
        out.push({
          project_id: trip.id, project: tripTitle(trip), card_id: a.id, title: a.name,
          list: (cols.find(c => c.id === a.columnId) || {}).title || "", start: a.start || "", end: a.end || "",
          done: isDone(a), notes: String(a.notes || "").slice(0, 160), link: linkTo(trip, { card: a.id })
        });
        if (out.length >= 15) return out;
      }
    }
    return out;
  }

  /* v132: arquivos do projeto pelo WhatsApp (buscar, enviar e anexar a cartão existente) */
  const SEND_MAX_BYTES = 25 * 1024 * 1024;
  const normTxt = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  function cardOf(trip, cardId) {
    return (Array.isArray(trip?.data?.activities) ? trip.data.activities : []).find(a => a && a.id === cardId) || null;
  }
  function searchFiles(trips, query) {
    const terms = normTxt(query).split(/\s+/).filter(Boolean);
    const ids = new Set(trips.map(t => t.id));
    const byId = new Map(trips.map(t => [t.id, t]));
    const out = [];
    const atts = Object.values(ctx.getDb().attachments || {})
      .filter(a => a && ids.has(a.tripId))
      .sort((a, b) => (b.uploadedAt || 0) - (a.uploadedAt || 0));
    for (const a of atts) {
      const trip = byId.get(a.tripId);
      const card = cardOf(trip, a.activityId);
      const hay = normTxt([a.fileName, card?.name, card?.type, ...(card?.tags || [])].join(" "));
      if (terms.length && !terms.every(t => hay.includes(t))) continue;
      out.push({
        file_id: a.id, file_name: a.fileName || "", size_kb: Math.round((Number(a.size) || 0) / 1024),
        mime_type: a.mimeType || "", card_id: a.activityId || "", card: card?.name || "", project_id: trip.id, project: tripTitle(trip),
        card_link: card ? linkTo(trip, { card: card.id }) : linkTo(trip)
      });
      if (out.length >= 15) break;
    }
    return out;
  }
  /* v149: próximo embarque (voo, trem, ônibus, navio) com o cartão de embarque e o resumo da viagem.
     Usa os trechos lidos dos bilhetes (travelDetails.segments) e, sem trechos, os campos do próprio cartão. */
  const TRANSIT_TYPES = ["Voo", "Trem", "Ônibus", "Navio"];
  const PASS_NAME_RE = /(embarque|boarding|bilhete|ticket|passagem|e-?ticket|cart[aã]o|pass|voucher|billet|biglietto|bordkarte|登机)/i;
  function legFiles(trip, a, seg) {
    const atts = ctx.getDb().attachments || {};
    const ok = m => m && m.tripId === trip.id && (Number(m.size) || 0) <= SEND_MAX_BYTES;
    const tickets = Array.isArray(a.travelDetails?.tickets) ? a.travelDetails.tickets : [];
    const out = [];
    const push = m => { if (ok(m) && !out.some(x => x.id === m.id)) out.push(m); };
    if (seg && Number.isInteger(Number(seg.fileIndex)) && tickets[Number(seg.fileIndex)]) push(atts[tickets[Number(seg.fileIndex)].id]);
    if (!out.length) for (const tk of tickets) { push(atts[tk && tk.id]); if (out.length) break; }
    if (!out.length) {
      const cardAtts = Object.values(atts).filter(m => ok(m) && m.activityId === a.id).sort((x, y) => (y.uploadedAt || 0) - (x.uploadedAt || 0));
      const named = cardAtts.filter(m => PASS_NAME_RE.test(String(m.fileName || "")));
      (named.length ? named : cardAtts).slice(0, 1).forEach(push);
    }
    return out.slice(0, 2);
  }
  function upcomingLegs(trips, tz) {
    let lp;
    try { lp = localParts(now(), tz || NOTIFY_DEFAULTS.tz); } catch { lp = localParts(now(), NOTIFY_DEFAULTS.tz); }
    const nowKey = `${lp.date}T${lp.hm}`;
    const legs = [];
    for (const trip of trips) {
      for (const a of liveActs(trip)) {
        const segs = (Array.isArray(a.travelDetails?.segments) ? a.travelDetails.segments : []).filter(s => s && /^\d{4}-\d{2}-\d{2}/.test(String(s.departAt || "")));
        if (segs.length) {
          segs.forEach((s, i) => {
            const dep = String(s.departAt).slice(0, 16);
            legs.push({
              trip, a, seg: s, depKey: dep.length === 10 ? `${dep}T23:59` : dep, leg_index: i + 1, legs_total: segs.length,
              transport: s.transport || a.type || "", from: s.origin || a.from || "", to: s.destination || a.to || "",
              depart: dep.replace("T", " "), arrive: String(s.arriveAt || "").slice(0, 16).replace("T", " "),
              carrier: s.carrier || a.airline || "", number: s.flightNumber || "", locator: s.locator || a.bookingRef || "",
              seat: s.seat || "", terminal: s.terminal || "", gate: s.gate || "", passenger: s.passengerName || "", leg_type: s.legType || ""
            });
          });
        } else if (TRANSIT_TYPES.includes(a.type) && /^\d{4}-\d{2}-\d{2}$/.test(String(a.start || ""))) {
          const time = /^\d{2}:\d{2}/.test(String(a.startTime || "")) ? String(a.startTime).slice(0, 5) : "";
          legs.push({
            trip, a, seg: null, depKey: `${a.start}T${time || "23:59"}`, leg_index: 1, legs_total: 1,
            transport: a.type, from: a.from || "", to: a.to || a.location || "", depart: `${a.start}${time ? ` ${time}` : ""}`,
            arrive: a.end && a.end !== a.start ? a.end : (/^\d{2}:\d{2}/.test(String(a.endTime || "")) ? `${a.start} ${String(a.endTime).slice(0, 5)}` : ""),
            carrier: a.airline || "", number: "", locator: a.bookingRef || "", seat: "", terminal: "", gate: "", passenger: "", leg_type: ""
          });
        }
      }
    }
    return legs.filter(l => l.depKey >= nowKey).sort((x, y) => x.depKey.localeCompare(y.depKey));
  }
  function nextBoarding(trips, args, tz) {
    const legs = upcomingLegs(trips, tz);
    if (!legs.length) return { found: false, note: "No upcoming flight, train, bus or ship found in the user's cards (from now on)." };
    const count = Math.min(3, Math.max(1, Number(args.count) || 1));
    const chosen = legs.slice(0, count);
    const view = l => {
      const files = legFiles(l.trip, l.a, l.seg);
      const card = l.a;
      const sameCard = legs.filter(x => x.a === card && x !== l).slice(0, 5).map(x => ({ from: x.from, to: x.to, depart: x.depart, number: x.number }));
      return {
        files,
        out: {
          transport: l.transport, from: l.from, to: l.to, departure: l.depart, arrival: l.arrive, carrier: l.carrier, flight_or_line: l.number,
          locator: l.locator, seat: l.seat, terminal: l.terminal, gate: l.gate, passenger: l.passenger, leg: `${l.leg_index}/${l.legs_total}`, leg_type: l.leg_type,
          card: card.name || "", project: tripTitle(l.trip), card_link: linkTo(l.trip, { card: card.id }),
          other_upcoming_legs_same_trip: sameCard, boarding_pass_files: files.map(f => f.fileName || "arquivo")
        }
      };
    };
    return { found: true, items: chosen.map(view), upcoming_total: legs.length };
  }
  function mediaTypeOf(mime) {
    const m = String(mime || "").toLowerCase();
    if (m.startsWith("image/") && !m.includes("svg")) return "image";
    if (m.startsWith("video/")) return "video";
    if (m.startsWith("audio/")) return "audio";
    return "document";
  }
  async function sendFile(instance, number, meta, caption = "") {
    const buf = meta.buffer || (ctx.readAttachmentFile ? ctx.readAttachmentFile(meta) : null);
    if (!buf || !buf.length) throw new Error("FILE_UNAVAILABLE");
    if (buf.length > SEND_MAX_BYTES) throw new Error("FILE_TOO_LARGE");
    const to = await resolveNumber(instance, number);
    const mediatype = mediaTypeOf(meta.mimeType);
    return evo("POST", `/message/sendMedia/${encodeURIComponent(instance)}`, {
      number: to, mediatype, mimetype: meta.mimeType || "application/octet-stream",
      media: buf.toString("base64"), fileName: meta.fileName || "arquivo",
      ...(caption && mediatype !== "audio" ? { caption: String(caption).slice(0, 900) } : {})
    });
  }
  /** "Digitando…" no WhatsApp enquanto o Gemini trabalha (Evolution segura o estado pelo delay). */
  function startTyping(instance, number, data) {
    let stopped = false;
    let to = Phone.onlyDigits(number);
    const once = presence => evo("POST", `/chat/sendPresence/${encodeURIComponent(instance)}`, { number: to, presence, delay: 20000 }).catch(() => {});
    (async () => {
      try {
        const k = data?.key || {};
        if (k.id && k.remoteJid) {
          evo("POST", `/chat/markMessageAsRead/${encodeURIComponent(instance)}`, { readMessages: [{ remoteJid: k.remoteJid, fromMe: false, id: k.id }] }).catch(() => {});
        }
        to = await resolveNumber(instance, number);
      } catch {}
      if (!stopped) once(data?.message?.audioMessage ? "recording" : "composing");
    })();
    const timer = setInterval(() => { if (!stopped) once("composing"); }, 18000);
    if (timer.unref) timer.unref();
    return () => { stopped = true; clearInterval(timer); };
  }

  function attachMediaToCard(trip, cardId, media, from) {
    const card = cardOf(trip, cardId);
    if (!card) return { error: "CARD_NOT_FOUND" };
    const att = saveMediaAttachment(trip, card.id, media, from ? `+${from}` : "whatsapp");
    if (!att) return { error: "NO_MEDIA_IN_MESSAGE" };
    if (!Array.isArray(card.attachments)) card.attachments = [];
    card.attachments.push(att);
    card.updatedAt = now();
    trip.updatedAt = now();
    trip.revision = (trip.revision || 1) + 1;
    return { ok: true, card: card.name, file_name: att.fileName, project: tripTitle(trip) };
  }

  function saveMediaAttachment(trip, cardId, media, uploadedBy) {
    if (!media || !media.base64 || !ctx.storeAttachmentBlob) return null;
    try {
      const buf = Buffer.from(media.base64, "base64");
      if (!buf.length || buf.length > MEDIA_MAX_BYTES) return null;
      const db = ctx.getDb();
      // v218 (A-14): anexo do WhatsApp/Chat IA respeita a cota do dono do projeto
      const quotaOwner = (db.users || {})[trip.ownerId] || null;
      if (quotaOwner) {
        const b = billing();
        const gate = (b.checkFileSize ? b.checkFileSize(quotaOwner, buf.length) : null) || (b.checkStorage ? b.checkStorage(quotaOwner, buf.length) : null);
        if (gate) { log("anexo recusado: cota do plano"); return null; }
      }
      const attId = ctx.uid("att_");
      const ext = (media.mimeType.split("/")[1] || "bin").split(";")[0].replace("jpeg", "jpg").replace("mpeg", "mp3");
      const fileName = ctx.safeFileName ? ctx.safeFileName(media.fileName || `whatsapp-${media.kind}.${ext}`) : (media.fileName || `whatsapp.${ext}`);
      const { sha } = ctx.storeAttachmentBlob(buf);
      db.attachments = db.attachments || {};
      db.attachments[attId] = { id: attId, blob: sha, tripId: trip.id, activityId: cardId, fileName, mimeType: media.mimeType, size: buf.length, uploadedBy, uploadedAt: now() };
      return { id: attId, fileName, mimeType: media.mimeType, size: buf.length, uploadedAt: new Date(now()).toISOString() };
    } catch (err) {
      log("anexo:", err.message);
      return null;
    }
  }

  /* ---------- v134: edição completa pelo WhatsApp ---------- */
  const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
  const PRIORITIES = { critica: "Crítica", critical: "Crítica", alta: "Alta", high: "Alta", media: "Média", medium: "Média", baixa: "Baixa", low: "Baixa" };
  function touch(trip, card) {
    const t = now();
    if (card) card.updatedAt = t;
    trip.updatedAt = t;
    trip.revision = (trip.revision || 1) + 1;
  }
  function columnsRef(trip) {
    if (!trip.data || typeof trip.data !== "object") trip.data = { mode: tripMode(trip), activities: [] };
    const key = tripMode(trip) === "professional" ? "columns" : "personalColumns";
    if (!Array.isArray(trip.data[key]) || !trip.data[key].length) trip.data[key] = tripColumns(trip).map(c => ({ ...c }));
    return trip.data[key];
  }
  function findList(trip, name) {
    const w = normTxt(name).trim();
    if (!w) return null;
    const cols = tripColumns(trip);
    return cols.find(c => normTxt(c.title || c.name || c.id).trim() === w) || cols.find(c => normTxt(c.title || c.name || "").includes(w)) || null;
  }
  function doneColumn(trip) {
    const id = String(trip.data?.params?.doneColumnId || "");
    return id ? tripColumns(trip).find(c => c.id === id) || null : null;
  }
  function cardView(trip, a) {
    const cols = tripColumns(trip);
    return {
      card_id: a.id, project_id: trip.id, project: tripTitle(trip), link: linkTo(trip, { card: a.id }), title: a.name, list: (cols.find(c => c.id === a.columnId) || {}).title || "",
      start: a.start || "", end: a.end || "", done: isDone(a), priority: a.priority || "", progress: a.progress ?? null,
      assignee: a.assignee || "", tags: a.tags || [], location: a.location || "", amount: a.amount ?? null, type: a.type || "",
      notes: String(a.notes || "").slice(0, 1500),
      subtasks: (a.subtasks || []).map((st, i) => ({ n: i + 1, text: st.text || st.title || "", done: Boolean(st.done) })),
      attachments: (a.attachments || []).map(x => x.fileName).filter(Boolean)
    };
  }
  function setDone(trip, a, done) {
    const doneCol = doneColumn(trip);
    if (done) {
      if (isDone(a)) return;
      if (!doneCol || a.columnId !== doneCol.id) a.prevColumnId = a.columnId;
      a.prevProgress = Number(a.progress) < 100 ? (Number(a.progress) || 0) : 0;
      a.completed = true;
      if (tripMode(trip) === "professional") a.progress = 100;
      if (doneCol) a.columnId = doneCol.id;
    } else {
      a.completed = false;
      a.done = false;
      if (a.status === "Concluído" || a.status === "done") a.status = "";
      if (tripMode(trip) === "professional") a.progress = a.prevProgress != null && a.prevProgress < 100 ? a.prevProgress : 0;
      if (doneCol && a.columnId === doneCol.id) {
        const back = tripColumns(trip).find(c => c.id === a.prevColumnId && c.id !== doneCol.id) || tripColumns(trip).find(c => c.id !== doneCol.id);
        if (back) a.columnId = back.id;
      }
    }
  }
  /** Atualiza campos de um cartão existente. Só mexe no que veio em args. */
  function updateCard(trip, a, args, from) {
    const changed = [];
    const str = v => (v == null ? null : String(v));
    if (str(args.title) && args.title.trim()) { a.name = args.title.replace(/\s+/g, " ").trim().slice(0, 160); changed.push("title"); }
    if (str(args.notes) != null && args.notes !== "") { a.notes = String(args.notes).slice(0, 8000); changed.push("notes"); }
    if (str(args.append_notes) && args.append_notes.trim()) {
      const stamp = new Date(now()).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
      a.notes = [String(a.notes || ""), `${String(args.append_notes).slice(0, 4000)}\n— WhatsApp ${from ? `+${from}` : ""} ${stamp}`.trim()].filter(Boolean).join("\n\n").slice(0, 12000);
      changed.push("notes");
    }
    if (ISO_DATE.test(args.start_date || "")) { a.start = args.start_date; if (!a.end || a.end < a.start) a.end = a.start; changed.push("start"); }
    if (ISO_DATE.test(args.end_date || "")) { a.end = args.end_date < (a.start || args.end_date) ? a.start : args.end_date; if (!a.start) a.start = a.end; changed.push("end"); }
    if (args.clear_dates === true) { a.start = ""; a.end = ""; changed.push("dates"); }
    if (str(args.list_name) && args.list_name.trim()) {
      const col = findList(trip, args.list_name);
      if (!col) return { error: "LIST_NOT_FOUND", lists: tripColumns(trip).map(c => c.title || c.id) };
      if (a.columnId !== col.id) {
        a.columnId = col.id;
        a.order = liveActs(trip).filter(x => x.columnId === col.id && x.id !== a.id).length;
        const dc = doneColumn(trip);
        if (dc && col.id === dc.id) setDone(trip, a, true);
        else if (dc && isDone(a) && a.completed) { a.completed = false; if (tripMode(trip) === "professional" && Number(a.progress) >= 100) a.progress = 0; }
      }
      changed.push("list");
    }
    if (str(args.priority) && args.priority.trim()) {
      const p = PRIORITIES[normTxt(args.priority).trim()];
      if (!p) return { error: "INVALID_PRIORITY", allowed: ["Crítica", "Alta", "Média", "Baixa"] };
      a.priority = p; changed.push("priority");
    }
    if (args.progress != null && args.progress !== "" && Number.isFinite(Number(args.progress))) {
      a.progress = Math.max(0, Math.min(100, Math.round(Number(args.progress))));
      if (a.progress >= 100) setDone(trip, a, true); else if (a.completed) a.completed = false;
      changed.push("progress");
    }
    if (str(args.assignee) != null && args.assignee !== "") { a.assignee = args.assignee === "-" ? "" : String(args.assignee).slice(0, 120); changed.push("assignee"); }
    if (str(args.location) != null && args.location !== "") { a.location = args.location === "-" ? "" : String(args.location).slice(0, 300); changed.push("location"); }
    if (str(args.type) && args.type.trim()) { a.type = String(args.type).slice(0, 60); changed.push("type"); }
    if (args.amount != null && args.amount !== "" && Number.isFinite(Number(args.amount))) {
      const v = Math.round(Number(args.amount) * 100) / 100;
      if (tripMode(trip) === "professional" || a.finDirection) {
        a.amount = Math.abs(v);
        if (args.amount_direction === "income" || args.amount_direction === "expense") a.finDirection = args.amount_direction;
        else if (!a.finDirection) a.finDirection = v < 0 ? "income" : "expense";
      } else a.extraCost = Math.abs(v);
      changed.push("amount");
    }
    const tagList = v => (Array.isArray(v) ? v : String(v || "").split(",")).map(x => String(x).trim()).filter(Boolean);
    if (args.add_tags) { a.tags = [...new Set([...(a.tags || []), ...tagList(args.add_tags)])].slice(0, 30); changed.push("tags"); }
    if (args.remove_tags) { const rm = new Set(tagList(args.remove_tags).map(normTxt)); a.tags = (a.tags || []).filter(t => !rm.has(normTxt(t))); changed.push("tags"); }
    if (typeof args.done === "boolean") { setDone(trip, a, args.done); changed.push("done"); }
    if (!changed.length) return { error: "NOTHING_TO_CHANGE" };
    touch(trip, a);
    if (ctx.auditLog) ctx.auditLog("whatsapp.card_updated", { detail: `Cartão "${a.name}" (${a.id}) editado via WhatsApp no projeto ${trip.id}: ${[...new Set(changed)].join(", ")}` });
    return { ok: true, changed: [...new Set(changed)], card: cardView(trip, a) };
  }
  function editSubtasks(trip, a, args) {
    if (!Array.isArray(a.subtasks)) a.subtasks = [];
    const done = [];
    const pickIdx = ref => {
      const n = Number(ref);
      if (Number.isInteger(n) && n >= 1 && n <= a.subtasks.length) return n - 1;
      const w = normTxt(ref).trim();
      return w ? a.subtasks.findIndex(st => normTxt(st.text || st.title || "").includes(w)) : -1;
    };
    const list = v => (Array.isArray(v) ? v : v == null || v === "" ? [] : [v]).map(x => String(x).trim()).filter(Boolean);
    // Datas do item do checklist (mesmo formato que o app usa: startDate / dueDate, AAAA-MM-DD)
    const isIso = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
    const dateErrors = [];
    const applyDates = (st, sd, dd, label) => {
      const s = sd == null || sd === "" ? "" : String(sd).trim();
      const d = dd == null || dd === "" ? "" : String(dd).trim();
      if ((s && !isIso(s)) || (d && !isIso(d))) { dateErrors.push(`${label}: data inválida (use AAAA-MM-DD)`); return false; }
      if (s && d && s > d) { dateErrors.push(`${label}: início depois do término`); return false; }
      if (s) st.startDate = s; else if (sd === "") delete st.startDate;
      if (d) st.dueDate = d; else if (dd === "") delete st.dueDate;
      return true;
    };
    for (const it of (Array.isArray(args.add_items) ? args.add_items : [])) {
      const text = String(it?.text || "").trim();
      if (!text) continue;
      const st = { id: ctx.uid("st_"), text: text.slice(0, 200), done: false };
      if (applyDates(st, it.start_date, it.due_date, `+${text.slice(0, 40)}`)) { a.subtasks.push(st); done.push(`+${text}`); }
    }
    for (const up of (Array.isArray(args.update_items) ? args.update_items : [])) {
      const i = pickIdx(up?.ref);
      if (i < 0) { dateErrors.push(`item "${up?.ref}" não encontrado`); continue; }
      const st = a.subtasks[i];
      if (up.text != null && String(up.text).trim()) st.text = String(up.text).trim().slice(0, 200);
      if (applyDates(st, up.start_date, up.due_date, `#${i + 1}`)) done.push(`~${i + 1}`);
    }
    for (const text of list(args.add)) { a.subtasks.push({ id: ctx.uid("st_"), text: text.slice(0, 200), done: false }); done.push(`+${text}`); }
    for (const ref of list(args.check)) { const i = pickIdx(ref); if (i >= 0) { a.subtasks[i].done = true; done.push(`✓${i + 1}`); } }
    for (const ref of list(args.uncheck)) { const i = pickIdx(ref); if (i >= 0) { a.subtasks[i].done = false; done.push(`○${i + 1}`); } }
    const rmIdx = list(args.remove).map(pickIdx).filter(i => i >= 0).sort((x, y) => y - x);
    for (const i of [...new Set(rmIdx)]) { a.subtasks.splice(i, 1); done.push(`-${i + 1}`); }
    if (!done.length) return { error: dateErrors.length ? "INVALID_DATES" : "NOTHING_TO_CHANGE", details: dateErrors, subtasks: cardView(trip, a).subtasks };
    touch(trip, a);
    const out = { ok: true, card: a.name, subtasks: cardView(trip, a).subtasks };
    if (dateErrors.length) out.date_warnings = dateErrors;
    return out;
  }
  function trashCard(trip, cardId, from) {
    const acts = trip.data?.activities;
    const idx = Array.isArray(acts) ? acts.findIndex(x => x && x.id === cardId) : -1;
    if (idx < 0) return { error: "CARD_NOT_FOUND" };
    const [card] = acts.splice(idx, 1);
    if (!Array.isArray(trip.data.trash)) trip.data.trash = [];
    const entry = { id: `tr_${now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, kind: "card", card, deletedAt: new Date(now()).toISOString(), deletedBy: from ? `WhatsApp +${from}` : "WhatsApp", columnId: String(card.columnId || "") };
    for (const x of acts) {
      if (!x || !Array.isArray(x.deps)) continue;
      const keep = x.deps.filter(d => String(d?.id) !== String(cardId));
      if (keep.length !== x.deps.length) {
        entry.depRefs = entry.depRefs || [];
        x.deps.filter(d => String(d?.id) === String(cardId)).forEach(d => entry.depRefs.push({ succId: x.id, dep: { ...d } }));
        x.deps = keep;
      }
    }
    // v219 (M-01): despesas do Splitwise geradas pelo cartão viajam com ele para a Lixeira
    const sw = trip.data.splitwise;
    if (sw && Array.isArray(sw.expenses)) {
      const linked = sw.expenses.filter(e => e && String(e.sourceActivityId || "") === String(cardId));
      if (linked.length) { entry.splitwiseExpenses = linked; sw.expenses = sw.expenses.filter(e => !linked.includes(e)); }
    }
    trip.data.trash.unshift(entry);
    touch(trip, null);
    if (ctx.auditLog) ctx.auditLog("whatsapp.card_trashed", { detail: `Cartão "${card.name}" (${card.id}) movido para a lixeira via WhatsApp no projeto ${trip.id}` });
    return { ok: true, trashed: card.name, restorable_days: 30 };
  }
  function restoreCard(trip, query) {
    const tr = Array.isArray(trip.data?.trash) ? trip.data.trash : [];
    const w = normTxt(query).trim();
    const i = tr.findIndex(e => e && e.kind === "card" && e.card && (e.card.id === query || (w && normTxt(e.card.name).includes(w))));
    if (i < 0) return { error: "NOT_IN_TRASH", trash: tr.filter(e => e?.kind === "card").slice(0, 10).map(e => e.card?.name) };
    const [e] = tr.splice(i, 1);
    if (!Array.isArray(trip.data.activities)) trip.data.activities = [];
    const cols = tripColumns(trip);
    if (!cols.some(c => c.id === e.card.columnId)) e.card.columnId = cols[0].id;
    trip.data.activities.unshift(e.card);
    for (const ref of e.depRefs || []) {
      const succ = trip.data.activities.find(x => x && x.id === ref.succId);
      if (succ) { succ.deps = Array.isArray(succ.deps) ? succ.deps : []; if (!succ.deps.some(d => d.id === ref.dep.id)) succ.deps.push(ref.dep); }
    }
    if (Array.isArray(e.splitwiseExpenses) && e.splitwiseExpenses.length) {
      if (!trip.data.splitwise || typeof trip.data.splitwise !== "object") trip.data.splitwise = {};
      if (!Array.isArray(trip.data.splitwise.expenses)) trip.data.splitwise.expenses = [];
      const have = new Set(trip.data.splitwise.expenses.map(x => x && x.id));
      for (const x of e.splitwiseExpenses) if (x && !have.has(x.id)) trip.data.splitwise.expenses.push(x);
    }
    touch(trip, e.card);
    return { ok: true, restored: e.card.name, card_id: e.card.id, link: linkTo(trip, { card: e.card.id }) };
  }
  function manageList(trip, args) {
    const cols = columnsRef(trip);
    const action = String(args.action || "");
    if (action === "create") {
      const title = String(args.name || "").trim().slice(0, 80);
      if (!title) return { error: "NAME_REQUIRED" };
      if (findList(trip, title)) return { error: "LIST_EXISTS" };
      const isPro = tripMode(trip) === "professional";
      cols.push({ id: ctx.uid(isPro ? "col_" : "pcol_"), title });
      touch(trip, null);
      return { ok: true, created: title, lists: cols.map(c => c.title || c.id) };
    }
    if (action === "rename") {
      const col = findList(trip, args.name);
      const nn = String(args.new_name || "").trim().slice(0, 80);
      if (!col) return { error: "LIST_NOT_FOUND", lists: cols.map(c => c.title || c.id) };
      if (!nn) return { error: "NEW_NAME_REQUIRED" };
      const real = cols.find(c => c.id === col.id);
      if (real) real.title = nn;
      touch(trip, null);
      return { ok: true, renamed: nn, lists: cols.map(c => c.title || c.id) };
    }
    return { ok: true, lists: cols.map(c => ({ name: c.title || c.id, cards: liveActs(trip).filter(a => a.columnId === c.id).length })) };
  }

  /** Cria cartão no projeto (padrão Email-to-Card: 1ª lista do quadro, ou a lista pedida). */
  function createCard(trip, { title, notes = "", start = "", end = "", listName = "", from = "", media = null }) {
    if (!trip.data || typeof trip.data !== "object") trip.data = { mode: tripMode(trip), activities: [] };
    if (!Array.isArray(trip.data.activities)) trip.data.activities = [];
    const cols = tripColumns(trip);
    const wanted = String(listName || "").trim().toLowerCase();
    const col = (wanted && cols.find(c => String(c.title || "").trim().toLowerCase() === wanted)) || cols[0];
    const t = now();
    const iso = /^\d{4}-\d{2}-\d{2}$/;
    const s = iso.test(start) ? start : todayIso();
    const e = iso.test(end) && end >= s ? end : s;
    const id = ctx.uid("act_");
    const stamp = new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
    const fullNotes = [String(notes || "").slice(0, 8000), `---\nWhatsApp · ${stamp}`].filter(Boolean).join("\n\n"); // v151: sem o telefone do remetente
    const att = saveMediaAttachment(trip, id, media, "WhatsApp");
    const base = {
      id, name: String(title || "WhatsApp").replace(/\s+/g, " ").trim().slice(0, 160) || "WhatsApp", type: "Tarefa", columnId: col.id,
      start: s, end: e, notes: fullNotes, subtasks: [], tags: ["WhatsApp"], attachments: att ? [att] : [],
      source: "whatsapp", inboundFrom: from ? `+${from}` : "", createdAt: t
    };
    const card = tripMode(trip) === "professional"
      ? { ...base, priority: "Média", progress: 0, completed: false, labels: [] }
      : { ...base, extraCost: 0, tickets: [] };
    // v158: cartão novo entra no topo da lista
    const orders = trip.data.activities.filter(a => a && (a.columnId === col.id || a.personalColId === col.id)).map(a => Number(a.order)).filter(Number.isFinite);
    card.order = orders.length ? Math.min(...orders) - 1 : 0;
    if (tripMode(trip) !== "professional") card.personalColId = card.personalColId || col.id;
    trip.data.activities.unshift(card);
    trip.updatedAt = t;
    trip.revision = (trip.revision || 1) + 1;
    if (ctx.pushNotificationToUser && ctx.getAllTripMemberIds) {
      for (const uidMember of ctx.getAllTripMemberIds(trip, null)) {
        try {
          ctx.pushNotificationToUser(uidMember, {
            kind: "share", actionKey: "whatsapp_card_created", actorName: from ? `WhatsApp +${from}` : "WhatsApp", actorId: "",
            entityTitle: card.name, projectId: trip.id, projectTitle: tripTitle(trip), targetMode: tripMode(trip),
            targetTab: tripMode(trip) === "professional" ? "pro-board" : "personal-board", entityType: "card", entityId: id, section: "card"
          });
        } catch {}
      }
    }
    if (ctx.auditLog) ctx.auditLog("whatsapp.card_created", { detail: `Cartão "${card.name}" (${id}) via WhatsApp no projeto ${trip.id}` });
    return { card, list: col.title || col.id };
  }

  /* ---------- Mensagem recebida ---------- */
  function parseIncoming(data) {
    const raw = data.message || {};
    let m = raw.ephemeralMessage?.message || raw.viewOnceMessageV2?.message || raw.viewOnceMessage?.message || raw;
    if (m.documentWithCaptionMessage?.message) m = m.documentWithCaptionMessage.message;
    const text = String(m.conversation || m.extendedTextMessage?.text || m.imageMessage?.caption || m.documentMessage?.caption || "").trim();
    let kind = "text", sub = null;
    if (m.imageMessage) { kind = "image"; sub = m.imageMessage; }
    else if (m.audioMessage) { kind = "audio"; sub = m.audioMessage; }
    else if (m.documentMessage) { kind = "document"; sub = m.documentMessage; }
    else if (m.videoMessage) { kind = "document"; sub = m.videoMessage; }
    else if (!text) kind = "unsupported";
    let mimeType = String(sub?.mimetype || "").split(";")[0].trim().toLowerCase();
    if (kind === "audio" && (!mimeType || mimeType === "audio/ogg")) mimeType = "audio/ogg";
    if (kind === "image" && !mimeType) mimeType = "image/jpeg";
    if (kind === "document" && !mimeType) mimeType = "application/octet-stream";
    // v158: a IA lê PDF, imagem, texto e áudio; os demais arquivos (Excel, PowerPoint, Word, vídeo…) só viram anexo
    const readable = kind !== "document" || /^(application\/pdf|image\/|text\/(plain|csv|markdown|html)|audio\/)/.test(mimeType);
    // v158: resposta a uma mensagem citada (o texto citado entra como contexto)
    const ci = m.extendedTextMessage?.contextInfo || sub?.contextInfo || m.imageMessage?.contextInfo || m.documentMessage?.contextInfo || null;
    const qm = ci?.quotedMessage || null;
    let quoted = "";
    if (qm) {
      const qq = qm.documentWithCaptionMessage?.message || qm;
      quoted = String(qq.conversation || qq.extendedTextMessage?.text || qq.imageMessage?.caption || qq.documentMessage?.caption || qq.videoMessage?.caption || "").trim();
      if (!quoted && qq.documentMessage) quoted = `[arquivo: ${qq.documentMessage.fileName || "documento"}]`;
      else if (!quoted && qq.imageMessage) quoted = "[imagem]";
      else if (!quoted && qq.audioMessage) quoted = "[áudio]";
      quoted = quoted.slice(0, 1500);
    }
    return { text, kind, mimeType, readable, quoted, fileName: sub?.fileName || "", seconds: Math.max(0, Number(sub?.seconds) || 0), inlineBase64: String(raw.base64 || data.base64 || "").replace(/^data:[^,]*,/, "") };
  }
  async function loadMedia(instance, data, parsed) {
    if (!["image", "audio", "document"].includes(parsed.kind)) return null;
    let b64 = parsed.inlineBase64;
    let mime = parsed.mimeType;
    if (!b64) {
      const r = await evo("POST", `/chat/getBase64FromMediaMessage/${encodeURIComponent(instance)}`, { message: { key: data.key, message: data.message }, convertToMp4: false });
      b64 = String(r?.base64 || "").replace(/^data:[^,]*,/, "");
      if (r?.mimetype) mime = String(r.mimetype).split(";")[0].trim().toLowerCase();
    }
    if (!b64 || b64.length * 0.75 > MEDIA_MAX_BYTES) return null;
    return { base64: b64, mimeType: mime || "application/octet-stream", kind: parsed.kind, fileName: parsed.fileName, readable: parsed.readable !== false };
  }

  /* ---------- Agente Gemini com Function Calling ---------- */
  const TOOL_DECLS = {
    list_projects: { name: "list_projects", description: "List the user's projects (Personal and Professional) with id, title, mode and number of cards." },
    project_summary: {
      name: "project_summary", description: "Executive summary of one project: progress, overdue cards, next 7 days, lists and finance totals.",
      parameters: { type: "object", properties: { project_id: { type: "string", description: "Project id from list_projects" } }, required: ["project_id"] }
    },
    search_cards: {
      name: "search_cards", description: "Search cards by words in title, notes, tags or assignee. Empty query lists recent cards.",
      parameters: { type: "object", properties: { query: { type: "string" }, project_id: { type: "string", description: "Optional: restrict to one project" } }, required: ["query"] }
    },
    search_files: {
      name: "search_files", description: "Search files/attachments stored in the user's projects by file name or card title. Empty query lists the most recent files. Returns file_id to use with send_file.",
      parameters: { type: "object", properties: { query: { type: "string" }, project_id: { type: "string", description: "Optional: restrict to one project" } }, required: ["query"] }
    },
    send_file: {
      name: "send_file", description: "Send a stored file (by file_id from search_files) to the user in this WhatsApp chat. The file is delivered right after your text reply.",
      parameters: { type: "object", properties: { file_id: { type: "string" }, caption: { type: "string", description: "Optional short caption" } }, required: ["file_id"] }
    },
    next_boarding_pass: {
      name: "next_boarding_pass",
      description: "Find the user's NEXT departure (flight, train, bus or ship) in chronological order from now, queue its boarding pass / ticket file to be sent in this chat and return the trip details (route, departure and arrival time, carrier and flight number, locator/PNR, seat, terminal, gate, passenger, other legs of the same trip). count = how many next departures (default 1, max 3).",
      parameters: { type: "object", properties: { count: { type: "number" } } }
    },
    attach_to_card: {
      name: "attach_to_card", description: "Attach the file/image/audio the user sent in THIS message to an EXISTING card (card_id from search_cards). Use when the user asks to attach/save the file to a card.",
      parameters: { type: "object", properties: { card_id: { type: "string" }, project_id: { type: "string" } }, required: ["card_id"] }
    },
    get_card: {
      name: "get_card", description: "Full details of one card: notes, dates, list, priority, progress, assignee, tags, numbered subtasks and attachments.",
      parameters: { type: "object", properties: { card_id: { type: "string" } }, required: ["card_id"] }
    },
    update_card: {
      name: "update_card",
      description: "Edit an EXISTING card (card_id from search_cards). Send only the fields to change. Use list_name to move it to another list, done=true/false to complete or reopen, progress 0-100, append_notes to add a note keeping the old text, notes to replace all notes. Use '-' to clear assignee/location.",
      parameters: {
        type: "object",
        properties: {
          card_id: { type: "string" }, title: { type: "string" }, notes: { type: "string" }, append_notes: { type: "string" },
          start_date: { type: "string", description: "YYYY-MM-DD" }, end_date: { type: "string", description: "YYYY-MM-DD" }, clear_dates: { type: "boolean" },
          list_name: { type: "string" }, done: { type: "boolean" }, priority: { type: "string", description: "Crítica, Alta, Média or Baixa" },
          progress: { type: "number" }, assignee: { type: "string" }, location: { type: "string" }, type: { type: "string" },
          amount: { type: "number" }, amount_direction: { type: "string", description: "income or expense" },
          add_tags: { type: "array", items: { type: "string" } }, remove_tags: { type: "array", items: { type: "string" } }
        },
        required: ["card_id"]
      }
    },
    edit_subtasks: {
      name: "edit_subtasks", description: "Add, check, uncheck, remove or date subtasks (checklist items) of a card. Checklist items HAVE their own start_date and due_date fields: put dates there (add_items / update_items), never in the item text. Refer to existing items by number (from get_card) or by part of their text. Dates are YYYY-MM-DD.",
      parameters: {
        type: "object",
        properties: {
          card_id: { type: "string" }, add: { type: "array", items: { type: "string" } }, check: { type: "array", items: { type: "string" } },
          uncheck: { type: "array", items: { type: "string" } }, remove: { type: "array", items: { type: "string" } },
          add_items: { type: "array", description: "New items with optional dates", items: { type: "object", properties: { text: { type: "string" }, start_date: { type: "string" }, due_date: { type: "string" } }, required: ["text"] } },
          update_items: { type: "array", description: "Existing items (by number or text) to rename or re-date. Use start_date/due_date; empty string clears a date.", items: { type: "object", properties: { ref: { type: "string" }, text: { type: "string" }, start_date: { type: "string" }, due_date: { type: "string" } }, required: ["ref"] } }
        },
        required: ["card_id"]
      }
    },
    delete_card: {
      name: "delete_card", description: "Move a card to the project's Trash (restorable for 30 days). Only when the user clearly asks to delete/remove that card.",
      parameters: { type: "object", properties: { card_id: { type: "string" } }, required: ["card_id"] }
    },
    restore_card: {
      name: "restore_card", description: "Restore a card from the project's Trash by card id or part of its title.",
      parameters: { type: "object", properties: { project_id: { type: "string" }, query: { type: "string" } }, required: ["query"] }
    },
    manage_lists: {
      name: "manage_lists", description: "Lists (columns) of a project board: action 'show' lists them with card counts, 'create' adds a list (name), 'rename' renames list name to new_name.",
      parameters: { type: "object", properties: { project_id: { type: "string" }, action: { type: "string", description: "show, create or rename" }, name: { type: "string" }, new_name: { type: "string" } }, required: ["action"] }
    },
    export_file: {
      name: "export_file",
      description: "Generate a file from one project (project_id) or several/all projects (project_ids, or project_id 'all') and send it in this chat. kind: 'annual_calendar' (Timeline annual calendar image, by type lanes), 'gantt' (Gantt chart image, one row per card), 'monthly_calendar' (month grid image), 'report' (Word .docx), 'spreadsheet' (CSV of cards) or 'ics'. Calendars show only WEEKS by default (no day numbers); set show_days=true ONLY when the user asks for days. Apply every filter the user dictates (types, lists, tags, assignee, priority, status, query, card date range filter_from/filter_to). Period: year, or from_date/to_date (or fit_events to fit the cards); for monthly_calendar use month (1-12) + year.",
      parameters: {
        type: "object",
        properties: {
          project_id: { type: "string", description: "a project id, or 'all'" },
          project_ids: { type: "array", items: { type: "string" }, description: "several projects in one image" },
          kind: { type: "string", description: "annual_calendar, gantt, monthly_calendar, report, spreadsheet or ics" },
          year: { type: "number" }, month: { type: "number", description: "1-12, for monthly_calendar" },
          from_date: { type: "string", description: "YYYY-MM-DD, start of the displayed period" }, to_date: { type: "string", description: "YYYY-MM-DD, end of the displayed period" },
          fit_events: { type: "boolean" }, show_days: { type: "boolean", description: "true only if the user asks to show days" },
          types: { type: "array", items: { type: "string" }, description: "card types, e.g. Viagem, Reunião, Voo" },
          lists: { type: "array", items: { type: "string" }, description: "list/column names" },
          tags: { type: "array", items: { type: "string" } },
          assignee: { type: "string" }, priority: { type: "string" },
          status: { type: "string", description: "all, open, done, overdue or upcoming" },
          query: { type: "string", description: "text contained in card name/notes/location" },
          filter_from: { type: "string", description: "YYYY-MM-DD, only cards touching this range" }, filter_to: { type: "string", description: "YYYY-MM-DD" }
        },
        required: ["kind"]
      }
    },
    notification_settings: {
      name: "notification_settings",
      description: "Show or change the user's proactive WhatsApp notifications (sent by Ziza without the user asking): daily summary at daily_time (today, deadlines, overdue, tomorrow, with links), deadline alerts due_days before, reminders event_minutes before timed events/meetings/boardings with the card link, meeting link and attachments. action 'show' or 'update'. projects = list of project_ids (empty = all). people filters cards by assignee: 'all', 'me' (only the user's cards; me_names = extra names that mean the user) or 'custom' (people_names); include_unassigned keeps cards without assignee; people_reminders applies the filter to event reminders too.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", description: "show or update" }, enabled: { type: "boolean" }, daily: { type: "boolean" }, daily_time: { type: "string", description: "HH:MM" },
          due_days: { type: "number", description: "0-30, 0 turns deadline alerts off" }, overdue: { type: "boolean" }, events: { type: "boolean" },
          event_minutes: { type: "number", description: "5-1440" }, event_files: { type: "boolean" }, timezone: { type: "string", description: "IANA zone, e.g. America/Sao_Paulo" },
          projects: { type: "array", items: { type: "string" } },
          people: { type: "string", description: "all, me or custom" }, people_names: { type: "array", items: { type: "string" } },
          me_names: { type: "array", items: { type: "string" } }, include_unassigned: { type: "boolean" }, people_reminders: { type: "boolean" }
        },
        required: ["action"]
      }
    },
    google_calendar_sync: {
      name: "google_calendar_sync",
      description: "Automatic Google Calendar sync of a project: every change in Ziza (create, edit, move dates, delete) is applied to a dedicated Google calendar within about a minute. action 'status', 'enable', 'disable' or 'sync_now'. If Google is not connected yet, give the user the returned connect_link (one-time authorization in the app).",
      parameters: { type: "object", properties: { project_id: { type: "string" }, action: { type: "string", description: "status, enable, disable or sync_now" } }, required: ["action"] }
    },
    create_card: {
      name: "create_card", description: "Create a new card (task) in a project. If list_name is omitted the card goes to the first list of the board. Any media the user sent in this message is attached automatically.",
      parameters: {
        type: "object",
        properties: {
          project_id: { type: "string" }, title: { type: "string" }, notes: { type: "string" },
          start_date: { type: "string", description: "YYYY-MM-DD" }, end_date: { type: "string", description: "YYYY-MM-DD" },
          list_name: { type: "string", description: "Optional exact list name" },
          priority: { type: "string", description: "Optional: Crítica, Alta, Média or Baixa" }, assignee: { type: "string", description: "Responsible person; several names separated by commas. Prefer names from project_summary.people" },
          type: { type: "string", description: "Card type/category (e.g. Evento, Fase, Marco, Tarefa). Prefer a value from project_summary.card_types" },
          location: { type: "string" }, amount: { type: "number" }, tags: { type: "array", items: { type: "string" }, description: "ALWAYS 1-4 short lowercase tags about the subject (e.g. bus ticket -> [\"viagem\", \"ônibus\"]; invoice -> [\"financeiro\", \"boleto\"]). Prefer existing project tags. The tag WhatsApp is added automatically." },
          subtasks: { type: "array", items: { type: "string" }, description: "Optional checklist items" }
        },
        required: ["project_id", "title"]
      }
    }
  };

  /** v150: raciocínio baixo no Copiloto (conversa e ferramentas simples). */
  function waThinking(model) {
    const m = String(model || "");
    if (/^gemini-2\./.test(m)) return /pro/.test(m) ? null : { thinkingBudget: 512 };
    if (/^gemini-[3-9]/.test(m)) return { thinkingLevel: "low" };
    return null;
  }
  /** v158: se o Google recusar a chave principal do sistema, repete com a reserva. */
  async function geminiGenerate(apiKey, payload, meter) {
    const g = ctx.aiGuard || {};
    try {
      const out = await geminiGenerateOnce(apiKey, payload, meter);
      try { g.health && g.health(apiKey, true); } catch {}
      return out;
    } catch (err) {
      if (!g.isKeyError || !g.isKeyError(err)) throw err;
      try { g.health && g.health(apiKey, false, err.message); } catch {}
      const backup = g.backupFor ? g.backupFor(apiKey) : "";
      if (!backup) throw err;
      const out = await geminiGenerateOnce(backup, payload, meter);
      try { g.health && g.health(backup, true); } catch {}
      return out;
    }
  }
  async function geminiGenerateOnce(apiKey, payload, meter) {
    const models = [...new Set((ctx.geminiModels ? ctx.geminiModels() : ["gemini-3.8-flash"]).map(m => String(m || "").replace(/^models\//, "").trim()).filter(Boolean))];
    let lastErr = null;
    if (ctx.aiGuard) ctx.aiGuard.assert(apiKey); // v144: teto global de IA
    for (let i = 0; i < models.length; i++) {
      const model = models[i];
      const thinking = meter && meter.noThinking ? null : waThinking(model);
      const body = { ...payload, generationConfig: { maxOutputTokens: 2048, ...(payload.generationConfig || {}), ...(thinking ? { thinkingConfig: thinking } : {}) } };
      const resp = await doFetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout ? AbortSignal.timeout(60000) : undefined
      });
      const json = await resp.json().catch(() => null);
      if (resp.ok) {
        try { if (ctx.aiGuard) ctx.aiGuard.record(apiKey, json?.usageMetadata, "whatsapp"); } catch {}
        try { if (meter) meter.usd += billing().costUsdOf ? billing().costUsdOf(json?.usageMetadata) : 0; } catch {}
        return json;
      }
      const errMsg = json?.error?.message || `Gemini HTTP ${resp.status}`;
      lastErr = new Error(errMsg);
      lastErr.geminiStatus = resp.status;
      if (resp.status === 400 && thinking && /thinking/i.test(errMsg) && meter && !meter.noThinking) { meter.noThinking = true; i--; continue; }
      if ([400, 404, 410].includes(resp.status) && /no longer available|not found|not supported|deprecated|invalid.*model|models\//i.test(errMsg)) continue;
      throw lastErr;
    }
    throw lastErr || new Error("Nenhum modelo Gemini disponível.");
  }

  /**
   * @param scope { user, trips, allowCreate, autoCards, lang, media, from, sessionKey, text }
   */
  async function runAgent(apiKey, scope) {
    const w = store();
    const sess = w.sessions[scope.sessionKey];
    const history = sess && now() - (sess.updatedAt || 0) < SESSION_TTL_MS ? sess.history || [] : [];
    const tripsById = new Map(scope.trips.map(t => [t.id, t]));
    const toolNames = ["project_summary", "search_cards", "get_card", "search_files", "send_file", "export_file", "next_boarding_pass"];
    if (scope.user) toolNames.push("notification_settings", "google_calendar_sync");
    if (scope.trips.length > 1) toolNames.unshift("list_projects");
    if (scope.allowCreate) toolNames.push("create_card", "update_card", "edit_subtasks", "delete_card", "restore_card", "manage_lists");
    if (scope.allowCreate && scope.media) toolNames.push("attach_to_card");
    /* v218 (C-12): número externo (não é membro do projeto) só consulta e cria —
       nunca recebe arquivos, nem exclui cartões, nem mexe nas listas. */
    if (scope.restricted) {
      for (const blocked of RESTRICTED_TOOLS) {
        const i = toolNames.indexOf(blocked);
        if (i >= 0) toolNames.splice(i, 1);
      }
    }
    /* v218 (C-12): exclusão só com confirmação de verdade — o servidor guarda o pedido e
       só apaga depois que a PRÓXIMA mensagem da pessoa confirmar. */
    const confirmedDeletes = new Set(
      sess && Array.isArray(sess.pendingDeletes) && isConfirmationText(scope.text)
        ? sess.pendingDeletes.filter(p => p && p.expiresAt > now()).map(p => `${p.tripId}:${p.cardId}`)
        : []
    );
    const newPendingDeletes = [];
    const label = LANG_LABEL[normLang(scope.lang) || "en-US"];
    const projectLines = scope.trips.slice(0, 40).map(t => `- ${t.id}: ${tripTitle(t)} (${tripMode(t)})`).join("\n");
    const system = [
      scope.appChat
        ? "You are Ziza, the AI assistant built into the Ziza planner app (Personal and Professional projects, Kanban boards with lists and cards). You chat with the user in a panel inside the app, not on WhatsApp."
        : "You are the Ziza Copilot, an assistant inside WhatsApp for the Ziza planner (Personal and Professional projects, Kanban boards with lists and cards).",
      scope.appChat ? "APP CHAT: links you paste become buttons that open the card or project right in the app. Files from send_file/export_file appear as download buttons under your reply. A line like [App context: ...] tells you what the user is looking at; when they say \"this card\" or \"this project\" use it. Before deleting cards (delete_card) or changing more than 3 cards at once, first describe what you will do and ask for confirmation, ending your message with the exact marker [[CONFIRM]]; act only after the user confirms." : "",
      `Today is ${todayIso()}. Always reply in ${label}, unless the user clearly writes in another language.`,
      "LINKS: every project, card/event and file result has a direct 'link' (or 'card_link') URL that opens it in the Ziza app. Whenever the user asks for a link, URL or 'where to open' something, find it with the tools and paste the exact URL on its own line. Never say links cannot be generated and never invent or alter URLs.",
      "Use the tools to read real data; never invent projects or cards. Keep replies short for WhatsApp (max ~12 lines), plain text with *bold* allowed, no emojis.",
      "When the user asks to create a task/card, call create_card. If the project is ambiguous, ask which one.",
      "CARD QUALITY: every card you create must be complete: a clear title, the best matching type from project_summary.card_types (e.g. a bus/flight/train ticket -> Viagem/Deslocamento/Transporte, a bill -> Financeiro/Pagamento, a meeting -> Reunião), 1-4 subject tags, dates and times, location, amount and the useful details (locator, seat, company, addresses, values) in notes. Read attached tickets/receipts carefully to fill these fields.",
      "QUOTED MESSAGES: text starting with [Replying to: \"...\"] means the user replied to that earlier message; use it to understand which card, file or item they mean.",
      "When the message is a list or table of several items (one per line, or blocks with labels such as Evento/Event, Fase/Phase, Categoria/Category, Responsável/Responsible, Marco/Milestone, Data/Date, Local/Location), call project_summary first, then create one card per item with create_card, filling the structured fields: Responsável -> assignee, Evento/Fase/Categoria/Marco -> type (pick from card_types), Data -> start_date/end_date, Local -> location, Prioridade -> priority, Valor -> amount. Put in notes only free text that fits no field; never copy the field labels nor the sender's phone number into notes.",
      scope.allowCreate ? "You CAN do everything the app does with cards: edit any field (update_card), move between lists, complete or reopen, change dates, priority, progress, assignee, tags, notes, amount, manage subtasks (edit_subtasks; checklist items have their own start/due dates, set them with add_items/update_items and never write dates in the item text), delete to the Trash (delete_card, restorable 30 days), restore (restore_card) and create/rename lists (manage_lists). Never say editing is not possible. First find the card with search_cards (use get_card for details); if several cards match, ask which one. You may call several tools to do bulk changes. After changing, confirm briefly what changed." : "",
      "Audio: transcribe and act on the request. Images/PDFs: read the content (tickets, receipts, documents) and use it.",
      "EXPORTS: you CAN generate and send files with export_file: calendar images (annual_calendar = annual calendar by type lanes, gantt = Gantt chart, monthly_calendar = month grid), a Word report, a CSV spreadsheet and an .ics file, for one project, several or all projects. When the user asks for \"the calendar\" without saying which, send annual_calendar of the current year with weeks only (show_days false). Turn every filter the user dictates (type, list, tag, assignee, priority, status, text, period) into export_file arguments; only show day numbers when asked. Never say you cannot access the app screen or that a calendar type or filter is not possible.",
      scope.user ? "NOTIFICATIONS: you CAN turn on proactive WhatsApp notifications (daily summary, deadlines, overdue, reminders before meetings/boardings with links and attachments) with notification_settings. They are also configurable in the app at My Profile > WhatsApp Copilot. Never say proactive notifications are not supported." : "",
      scope.user ? "GOOGLE CALENDAR: you CAN turn on automatic Google Calendar sync per project with google_calendar_sync (changes in Ziza are applied to Google Calendar automatically, deletions included). Never say it is not possible." : "",
      "BOARDING: when the user asks for the next boarding pass, ticket, flight, train or trip (\"meu próximo cartão de embarque\", \"próximo voo\", \"next boarding pass\"), call next_boarding_pass: it already queues the boarding pass file. Then reply with a short trip summary: route (from → to), date, departure and arrival times, carrier and flight/line number, *locator* (PNR), seat, terminal and gate when known, passenger, the other upcoming legs of the same trip, and the card link on its own line. Omit empty fields; never invent data. If no file was found, say the card has no boarding pass attached yet.\n" +
      "Files: you CAN send stored project files to the user. When asked for a file/document/attachment, call search_files and then send_file with the right file_id (several files allowed, max 5). Never say you cannot send files.",
      scope.media && scope.allowCreate ? "The user attached a file in this message. If they ask to attach/save it to an existing card, find the card with search_cards and call attach_to_card; if they ask for a new card, create_card attaches it automatically." : "",
      scope.autoCards ? "AUTO-CARDS MODE: whenever the message describes a task, request, booking, document or reminder, create a card for it with a clear title and the useful details in notes." : "",
      scope.trips.length === 1 ? `This conversation is bound to the single project ${scope.trips[0].id} (${tripTitle(scope.trips[0])}). Use it for every tool call.` : `Projects available:\n${projectLines}`
    ].filter(Boolean).join("\n");

    const userParts = [];
    if (scope.text) userParts.push({ text: scope.text });
    if (scope.media && scope.media.readable !== false) userParts.push({ inlineData: { mimeType: scope.media.mimeType, data: scope.media.base64 } });
    else if (scope.media) userParts.push({ text: `[The user attached the file "${scope.media.fileName || "file"}" (${scope.media.mimeType}). Its content cannot be read here, but it can be saved: attach it to the card the user mentions (attach_to_card) or create a card for it (create_card attaches it). Use the file name to choose a good title, type and tags.]` });
    if (!userParts.length) userParts.push({ text: "(empty message)" });
    const contents = [
      ...history.map(h => ({ role: h.role === "model" ? "model" : "user", parts: [{ text: String(h.text || "").slice(0, 900) }] })),
      { role: "user", parts: userParts }
    ];
    const created = [];
    const createdInfo = [];
    const changedTrips = new Set();
    const filesToSend = [];
    let mediaUsed = false;
    const db0 = ctx.getDb();
    const exec = async (name, args = {}) => {
      const pick = id => tripsById.get(String(id || "")) || (scope.trips.length === 1 ? scope.trips[0] : null);
      if (name === "list_projects") return { projects: scope.trips.map(t => ({ project_id: t.id, title: tripTitle(t), mode: tripMode(t), cards: liveActs(t).length, link: linkTo(t) })) };
      if (name === "project_summary") { const t = pick(args.project_id); return t ? projectSummary(t) : { error: "PROJECT_NOT_FOUND" }; }
      if (name === "search_cards") { const t = args.project_id ? pick(args.project_id) : null; return { results: searchCards(t ? [t] : scope.trips, args.query) }; }
      if (name === "create_card" && scope.allowCreate) {
        const t = pick(args.project_id);
        if (!t) return { error: "PROJECT_NOT_FOUND" };
        if (scope.user && !["owner", "editor", "admin"].includes(ctx.getTripAccess(t, scope.user) || "")) return { error: "READ_ONLY_PROJECT" };
        const media = created.length || mediaUsed ? null : scope.media; // anexa a mídia só uma vez
        if (media) mediaUsed = true;
        const r = createCard(t, { title: args.title, notes: args.notes, start: args.start_date, end: args.end_date, listName: args.list_name, from: scope.from, media });
        const extra = {};
        for (const k of ["priority", "location", "amount"]) if (args[k] != null && args[k] !== "") extra[k] = args[k];
        if (args.type) extra.type = matchExisting(projectTypes(t), args.type);
        if (args.assignee) { const ppl = projectPeople(t); extra.assignee = String(args.assignee).split(/[,;]/).map(x => matchExisting(ppl, x)).filter(Boolean).join(", "); }
        if (Array.isArray(args.tags) && args.tags.length) extra.add_tags = args.tags;
        if (Object.keys(extra).length) updateCard(t, r.card, extra, scope.from);
        if (Array.isArray(args.subtasks) && args.subtasks.length) editSubtasks(t, r.card, { add: args.subtasks });
        created.push(r.card.id);
        createdInfo.push({ title: r.card.name || args.title, list: r.list, project: tripTitle(t), link: linkTo(t, { card: r.card.id }) });
        return { ok: true, card_id: r.card.id, list: r.list, project: tripTitle(t), link: linkTo(t, { card: r.card.id }) };
      }
      if (name === "search_files") { const t = args.project_id ? pick(args.project_id) : null; return { files: searchFiles(t ? [t] : scope.trips, args.query) }; }
      if (name === "get_card") {
        const t = scope.trips.find(tr => cardOf(tr, String(args.card_id || "")));
        return t ? cardView(t, cardOf(t, String(args.card_id))) : { error: "CARD_NOT_FOUND" };
      }
      if (scope.restricted && RESTRICTED_TOOLS.has(name)) return { error: "NOT_ALLOWED_FOR_EXTERNAL_NUMBER" };
      if (["update_card", "edit_subtasks", "delete_card", "restore_card", "manage_lists"].includes(name) && scope.allowCreate) {
        const t = name === "restore_card" || name === "manage_lists"
          ? pick(args.project_id)
          : scope.trips.find(tr => cardOf(tr, String(args.card_id || "")));
        if (!t) return { error: name === "restore_card" || name === "manage_lists" ? "PROJECT_NOT_FOUND" : "CARD_NOT_FOUND" };
        if (scope.user && !["owner", "editor", "admin"].includes(ctx.getTripAccess(t, scope.user) || "")) return { error: "READ_ONLY_PROJECT" };
        let r;
        if (name === "update_card") r = updateCard(t, cardOf(t, String(args.card_id)), args, scope.from);
        else if (name === "edit_subtasks") r = editSubtasks(t, cardOf(t, String(args.card_id)), args);
        else if (name === "delete_card") {
          const key = `${t.id}:${String(args.card_id)}`;
          if (!confirmedDeletes.has(key)) {
            const card = cardOf(t, String(args.card_id));
            if (!card) return { error: "CARD_NOT_FOUND" };
            newPendingDeletes.push({ tripId: t.id, cardId: String(args.card_id), expiresAt: now() + 10 * 60 * 1000 });
            return { error: "CONFIRMATION_REQUIRED", card: card.name || "", instruction: "Do NOT say it was deleted. Ask the user to confirm deleting this card by replying YES. Only call delete_card again after the user's next message confirms." };
          }
          r = trashCard(t, String(args.card_id), scope.from);
        }
        else if (name === "restore_card") r = restoreCard(t, String(args.query || ""));
        else r = manageList(t, args);
        if (r && r.ok && name !== "manage_lists") changedTrips.add(t.id);
        if (r && r.ok && name === "manage_lists" && args.action !== "show") changedTrips.add(t.id);
        return r;
      }
      if (name === "next_boarding_pass") {
        const r = nextBoarding(scope.trips, args, scope.tz);
        if (!r.found) return r;
        const items = [];
        for (const it of r.items) {
          for (const meta of it.files) {
            if (filesToSend.length >= 5) break;
            if (!filesToSend.some(f => f.meta.id === meta.id)) filesToSend.push({ meta, caption: [it.out.from, it.out.to].filter(Boolean).join(" → ") });
          }
          items.push(it.out);
        }
        return { found: true, departures: items, upcoming_total: r.upcoming_total, note: "Boarding pass files (if any) are delivered right after your text reply." };
      }
      if (name === "send_file") {
        const meta = (db0.attachments || {})[String(args.file_id || "")];
        if (!meta || !tripsById.has(meta.tripId)) return { error: "FILE_NOT_FOUND" };
        if ((Number(meta.size) || 0) > SEND_MAX_BYTES) return { error: "FILE_TOO_LARGE", max_mb: SEND_MAX_BYTES / 1048576 };
        if (filesToSend.length >= 5) return { error: "MAX_5_FILES_PER_MESSAGE" };
        if (!filesToSend.some(f => f.meta.id === meta.id)) filesToSend.push({ meta, caption: String(args.caption || "") });
        return { ok: true, queued: meta.fileName, note: "The file will be delivered right after your text reply." };
      }
      if (name === "export_file") {
        // v139: vários projetos (ou todos) numa única imagem/planilha
        const ids = Array.isArray(args.project_ids) && args.project_ids.length ? args.project_ids
          : (String(args.project_id || "").toLowerCase() === "all" || (!args.project_id && scope.trips.length > 1) ? scope.trips.map(x => x.id) : [args.project_id || (scope.trips[0] && scope.trips[0].id)]);
        const chosen = ids.map(id => pick(id)).filter(Boolean);
        if (!chosen.length) return { error: "PROJECT_NOT_FOUND" };
        const t = chosen.length === 1 ? chosen[0] : mergedTrip(chosen);
        if (filesToSend.length >= 5) return { error: "MAX_5_FILES_PER_MESSAGE" };
        try {
          const file = exportFile(t, args, scope.lang);
          filesToSend.push({ meta: { id: `gen_${filesToSend.length}`, fileName: file.fileName, mimeType: file.mimeType, size: file.buffer.length, buffer: file.buffer }, caption: file.caption || "" });
          return { ok: true, queued: file.fileName, format: file.format || "", events: file.events, period: file.period || "", note: "The file will be delivered right after your text reply. Do not paste file contents." };
        } catch (err) {
          log("export:", err.message);
          return { error: "EXPORT_FAILED" };
        }
      }
      if (name === "notification_settings" && scope.user) return notifySettingsTool(scope.user, args, scope.trips);
      if (name === "google_calendar_sync" && scope.user) {
        const g = ctx.getGcal ? ctx.getGcal() : null;
        const t = pick(args.project_id);
        if (!g || !g.available()) return { error: "GOOGLE_SYNC_NOT_CONFIGURED_ON_SERVER", note: "Tell the user the administrator must add the Google OAuth Client Secret in the Credentials Vault first." };
        const st = g.statusFor(scope.user, t ? t.id : "");
        const action = String(args.action || "status");
        if (action === "status") return { connected: st.connected && !st.revoked, synced_projects: st.projects.map(id => tripTitle(tripsById.get(id) || { name: id })), project: st.project, connect_link: t ? linkTo(t, { gcal: "1" }) : `${cfg().appUrl}/?gcal=1` };
        if (!t) return { error: "PROJECT_NOT_FOUND" };
        if (!st.connected || st.revoked) return { error: "GOOGLE_NOT_CONNECTED", connect_link: linkTo(t, { gcal: "1" }), note: "Send this link: the user authorizes Google once in the app and the project starts syncing automatically." };
        if (action === "sync_now") {
          try { const r = await g.syncProject(scope.user.id, t.id); return { ok: true, ...r }; } catch (err) { return { error: "GOOGLE_SYNC_FAILED", detail: String(err.message).slice(0, 120) }; }
        }
        const r = g.setProject(scope.user, t, action !== "disable");
        if (r.ok && r.enabled) g.syncProject(scope.user.id, t.id).catch(() => {});
        return { ...r, project: tripTitle(t) };
      }
      if (name === "attach_to_card" && scope.allowCreate && scope.media) {
        if (mediaUsed) return { error: "MEDIA_ALREADY_ATTACHED" };
        const t = pick(args.project_id) || scope.trips.find(tr => cardOf(tr, String(args.card_id || "")));
        if (!t) return { error: "PROJECT_NOT_FOUND" };
        if (scope.user && !["owner", "editor", "admin"].includes(ctx.getTripAccess(t, scope.user) || "")) return { error: "READ_ONLY_PROJECT" };
        const r = attachMediaToCard(t, String(args.card_id || ""), scope.media, scope.from);
        if (r.ok) mediaUsed = true;
        return r;
      }
      return { error: "UNKNOWN_TOOL" };
    };

    let reply = "";
    let lastInfo = "";
    let nudged = false;
    const meter = { usd: 0, noThinking: false };
    const NUDGE = "Reply to the user now, briefly and in plain text, based on the information above. Do not call any tool.";
    for (let round = 0; round < 7; round++) {
      // v131/v150: depois de algumas rodadas de ferramentas (ou após um empurrão), força resposta em texto
      const forceText = round >= 5 || nudged;
      const resp = await geminiGenerate(apiKey, {
        systemInstruction: { parts: [{ text: system }] },
        contents,
        tools: [{ functionDeclarations: toolNames.map(n => TOOL_DECLS[n]) }],
        ...(forceText ? { toolConfig: { functionCallingConfig: { mode: "NONE" } } } : {}),
        generationConfig: { temperature: 0.3 }
      }, meter);
      const cand = resp?.candidates?.[0];
      const content = cand?.content;
      const parts = Array.isArray(content?.parts) ? content.parts : [];
      lastInfo = `finish=${cand?.finishReason || "none"}${resp?.promptFeedback?.blockReason ? ` block=${resp.promptFeedback.blockReason}` : ""} parts=${parts.length}`;
      const calls = forceText ? [] : parts.filter(p => p.functionCall);
      if (!calls.length) {
        reply = parts.filter(p => p.text && !p.thought).map(p => p.text).join("\n").trim();
        if (reply || nudged) break;
        // Resposta vazia (só "pensamento", chamada malformada ou STOP sem texto): pede o texto final uma vez
        nudged = true;
        if (parts.length && !parts.some(p => p.functionCall)) contents.push(content);
        contents.push({ role: "user", parts: [{ text: NUDGE }] });
        continue;
      }
      contents.push(content); // devolvido intacto (preserva thoughtSignature)
      const responses = [];
      for (const p of calls) responses.push({ functionResponse: { name: p.functionCall.name, response: { result: await exec(p.functionCall.name, p.functionCall.args || {}) } } });
      contents.push({ role: "user", parts: responses });
    }
    if (!reply && createdInfo.length) {
      reply = createdInfo.map(c => `${msg(scope.lang, "cardCreated", c)}\n${c.link}`).join("\n");
    }
    if (!reply) throw new Error(`EMPTY_AI_REPLY (${lastInfo})`);
    const userNote = scope.text || `[${scope.media?.kind || "message"}]`;
    w.sessions[scope.sessionKey] = {
      updatedAt: now(),
      history: [...history, { role: "user", text: userNote }, { role: "model", text: reply }].slice(-HISTORY_MAX),
      ...(newPendingDeletes.length ? { pendingDeletes: newPendingDeletes.slice(0, 20) } : {})
    };
    return { reply: reply.slice(0, 3800), created, changed: [...changedTrips], files: filesToSend, costUsd: meter.usd };
  }

  /* ---------- v136: exportações (calendário anual PNG, relatório, planilha, .ics) ---------- */
  /** v139: projeto virtual que junta os cartões de vários projetos (nome do projeto vira prefixo). */
  function mergedTrip(trips) {
    const pro = trips.every(t => tripMode(t) === "professional");
    const activities = [];
    for (const t of trips) {
      for (const a of liveActs(t)) {
        const cols = (pro ? t.data?.columns : (tripMode(t) === "professional" ? t.data?.columns : t.data?.personalColumns)) || [];
        const col = cols.find(c => c.id === (tripMode(t) === "professional" ? a.columnId : (a.personalColId || a.columnId)));
        activities.push({ ...a, _project: tripTitle(t), _list: col ? col.title : "" });
      }
    }
    return { id: "all", mode: pro ? "professional" : "personal", name: "Ziza", data: { title: "Ziza", mode: pro ? "professional" : "personal", activities, params: {} } };
  }
  function exportFile(trip, args, lang) {
    const X = require("./wa-exports");
    const kind = String(args.kind || "").toLowerCase();
    const filter = {
      types: args.types, lists: args.lists, tags: args.tags, assignee: args.assignee, priority: args.priority,
      status: args.status, query: args.query, from: args.filter_from, to: args.filter_to
    };
    const hasFilter = Object.values(filter).some(v => (Array.isArray(v) ? v.length : v != null && String(v).trim() !== "" && String(v).toLowerCase() !== "all"));
    const opts = {
      lang, nowMs: now(), year: args.year, month: args.month, from: args.from_date, to: args.to_date, fit: Boolean(args.fit_events),
      showDays: args.show_days === true, filter: hasFilter ? filter : null, filterLabel: hasFilter ? X.filterLabel(filter) : ""
    };
    if (/gantt/.test(kind)) {
      const f = X.ganttFile(trip, opts);
      return { ...f, caption: `${tripTitle(trip)} - Gantt - ${f.period}` };
    }
    if (/month|mensal|mes\b|mês/.test(kind)) {
      const f = X.monthFile(trip, opts);
      return { ...f, caption: `${tripTitle(trip)} - ${f.period}` };
    }
    if (/annual|calend.*anual|png|image|timeline|calend/.test(kind)) {
      const f = X.annualFile(trip, opts);
      return { ...f, caption: `${tripTitle(trip)} - ${f.period}` };
    }
    if (/report|docx|word|relat/.test(kind)) {
      const a = X.annualFile(trip, opts);
      return { ...X.reportDocx(trip, { ...opts, filter: null, annualPng: a.format === "png" ? a.buffer : null }), format: "docx" };
    }
    if (/sheet|csv|excel|planilha|spread/.test(kind)) return { ...X.cardsCsv(trip, { lang, nowMs: now(), filter: opts.filter, linkOf: c => (trip.id === "all" ? "" : linkTo(trip, { card: c.id })) }), format: "csv" };
    if (/ics|ical/.test(kind) && ctx.buildTripIcs) {
      return { buffer: Buffer.from(ctx.buildTripIcs(trip), "utf8"), mimeType: "text/calendar", fileName: `${tripTitle(trip).replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 50) || "MyPlan"}.ics`, format: "ics" };
    }
    throw new Error(`UNKNOWN_EXPORT_KIND ${kind}`);
  }

  /* ---------- v136: notificações proativas pelo WhatsApp ---------- */
  const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
  function validTz(tz) {
    try { new Intl.DateTimeFormat("en-US", { timeZone: String(tz) }); return true; } catch { return false; }
  }
  function notifyOf(link) {
    return { ...NOTIFY_DEFAULTS, ...(link && link.notify && typeof link.notify === "object" ? link.notify : {}) };
  }
  function applyNotify(link, input) {
    const cur = notifyOf(link);
    const n = { ...cur };
    const b = (k, v) => { if (typeof v === "boolean") n[k] = v; };
    b("enabled", input.enabled); b("dailyOn", input.dailyOn ?? input.daily); b("overdueOn", input.overdueOn ?? input.overdue);
    b("eventsOn", input.eventsOn ?? input.events); b("eventFiles", input.eventFiles ?? input.event_files);
    const time = String(input.dailyTime ?? input.daily_time ?? "").trim();
    if (HHMM.test(time)) n.dailyTime = time;
    const dd = input.dueDays ?? input.due_days;
    if (dd != null && dd !== "" && Number.isFinite(Number(dd))) n.dueDays = Math.max(0, Math.min(30, Math.round(Number(dd))));
    const em = input.eventMinutes ?? input.event_minutes;
    if (em != null && em !== "" && Number.isFinite(Number(em))) n.eventMinutes = Math.max(5, Math.min(1440, Math.round(Number(em))));
    const tz = String(input.tz ?? input.timezone ?? "").trim();
    if (tz && validTz(tz)) n.tz = tz;
    if (Array.isArray(input.projects)) n.projects = input.projects.map(String).filter(Boolean).slice(0, 100);
    // v199: filtro de responsáveis (todos / só eu / escolher)
    const pm = String(input.people ?? "").trim();
    if (["all", "me", "custom"].includes(pm)) n.people = pm;
    const nameList = v => (Array.isArray(v) ? v : []).map(x => String(x || "").trim().slice(0, 120)).filter(Boolean).slice(0, 200);
    if (Array.isArray(input.peopleNames ?? input.people_names)) n.peopleNames = nameList(input.peopleNames ?? input.people_names);
    if (Array.isArray(input.meNames ?? input.me_names)) n.meNames = nameList(input.meNames ?? input.me_names);
    b("unassigned", input.unassigned ?? input.include_unassigned);
    b("peopleReminders", input.peopleReminders ?? input.people_reminders);
    link.notify = n;
    return n;
  }
  /** v139: Super Admin lê/altera as notificações de qualquer usuário vinculado. */
  function adminNotify(userId, input) {
    const link = linkOf(userId);
    if (!link) return { linked: false };
    if (input && typeof input === "object") { applyNotify(link, input); save(); }
    return { linked: true, verified: Boolean(link.verified), phone: link.digits || "", notify: notifyOf(link) };
  }
  function notifyView(n, trips) {
    const titles = new Map((trips || []).map(t => [t.id, tripTitle(t)]));
    return {
      enabled: n.enabled, daily: n.dailyOn, daily_time: n.dailyTime, due_days: n.dueDays, overdue: n.overdueOn,
      events: n.eventsOn, event_minutes: n.eventMinutes, event_files: n.eventFiles, timezone: n.tz,
      projects: n.projects.length ? n.projects.map(id => titles.get(id) || id) : "all",
      people: n.people || "all", people_names: n.peopleNames || [], me_names: n.meNames || [],
      include_unassigned: n.unassigned !== false, people_reminders: n.peopleReminders !== false
    };
  }
  /* v199: filtro de responsáveis do resumo diário e dos lembretes */
  const splitNames = v => String(v || "").split(/[,;]/).map(x => x.trim()).filter(Boolean);
  function meTokens(user, n) {
    const set = new Set();
    const add = v => { const t = normTxt(String(v || "").trim()); if (t) set.add(t); };
    add(user?.name); add(user?.nickname);
    const em = String(user?.email || "");
    if (em) { add(em); add(em.split("@")[0]); }
    (n.meNames || []).forEach(add);
    return set;
  }
  /** Retorna null (sem filtro) ou uma função (responsável em texto) → incluir? */
  function peopleFilter(user, n) {
    if (n.people !== "me" && n.people !== "custom") return null;
    const want = n.people === "me" ? meTokens(user, n) : new Set((n.peopleNames || []).map(x => normTxt(x)).filter(Boolean));
    return assignee => {
      const names = splitNames(assignee);
      if (!names.length) return n.unassigned !== false;
      return names.some(x => want.has(normTxt(x)));
    };
  }
  function peopleFilterLabel(n, lang) {
    const k = normLang(lang) || "en-US";
    if (n.people === "me") return `${NOTIFY_FILTER[k] || NOTIFY_FILTER["en-US"]}: ${NOTIFY_ME[k] || NOTIFY_ME["en-US"]}`;
    if (n.people === "custom") return `${NOTIFY_FILTER[k] || NOTIFY_FILTER["en-US"]}: ${(n.peopleNames || []).slice(0, 6).join(", ")}${(n.peopleNames || []).length > 6 ? "..." : ""}`;
    return "";
  }
  function notifySettingsTool(user, args, trips) {
    const link = linkOf(user.id);
    if (!link || !link.verified) return { error: "WHATSAPP_NOT_LINKED" };
    if (String(args.action || "show") !== "update") return { settings: notifyView(notifyOf(link), trips), app_path: "My Profile > WhatsApp Copilot > Notifications" };
    const input = { ...args };
    if (input.enabled === undefined && Object.keys(args).some(k => k !== "action")) input.enabled = true;
    if (Array.isArray(args.projects)) input.projects = args.projects.filter(id => trips.some(t => t.id === id));
    const n = applyNotify(link, input);
    save();
    return { ok: true, settings: notifyView(n, trips) };
  }
  function localParts(ms, tz) {
    const parts = {};
    for (const p of new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms))) parts[p.type] = p.value;
    const hh = parts.hour === "24" ? "00" : parts.hour;
    return { date: `${parts.year}-${parts.month}-${parts.day}`, hm: `${hh}:${parts.minute}`, mins: Number(hh) * 60 + Number(parts.minute) };
  }
  /** "YYYY-MM-DD" + "HH:MM" no fuso tz → epoch ms. */
  function zonedEpoch(date, time, tz) {
    const [y, m, d] = date.split("-").map(Number);
    const [h, mi] = time.split(":").map(Number);
    const guess = Date.UTC(y, m - 1, d, h, mi);
    const lp = localParts(guess, tz);
    const [ly, lm, ld] = lp.date.split("-").map(Number);
    const asUtc = Date.UTC(ly, lm - 1, ld, Math.floor(lp.mins / 60), lp.mins % 60);
    return guess - (asUtc - guess);
  }
  const addDaysIso = (iso, n) => { const dt = new Date(`${iso}T00:00:00Z`); dt.setUTCDate(dt.getUTCDate() + n); return dt.toISOString().slice(0, 10); };
  function pruneSent() {
    const s = store().sent;
    const lim = now() - 4 * 86400000;
    for (const k of Object.keys(s)) if (s[k] < lim) delete s[k];
  }
  function instanceForTrip(trip) {
    const inst = store().instances[projectInstanceName(trip.id)];
    return inst && inst.status === "open" ? inst.name : cfg().master;
  }
  function cardLine(trip, a, withTime = true) {
    const t = withTime && /^\d{2}:\d{2}/.test(String(a.startTime || "")) ? `${String(a.startTime).slice(0, 5)} ` : "";
    return `- ${t}${a.name || "-"} (${tripTitle(trip)})\n  ${linkTo(trip, { card: a.id })}`;
  }
  function buildDigest(trips, n, today, lang, who) {
    const L = NOTIFY[normLang(lang) || "en-US"] || NOTIFY["en-US"];
    const tomorrow = addDaysIso(today, 1);
    const dueDay = n.dueDays > 0 ? addDaysIso(today, n.dueDays) : "";
    const sec = { today: [], due: [], overdue: [], tomorrow: [] };
    const place = (trip, a) => {
      const end = a.end || a.start || "";
      if (a.start && a.start <= today && end >= today) sec.today.push([trip, a]);
      else if (a.start === tomorrow) sec.tomorrow.push([trip, a]);
      // itens com só o prazo também avisam com antecedência (exceto quando o prazo é amanhã: já estão em "Amanhã")
      if (dueDay && a.end && a.end === dueDay && (a.end !== a.start || (a.isItem && dueDay !== tomorrow))) sec.due.push([trip, a]);
      if (n.overdueOn && a.end && a.end < today) sec.overdue.push([trip, a]);
    };
    const isoOk = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ""));
    for (const trip of trips) {
      for (const a of liveActs(trip)) {
        if (isDone(a)) continue;
        if (!who || who(a.assignee)) place(trip, a);
        // v199: itens de checklist com data (inclui cartões unidos em checklist) entram no resumo
        for (const st of (Array.isArray(a.subtasks) ? a.subtasks : [])) {
          const due = String(st?.dueDate || "").slice(0, 10);
          if (!st || st.done || !isoOk(due) || !String(st.text || "").trim()) continue;
          if (who && !who(st.assignee || a.assignee)) continue;
          const s0 = String(st.startDate || "").slice(0, 10);
          place(trip, { id: a.id, name: `${String(st.text).trim()} › ${a.name || "-"}`, start: isoOk(s0) && s0 < due ? s0 : due, end: due, startTime: "", isItem: true });
        }
      }
    }
    const byTime = (x, y) => String(x[1].startTime || "99").localeCompare(String(y[1].startTime || "99"));
    const block = (label, list, max, links = true) => {
      if (!list.length) return "";
      const lines = list.slice(0, max).map(([t, a]) => (links ? cardLine(t, a) : `- ${a.name || "-"} (${tripTitle(t)}, ${a.end})`));
      if (list.length > max) lines.push(L.more.replace("{n}", list.length - max));
      return `*${label}* (${list.length})\n${lines.join("\n")}`;
    };
    const parts = [
      block(L.today, sec.today.sort(byTime), 8),
      block(L.due.replace("{n}", n.dueDays), sec.due, 6),
      block(L.overdue, sec.overdue.sort((x, y) => String(x[1].end).localeCompare(String(y[1].end))), 5, false),
      block(L.tomorrow, sec.tomorrow.sort(byTime), 6)
    ].filter(Boolean);
    const fl = who ? peopleFilterLabel(n, lang) : "";
    const head = `${L.title.replace("{date}", today.split("-").reverse().join("/"))}${fl ? `\n_${fl}_` : ""}`;
    if (!parts.length) return `${head}\n\n${L.empty}`;
    return `${head}\n\n${parts.join("\n\n")}`.slice(0, 3900);
  }
  function cardFiles(trip, a) {
    const metas = Object.values(ctx.getDb().attachments || {}).filter(m => m && m.tripId === trip.id && m.activityId === a.id && (Number(m.size) || 0) <= SEND_MAX_BYTES);
    return metas.sort((x, y) => (y.uploadedAt || 0) - (x.uploadedAt || 0)).slice(0, 3);
  }
  /* v139: reenvio com espera (2, 4, 8... min, máx. 6 tentativas) quando a Evolution recusa/oscila. */
  const notifyFails = new Map();
  function retryOk(key) {
    const f = notifyFails.get(key);
    return !f || (f.n < 6 && now() >= f.next);
  }
  function markFail(key) {
    const f = notifyFails.get(key) || { n: 0, next: 0 };
    f.n += 1; f.next = now() + Math.min(60, 2 ** f.n) * 60000;
    notifyFails.set(key, f);
  }
  async function trySend(instance, digits, text) {
    try { await sendText(instance, digits, text); return true; } catch (err) { log("notificação falhou:", err.message); return false; }
  }
  let notifyRunning = false;
  /** Chamado pelo agendador do servidor (a cada minuto). */
  async function notifyTick() {
    if (notifyRunning || !configured()) return { skipped: true };
    const master = store().instances[cfg().master];
    if (!master) return { skipped: "master_missing" };
    if (master.status !== "open") {
      // v139: o status em cache pode ficar preso em "connecting"/"close" após uma reconexão sem webhook;
      // confere o estado real na Evolution (no máximo a cada 5 min) antes de desistir.
      if (now() - (master.checkedAt || 0) < 300000) return { skipped: "master_offline" };
      master.checkedAt = now();
      try { await refreshInstance(master); } catch {}
      if (master.status !== "open") { save(); return { skipped: "master_offline" }; }
    }
    notifyRunning = true;
    const sent = [];
    // v153: fila com intervalo aleatório entre envios proativos (evita rajadas no mesmo segundo).
    let paced = false;
    const pace = async () => {
      if (paced) { const ms = randIn(cfg().sendGap); if (ms > 0) await sleep(ms); }
      paced = true;
    };
    try {
      pruneSent();
      const db = ctx.getDb();
      for (const link of Object.values(store().links)) {
        const n = notifyOf(link);
        if (!link || !link.verified || !n.enabled) continue;
        const user = db.users?.[link.userId];
        if (!user) continue;
        const lang = link.lang || Phone.langForPhone(link.digits);
        let trips = userTrips(user);
        if (n.projects.length) trips = trips.filter(t => n.projects.includes(t.id));
        const who = peopleFilter(user, n);
        const tz = validTz(n.tz) ? n.tz : "America/Sao_Paulo";
        const lp = localParts(now(), tz);
        const target = Number(n.dailyTime.slice(0, 2)) * 60 + Number(n.dailyTime.slice(3));
        // v139: a chave inclui o horário (mudar o horário rearma o envio do dia), a janela é de 3 h
        // (sem disparo "atrasado" ao ligar tarde) e só marca como enviado se a Evolution aceitar.
        const dKey = `d:${link.userId}:${lp.date}:${n.dailyTime}`;
        if (n.dailyOn && lp.mins >= target && lp.mins < target + 180 && !store().sent[dKey] && retryOk(dKey)) {
          const text = buildDigest(trips, n, lp.date, lang, who);
          await pace();
          if (await trySend(cfg().master, link.digits, text)) { store().sent[dKey] = now(); sent.push(`daily:${link.userId}`); }
          else markFail(dKey);
        }
        if (n.eventsOn) {
          const L = NOTIFY[normLang(lang) || "en-US"] || NOTIFY["en-US"];
          for (const trip of trips) {
            for (const a of liveActs(trip)) {
              const st = String(a.startTime || "").slice(0, 5);
              if (!a.start || !/^\d{2}:\d{2}$/.test(st) || isDone(a)) continue;
              if (who && n.peopleReminders !== false && !who(a.assignee)) continue;
              if (a.start < addDaysIso(lp.date, -1) || a.start > addDaysIso(lp.date, 2)) continue;
              const at = zonedEpoch(a.start, st, tz);
              const lead = n.eventMinutes * 60000;
              if (now() < at - lead || now() >= at) continue;
              const eKey = `e:${link.userId}:${trip.id}:${a.id}:${a.start}T${st}`;
              if (store().sent[eKey] || !retryOk(eKey)) continue;
              const files = n.eventFiles ? cardFiles(trip, a) : [];
              const lines = [L.soon.replace("{title}", a.name || "-").replace("{time}", st), `${L.project}: ${tripTitle(trip)}`];
              if (a.location) lines.push(`${L.place}: ${a.location}`);
              lines.push(linkTo(trip, { card: a.id }));
              if (files.length) lines.push(L.files);
              const inst = instanceForTrip(trip);
              await pace();
              if (!(await trySend(inst, link.digits, lines.join("\n")))) { markFail(eKey); continue; }
              store().sent[eKey] = now();
              for (const meta of files) { try { await sendFile(inst, link.digits, meta); } catch (err) { log("lembrete anexo:", err.message); } }
              sent.push(`event:${a.id}`);
            }
          }
        }
      }
      save();
    } catch (err) {
      log("notificações:", err.message);
    } finally {
      notifyRunning = false;
    }
    return { sent };
  }

  /** Gate de cobrança + execução. payer = quem paga (dono do vínculo ou do projeto). */
  async function chargedAgent(payer, media, scope) {
    const lang = scope.lang;
    const creds = ctx.getEffectiveCredentials(payer);
    const apiKey = String(creds.geminiKey || "").trim();
    if (!apiKey) return { reply: msg(lang, "noAi"), status: "no_ai" };
    const bal = billing().balanceFor(payer) || { exempt: false, balance: 0, byok: false };
    const ownKey = String(ctx.getUserOwnGeminiKey ? ctx.getUserOwnGeminiKey(payer) : "").trim();
    const byok = Boolean(ownKey) && ownKey === apiKey && bal.byok;
    const usage = usageOf(payer.id);
    const c = cfg();
    const action = media ? "whatsapp-media" : "whatsapp-text";
    const cost = billing().costOf(action);
    const free = !bal.exempt && !byok && usage.freeUsed < c.freeInteractions;
    // v188: prepaid = a transcrição deste pedido já foi cobrada; a resposta não cobra de novo
    if (!scope.prepaid && !bal.exempt && !byok && !free && bal.balance < cost) {
      return { reply: msg(lang, "paywall", { free: c.freeInteractions, cost, balance: bal.balance, url: `${c.appUrl}/?billing=1` }), status: "paywall" };
    }
    let out;
    try {
      out = await runAgent(apiKey, scope);
    } catch (err) {
      if (err && err.code === "AI_GLOBAL_LIMIT") return { reply: msg(lang, "aiLimit"), status: "ai_limit" };
      throw err;
    }
    usage.interactions = (usage.interactions || 0) + 1;
    let charged = 0;
    if (scope.prepaid) { /* já cobrado */ }
    else if (free) usage.freeUsed += 1;
    else if (!bal.exempt && !byok) {
      const r = billing().chargeCredits(payer, action, cost, out.costUsd || 0);
      if (r.ok) { charged = r.charged || 0; usage.charged = (usage.charged || 0) + charged; }
    }
    if (scope.chipTripId && charged) addChipDailyCredits(scope.chipTripId, charged);
    return { reply: out.reply, status: "replied", charged, free, created: out.created, changed: out.changed || [], files: out.files || [] };
  }

  async function reply(instance, digits, text) {
    try { await sendText(instance, digits, text); } catch (err) { log("envio falhou:", err.message); }
  }
  async function deliverFiles(instance, digits, files, lang) {
    for (const f of files || []) {
      try { await sendFile(instance, digits, f.meta, f.caption); } catch (err) {
        log("arquivo falhou:", err.message);
        await reply(instance, digits, msg(lang, "fileFailed", { name: f.meta.fileName || "" }));
      }
    }
  }

  /* ---------- v188: triagem profissional ----------
     Toda rajada de mensagens recebe UMA resposta (o que chegou + opções numeradas).
     O pacote fica no banco (sobrevive a reinícios) e os arquivos no disco até a ação
     terminar. Quem monta cartão, ata e resumo é o servidor: a IA só transcreve cada
     arquivo (sem resumir) e organiza o conteúdo em JSON. As transcrições completas
     sempre vão para o cartão, junto com todos os arquivos originais. */
  const SPOOL_DIR = path.join(ctx.dataDir || path.join(os.tmpdir(), `ziza-wa-${process.pid}`), "wa-triage");
  const spoolPath = id => path.join(SPOOL_DIR, String(id || "").replace(/[^\w.-]/g, ""));
  function spoolWrite(id, b64) {
    fs.mkdirSync(SPOOL_DIR, { recursive: true });
    fs.writeFileSync(spoolPath(id), Buffer.from(b64, "base64"));
  }
  function spoolRead(id) {
    try { return fs.readFileSync(spoolPath(id)).toString("base64"); } catch { return ""; }
  }
  function spoolDrop(id) {
    if (!id) return;
    try { fs.unlinkSync(spoolPath(id)); } catch {}
  }
  const triage = Triage.createTriageStore(() => store().triage, now, p => (p.items || []).forEach(i => spoolDrop(i && i.file)));
  const TRIAGE_AUDIO_MAX_SEC = () => Math.max(cfg().audioMaxSec, 1800);

  async function triageIntake(instanceName, parsed, data) {
    const it = {
      id: ctx.uid("wi_"), kind: parsed.kind, text: parsed.text || "", quoted: parsed.quoted || "", fileName: parsed.fileName || "",
      seconds: parsed.seconds || 0, mime: parsed.mimeType || "", readable: parsed.readable !== false, file: "", size: 0,
      transcript: "", read: "", at: now()
    };
    if (it.kind !== "text") {
      try {
        const media = await loadMedia(instanceName, data, parsed);
        if (media) {
          spoolWrite(it.id, media.base64);
          it.file = it.id;
          it.mime = media.mimeType;
          it.size = Math.round(media.base64.length * 0.75);
        } else it.read = "download_failed";
      } catch (err) {
        log("triagem download:", err.message);
        it.read = "download_failed";
      }
    }
    return it;
  }
  function itemMedia(it, lang, n) {
    const b64 = it && it.file ? spoolRead(it.file) : "";
    if (!b64) return null;
    let fileName = it.fileName;
    if (!fileName) {
      const ext = (String(it.mime).split("/")[1] || "bin").split(";")[0].replace("jpeg", "jpg").replace("mpeg", "mp3");
      const d = new Date(it.at || now());
      const p2 = x => String(x).padStart(2, "0");
      const label = Triage.tr(lang).blockLabels[it.kind] || "WhatsApp";
      fileName = `${label} ${n || 1} - WhatsApp ${p2(d.getDate())}-${p2(d.getMonth() + 1)} ${p2(d.getHours())}h${p2(d.getMinutes())}.${ext}`;
    }
    return { base64: b64, mimeType: it.mime || "application/octet-stream", kind: it.kind, fileName, readable: it.readable };
  }
  /** Anexa todos os arquivos do pacote (ou só os de `only`) ao cartão. Retorna quantos entraram. */
  function attachPackFiles(trip, cardId, items, lang, from, only = null) {
    let n = 0;
    const count = {};
    for (const it of items) {
      if (it.kind === "text") continue;
      count[it.kind] = (count[it.kind] || 0) + 1;
      if (only && !only.has(it.id)) continue;
      const media = itemMedia(it, lang, count[it.kind]);
      if (media && attachMediaToCard(trip, cardId, media, from).ok) n++;
    }
    return n;
  }

  /* --- IA com a mesma cobrança de créditos do Copiloto --- */
  /* v218 (A-14): créditos gastos hoje por chip de projeto */
  function chipDailyCreditsUsed(tripId) {
    const w = store();
    const day = new Date(now()).toISOString().slice(0, 10);
    const u = w.chipDaily && w.chipDaily[tripId];
    return u && u.day === day ? Number(u.credits) || 0 : 0;
  }
  function addChipDailyCredits(tripId, credits) {
    const w = store();
    if (!w.chipDaily || typeof w.chipDaily !== "object") w.chipDaily = {};
    const day = new Date(now()).toISOString().slice(0, 10);
    const u = w.chipDaily[tripId];
    w.chipDaily[tripId] = { day, credits: (u && u.day === day ? Number(u.credits) || 0 : 0) + (Number(credits) || 0) };
  }
  function aiGate(payer, lang, action) {
    const creds = ctx.getEffectiveCredentials(payer);
    const apiKey = String(creds.geminiKey || "").trim();
    if (!apiKey) return { error: msg(lang, "noAi"), status: "no_ai" };
    const bal = billing().balanceFor(payer) || { exempt: false, balance: 0, byok: false };
    const ownKey = String(ctx.getUserOwnGeminiKey ? ctx.getUserOwnGeminiKey(payer) : "").trim();
    const byok = Boolean(ownKey) && ownKey === apiKey && bal.byok;
    const usage = usageOf(payer.id);
    const c = cfg();
    const cost = billing().costOf(action);
    const free = !bal.exempt && !byok && usage.freeUsed < c.freeInteractions;
    if (!bal.exempt && !byok && !free && bal.balance < cost) {
      return { error: msg(lang, "paywall", { free: c.freeInteractions, cost, balance: bal.balance, url: `${c.appUrl}/?billing=1` }), status: "paywall" };
    }
    return { apiKey, bal, byok, usage, cost, free, action };
  }
  function aiSettle(payer, g, costUsd) {
    g.usage.interactions = (g.usage.interactions || 0) + 1;
    let charged = 0;
    if (g.free) g.usage.freeUsed += 1;
    else if (!g.bal.exempt && !g.byok) {
      const r = billing().chargeCredits(payer, g.action, g.cost, costUsd || 0);
      if (r.ok) { charged = r.charged || 0; g.usage.charged = (g.usage.charged || 0) + charged; }
    }
    return charged;
  }
  async function aiCall(payer, lang, action, payload) {
    const g = aiGate(payer, lang, action);
    if (g.error) throw Object.assign(new Error(g.status), { userMsg: g.error });
    const meter = { usd: 0 };
    let json;
    try {
      json = await geminiGenerate(g.apiKey, payload, meter);
    } catch (err) {
      if (err && err.code === "AI_GLOBAL_LIMIT") throw Object.assign(new Error("ai_limit"), { userMsg: msg(lang, "aiLimit") });
      throw err;
    }
    aiSettle(payer, g, meter.usd);
    const parts = json?.candidates?.[0]?.content?.parts || [];
    return parts.filter(p => typeof p.text === "string" && !p.thought).map(p => p.text).join("").trim();
  }
  function parseJsonLoose(s) {
    const t = String(s || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    try { return JSON.parse(t); } catch {}
    const a = t.indexOf("{");
    const b = t.lastIndexOf("}");
    if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch {} }
    return null;
  }
  async function aiJson(payer, lang, prompt, schema) {
    const text = await aiCall(payer, lang, "whatsapp-text", {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 8192, temperature: 0.2, responseMimeType: "application/json", responseSchema: schema }
    });
    const obj = parseJsonLoose(text);
    if (!obj || typeof obj !== "object") throw new Error("AI_JSON_INVALID");
    return obj;
  }

  const EXTRACT_PROMPT = {
    audio: "Transcribe this audio word for word, in the language spoken. Keep every detail: names, numbers, dates, acronyms, places. Do not summarize, translate, comment or add anything. Start a new paragraph when the subject or the speaker changes. Output only the transcription.",
    image: "First transcribe ALL visible text exactly (documents, tickets, screenshots, whiteboards, tables as lines). Then, in one short paragraph, describe what the image shows. Keep names, numbers and dates exactly. Output only that, no comments.",
    document: "Extract the complete text of this document faithfully, keeping its structure (headings, lists, tables as lines). Keep names, numbers and dates exactly. Do not summarize. Output only the content."
  };
  /** Lê cada arquivo do pacote uma única vez (até 3 ao mesmo tempo). A transcrição fica guardada no item. */
  async function triageExtract(payer, lang, pack) {
    const todo = pack.items.filter(i => i.kind !== "text" && i.file && i.readable !== false && i.read !== "ok");
    let idx = 0;
    let stop = null;
    const worker = async () => {
      while (idx < todo.length && !stop) {
        const it = todo[idx++];
        const media = itemMedia(it, lang, 1);
        if (!media) { it.read = "failed"; continue; }
        try {
          const text = await aiCall(payer, lang, "whatsapp-media", {
            contents: [{ role: "user", parts: [{ text: EXTRACT_PROMPT[it.kind] || EXTRACT_PROMPT.document }, { inlineData: { mimeType: media.mimeType, data: media.base64 } }] }],
            generationConfig: { maxOutputTokens: 8192, temperature: 0 }
          });
          it.transcript = text.slice(0, 60000);
          it.read = text ? "ok" : "failed";
        } catch (err) {
          if (err.userMsg) { stop = err; return; }
          log("triagem leitura:", err.message);
          it.read = "failed";
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    save();
    if (stop) throw stop;
  }

  const STR = { type: "string" };
  const STR_LIST = { type: "array", items: { type: "string" } };
  const CARD_SCHEMA = { type: "object", properties: { title: STR, summary: STR, checklist: STR_LIST, due_date: STR }, required: ["title", "summary", "checklist"] };
  const SPLIT_SCHEMA = {
    type: "object", required: ["cards"],
    properties: { cards: { type: "array", items: { type: "object", required: ["title", "summary", "blocks"], properties: { title: STR, summary: STR, checklist: STR_LIST, due_date: STR, blocks: { type: "array", items: { type: "integer" } } } } } }
  };
  const ATA_SCHEMA = {
    type: "object", required: ["title", "summary"],
    properties: {
      title: STR, summary: STR, participants: STR_LIST, decisions: STR_LIST, open_questions: STR_LIST,
      topics: { type: "array", items: { type: "object", properties: { title: STR, points: STR_LIST } } },
      actions: { type: "array", items: { type: "object", properties: { task: STR, owner: STR, due: STR } } }
    }
  };
  function aiIntro(lang) {
    const label = LANG_LABEL[normLang(lang) || "en-US"];
    return [
      `Write everything in ${label}. Today is ${todayIso()}.`,
      "Use ALL the information below. Never drop a fact, name, number, date, place, decision, question or request, and never invent anything."
    ].join("\n");
  }
  const SUMMARY_RULE = "summary: a well organized plain-text description. Put short section headings on their own line ending with a colon (for example Context:, Key points:, Decisions:, Next steps:, Open questions:, translated), with '- ' bullets under them. Skip empty sections. Be complete and concrete; this is the card description, not a teaser.";
  function cardPrompt(lang, blocks, extra = "") {
    return [
      "You turn what a user sent on WhatsApp into ONE complete, professional card of a planner (Kanban board).",
      aiIntro(lang),
      "Return JSON with:",
      "- title: specific and informative, at most 90 characters (the subject and what needs to happen).",
      `- ${SUMMARY_RULE}`,
      "- checklist: the concrete action items found in the content, imperative, at most 15 (empty list if none).",
      "- due_date: YYYY-MM-DD only when a deadline is clearly stated, otherwise empty.",
      extra,
      "",
      "CONTENT (numbered blocks, in the order received):",
      Triage.blocksForAi(blocks)
    ].filter(Boolean).join("\n").slice(0, 150000);
  }
  const cleanList = (v, max) => (Array.isArray(v) ? v : []).map(x => String(x || "").replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, max);
  const isoDay = v => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : "");
  const stampOf = t => new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const fallbackTitle = blocks => (blocks.map(b => b.body).join(" ").replace(/\s+/g, " ").trim().slice(0, 80) || "WhatsApp");

  /** Cria um cartão completo: resumo organizado + checklist + conteúdo integral + arquivos. */
  function buildCard(trip, lang, { title, summary, checklist, due }, blocks, items, from) {
    const r = createCard(trip, { title: String(title || "").trim() || fallbackTitle(blocks), notes: "", from });
    const card = r.card;
    const stamp = stampOf(now());
    card.notes = [String(summary || "").trim(), Triage.contentSection(lang, blocks, stamp)].filter(Boolean).join("\n\n").slice(0, 120000);
    card.subtasks = cleanList(checklist, 15).map(text => ({ id: ctx.uid("st_"), text: text.slice(0, 200), done: false }));
    const d = isoDay(due);
    if (d && d >= card.start) card.end = d;
    attachPackFiles(trip, card.id, items, lang, from);
    card.updatedAt = now();
    return card;
  }
  function cardLines(L, trip, card) {
    const lines = [`*${L.cardCreated}* ${card.name}`, `${L.project}: *${tripTitle(trip)}*`];
    const meta = [];
    if ((card.attachments || []).length) meta.push(`${L.files}: *${card.attachments.length}*`);
    if ((card.subtasks || []).length) meta.push(`${L.checklist}: *${card.subtasks.length}*`);
    if (meta.length) lines.push(meta.join(" · "));
    lines.push(linkTo(trip, { card: card.id }));
    return lines;
  }
  const escHtml = s => String(s || "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const paraHtml = s => String(s || "").trim().split(/\n{2,}/).map(p => `<p>${escHtml(p).replace(/\n/g, "<br>")}</p>`).join("");
  function ataHtml(lang, ata, blocks) {
    const H = Triage.tr(lang).ataHeads;
    const out = [];
    const list = arr => `<ul>${arr.map(x => `<li>${escHtml(x)}</li>`).join("")}</ul>`;
    const participants = cleanList(ata.participants, 40);
    if (participants.length) out.push(`<h2>${escHtml(H.participants)}</h2>${list(participants)}`);
    if (ata.summary) out.push(`<h2>${escHtml(H.summary)}</h2>${paraHtml(ata.summary)}`);
    const topics = (Array.isArray(ata.topics) ? ata.topics : []).filter(t => t && (t.title || (t.points || []).length)).slice(0, 30);
    if (topics.length) out.push(`<h2>${escHtml(H.topics)}</h2>${topics.map(t => `<h3>${escHtml(t.title || "")}</h3>${list(cleanList(t.points, 30))}`).join("")}`);
    const decisions = cleanList(ata.decisions, 40);
    if (decisions.length) out.push(`<h2>${escHtml(H.decisions)}</h2>${list(decisions)}`);
    const actions = (Array.isArray(ata.actions) ? ata.actions : []).filter(a => a && a.task).slice(0, 40);
    if (actions.length) {
      out.push(`<h2>${escHtml(H.actions)}</h2><ul>${actions.map(a => {
        const extra = [a.owner ? `${H.owner}: ${a.owner}` : "", a.due ? `${H.due}: ${a.due}` : ""].filter(Boolean).join(" · ");
        return `<li>${escHtml(a.task)}${extra ? ` <em>(${escHtml(extra)})</em>` : ""}</li>`;
      }).join("")}</ul>`);
    }
    const questions = cleanList(ata.open_questions, 40);
    if (questions.length) out.push(`<h2>${escHtml(H.questions)}</h2>${list(questions)}`);
    if (blocks.length) out.push(`<h2>${escHtml(H.original)}</h2>${blocks.map(b => `<h3>${escHtml(b.label)}</h3>${paraHtml(b.body)}`).join("")}`);
    return out.join("");
  }
  function noteSession(sessionKey, text) {
    const w = store();
    const s = w.sessions[sessionKey];
    const history = s && now() - (s.updatedAt || 0) < SESSION_TTL_MS ? s.history || [] : [];
    w.sessions[sessionKey] = { updatedAt: now(), history: [...history, { role: "model", text: String(text).slice(0, 900) }].slice(-HISTORY_MAX) };
  }

  /* v188: pergunta ou pedido é respondido na hora; só informação solta (sem pedido) abre o menu. */
  const REQUEST_RE = /^\s*(?:me\s+(?:d[eê]|mostr\w*|mand\w*|envi\w*|pass\w*|lembr\w*|diga|fal\w*|traga|lista)|mostr[ea]\w*|liste\b|quais\s+s[aã]o|qual\s+(?:[eé]|a|o|meu|minha|meus|minhas)\b|o\s*que\s+(?:eu\s+)?(?:tenho|tem)|tenho\s+(?:algo|algum|alguma|compromiss|reuni)|what\s+(?:do|is|are|have)\b|show\s+me|give\s+me|list\s+my|qu[eé]\s+tengo|mu[eé]strame|dame|quest-ces+ques+jai|montre-moi|donne-moi|cosa\s+ho|mostrami|dammi|was\s+habe\s+ich|zeig\s+mir|gib\s+mir|我.{0,6}什么|给我)/i;
  const INTENT_SCHEMA = { type: "object", properties: { intent: { type: "string", enum: ["request", "content"] } }, required: ["intent"] };
  async function classifyIntent(payer, items, lang) {
    const text = items.map(i => (i.kind === "audio" ? i.transcript : i.text) || "").filter(Boolean).join("\n").trim();
    if (!text) return "content";
    const hasFiles = items.some(i => i.kind === "image" || i.kind === "document");
    if (!hasFiles && text.length < 400 && (/\?\s*$/.test(text) || REQUEST_RE.test(text))) return "request";
    try {
      // v218 (A-12): a classificação também passa pelo saldo de créditos e é cobrada pelo uso real
      const g = aiGate(payer, lang, "whatsapp-intent");
      if (g.error) return "content";
      const apiKey = g.apiKey;
      const meter = { usd: 0 };
      const json = await geminiGenerate(apiKey, {
        contents: [{ role: "user", parts: [{ text: [
          "Classify what a user just sent on WhatsApp to their planner assistant (projects, cards, agenda).",
          "request = asks a question or asks the assistant to do, show, find, create, change, send or remind something (e.g. what do I have today / this week, my agenda, next flight, create a card, attach this to card X, mark as done).",
          "content = only shares information without asking anything (a note, a report of what happened, a forwarded message, a document or recording to be stored).",
          hasFiles ? "Files were also sent; a caption asking to do something with them is a request." : "",
          "Return JSON {\"intent\": \"request\" | \"content\"}.", "", "MESSAGE:", text.slice(0, 4000)
        ].filter(Boolean).join("\n") }] }],
        generationConfig: { maxOutputTokens: 200, temperature: 0, responseMimeType: "application/json", responseSchema: INTENT_SCHEMA }
      }, meter);
      if (!g.bal.exempt && !g.byok) { try { billing().chargeCredits(payer, "whatsapp-intent", 1, meter.usd || 0); } catch {} }
      const parts = json?.candidates?.[0]?.content?.parts || [];
      const obj = parseJsonLoose(parts.filter(p => typeof p.text === "string" && !p.thought).map(p => p.text).join(""));
      if (obj && obj.intent === "request") return "request";
    } catch (err) { log("triagem intenção:", err.message); }
    return "content";
  }

  /**
   * Uma rajada de mensagens da conversa. `incoming`: [{ parsed, data }].
   * `payer` paga a IA; `agentScope` é o escopo do agente para "Escrever o que eu quero".
   */
  async function triageTurn({ instanceName, digits, lang, incoming, scopeTrips, payer, agentScope }) {
    const key = `${instanceName}:${digits}`;
    const L = Triage.tr(lang);
    const say = text => reply(instanceName, digits, text);
    const from = digits;
    const texts = incoming.filter(x => x.parsed.kind === "text").map(x => String(x.parsed.text || "").trim());
    const single = incoming.length === 1 && incoming[0].parsed.kind === "text" ? texts[0] : "";
    const num = single ? Triage.pickNumber(single) : null;
    const db = () => ctx.getDb();
    const hasLinks = () => scopeTrips.some(t => liveActs(t).some(a => (a.relatedCardIds || []).length));
    const cardRows = onlyLinked => {
      const out = [];
      for (const t of scopeTrips) {
        for (const a of liveActs(t)) {
          if (onlyLinked && !(a.relatedCardIds || []).length) continue;
          out.push({ tripId: t.id, cardId: a.id, name: String(a.name || "").slice(0, 80) || "—", project: scopeTrips.length > 1 ? tripTitle(t) : "", notes: a.notes || "", updatedAt: a.updatedAt || a.createdAt || 0 });
        }
      }
      return out;
    };
    const slim = rows => rows.map(r => ({ tripId: r.tripId, cardId: r.cardId || "", name: r.name, project: r.project || "" }));
    const packText = p => p.items.map(i => [i.text, i.transcript, i.fileName].filter(Boolean).join(" ")).join(" ");

    const showMenu = async (p, newItems) => {
      triage.setState(p, "menu", { options: Triage.menuOptions(lang, { hasLinks: hasLinks() }), list: [], pendingAction: "", extraFirst: false });
      save();
      await say(Triage.renderStatus(lang, { newItems, allItems: p.items, options: p.options }));
    };
    const intake = async p => {
      const added = [];
      for (const x of incoming) {
        const it = await triageIntake(instanceName, x.parsed, x.data);
        triage.add(p, it);
        added.push(it);
      }
      save();
      const failed = added.filter(i => i.read === "download_failed").length;
      if (failed) await say(Triage.fill(L.downloadFailed, { n: failed }));
      return added;
    };
    /** Conteúdo novo: transcreve áudios, decide se é pedido (responde) ou informação (menu). */
    const route = async p => {
      const items = [];
      for (const x of incoming) items.push(await triageIntake(instanceName, x.parsed, x.data));
      const failed = items.filter(i => i.read === "download_failed").length;
      if (failed) await say(Triage.fill(L.downloadFailed, { n: failed }));
      const audios = items.filter(i => i.kind === "audio" && i.file);
      let paidAudio = false;
      if (audios.length) {
        const stopTyping = startTyping(instanceName, digits, incoming[0] && incoming[0].data);
        try { await triageExtract(payer, lang, { items: audios }); paidAudio = true; } finally { stopTyping(); }
      }
      if (await classifyIntent(payer, items, lang) === "request") {
        const media = items.filter(i => i.kind === "image" || i.kind === "document").map((i, n) => itemMedia(i, lang, n + 1)).find(Boolean) || null;
        const text = items.map(i => {
          const q = i.quoted ? `[Replying to: "${i.quoted}"]\n` : "";
          return q + ((i.kind === "audio" ? i.transcript : i.text) || "");
        }).filter(x => x.trim()).join("\n").slice(0, 8000);
        const stopTyping = startTyping(instanceName, digits, incoming[0] && incoming[0].data);
        let r;
        try {
          r = await chargedAgent(payer, media, { ...agentScope, allowCreate: true, autoCards: false, media, text, prepaid: paidAudio && !media });
        } finally { stopTyping(); }
        items.forEach(i => spoolDrop(i.file));
        await say(r.reply);
        await deliverFiles(instanceName, digits, r.files || [], lang);
        if (p && p.items.length) await say(Triage.fill(L.stillPending, { what: Triage.describeItems(lang, p.items) }));
        return;
      }
      if (!p) p = triage.open(key);
      items.forEach(it => triage.add(p, it));
      await showMenu(p, items);
    };
    const askProject = async (p, act) => {
      if (scopeTrips.length === 1) return execute(p, act, { tripId: scopeTrips[0].id });
      const rows = scopeTrips.slice().sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0))
        .map(t => ({ tripId: t.id, name: tripTitle(t) })).slice(0, Triage.LIST_MAX);
      triage.setState(p, "pick_project", { pendingAction: act, list: rows, extraFirst: false });
      save();
      await say(Triage.renderPick(lang, L.pickProject, rows, { search: scopeTrips.length > Triage.LIST_MAX }));
    };
    const askCard = async (p, act) => {
      const all = cardRows(act === "unify");
      const rows = slim(Triage.rankCards(all, packText(p)));
      if (act === "ata" && !rows.length) return askProject(p, "ata");
      const extraFirst = act === "ata";
      triage.setState(p, "pick_card", { pendingAction: act, list: rows, extraFirst });
      save();
      if (!rows.length) { await say(L.pickCardNone); return; }
      await say(Triage.renderPick(lang, act === "ata" ? L.pickAta : L.pickCard, rows, { extraFirst: extraFirst ? L.newCard : "", search: true }));
    };
    const choose = async (p, act) => {
      if (act === "wait") { triage.setState(p, "menu"); save(); await say(L.waitAck); return; }
      if (act === "cancel") { triage.close(key); save(); await say(L.cancelled); return; }
      if (act === "write") { triage.setState(p, "write"); save(); await say(L.writeAsk); return; }
      if (act === "unify") return askCard(p, "unify");
      // As demais ações usam o conteúdo: lê todos os arquivos primeiro, avisando uma vez.
      if (p.items.some(i => i.kind !== "text" && i.file && i.readable !== false && i.read !== "ok")) {
        await say(Triage.fill(L.processing, { what: Triage.describeItems(lang, p.items) }));
        triage.setState(p, "busy");
        save();
        const stopTyping = startTyping(instanceName, digits, null);
        try { await triageExtract(payer, lang, p); } finally { stopTyping(); }
        triage.setState(p, "menu");
        save();
      }
      if (act === "summary") return execute(p, "summary", {});
      if (act === "attach" || act === "link" || act === "ata") return askCard(p, act);
      return askProject(p, act);
    };
    const onPick = async (p, n) => {
      if (p.state === "pick_project") {
        const row = p.list[n - 1];
        if (!row || !db().trips[row.tripId]) { await say(L.invalid); return; }
        return execute(p, p.pendingAction, { tripId: row.tripId });
      }
      if (p.state === "pick_main") {
        const principal = p.list[n - 1];
        if (!principal) { await say(L.invalid); return; }
        const trip = db().trips[p.tripId];
        if (!db().attachments) db().attachments = {};
        const absorbed = p.list.filter(c => c.cardId !== principal.cardId).map(c => c.cardId);
        const r = trip ? CardMerge.mergeCards(trip, db().attachments, principal.cardId, absorbed) : { ok: false };
        if (!r.ok) { await say(L.invalid); return; }
        triage.close(key);
        save();
        await say(`*${L.unified}* ${principal.name}\n${L.unifyUndo}\n${linkTo(trip, { card: principal.cardId })}`);
        return;
      }
      // pick_card
      if (p.extraFirst && n === 1) return askProject(p, "ata");
      const row = p.list[n - 1 - (p.extraFirst ? 1 : 0)];
      const trip = row && db().trips[row.tripId];
      if (!row || !trip || !cardOf(trip, row.cardId)) { await say(L.invalid); return; }
      if (p.pendingAction === "unify") {
        const group = CardMerge.linkedGroup(trip.data?.activities || [], row.cardId);
        if (group.length < 2) { await say(L.invalid); return; }
        triage.setState(p, "pick_main", { tripId: trip.id, list: group.map(a => ({ tripId: trip.id, cardId: a.id, name: a.name || "—", project: "" })), extraFirst: false });
        save();
        await say(Triage.renderPick(lang, L.pickMain, p.list));
        return;
      }
      return execute(p, p.pendingAction, { tripId: trip.id, cardId: row.cardId });
    };
    const onSearch = async (p, query) => {
      if (p.state === "pick_project") {
        const q = normTxt(query);
        const rows = scopeTrips.filter(t => normTxt(tripTitle(t)).includes(q)).map(t => ({ tripId: t.id, name: tripTitle(t) })).slice(0, Triage.LIST_MAX);
        if (!rows.length) { await say(L.invalid); return; }
        triage.setState(p, "pick_project", { list: rows });
        save();
        await say(Triage.renderPick(lang, L.pickProject, rows));
        return;
      }
      const rows = slim(Triage.searchCards(cardRows(p.pendingAction === "unify"), query));
      if (!rows.length) { await say(L.pickCardNone); return; }
      triage.setState(p, "pick_card", { list: rows });
      save();
      await say(Triage.renderPick(lang, p.pendingAction === "ata" ? L.pickAta : L.pickCard, rows, { extraFirst: p.extraFirst ? L.newCard : "", search: true }));
    };

    /** Executa a ação escolhida. Só fecha o pacote (e apaga os arquivos temporários) quando tudo deu certo. */
    const execute = async (p, act, { tripId = "", cardId = "", instruction = "" }) => {
      const trip = tripId ? db().trips[tripId] : null;
      const blocks = Triage.contentBlocks(lang, p.items);
      const unread = p.items.filter(i => i.kind !== "text" && i.readable !== false && i.read !== "ok").length;
      const unreadLine = unread ? [Triage.fill(L.unread, { n: unread })] : [];
      triage.setState(p, "busy");
      save();
      const stopTyping = startTyping(instanceName, digits, null);
      let out = "";
      let memo = "";
      try {
        if (act === "summary") {
          out = await aiCall(payer, lang, "whatsapp-text", {
            contents: [{ role: "user", parts: [{ text: [
              "Organize and summarize, for a WhatsApp reply, everything the user sent below.", aiIntro(lang),
              "Format: short section headings in *bold* (single asterisks), '- ' bullets, no emojis, no tables. Be complete: keep every decision, date, number, name and request. Maximum about 3500 characters.",
              "", "CONTENT:", Triage.blocksForAi(blocks)
            ].join("\n").slice(0, 150000) }] }],
            generationConfig: { maxOutputTokens: 4096, temperature: 0.2 }
          });
          if (!out) throw new Error("EMPTY_SUMMARY");
          memo = `[Resumo enviado pelo WhatsApp]\n${out}`;
        } else if (act === "create") {
          const c = await aiJson(payer, lang, cardPrompt(lang, blocks), CARD_SCHEMA);
          const card = buildCard(trip, lang, { title: c.title, summary: c.summary, checklist: c.checklist, due: c.due_date }, blocks, p.items, from);
          out = [...cardLines(L, trip, card), ...unreadLine].join("\n");
          memo = `Criei o cartão "${card.name}" (${card.id}) no projeto ${tripTitle(trip)} com o conteúdo enviado.`;
        } else if (act === "split") {
          const r = await aiJson(payer, lang, [
            "You split what a user sent on WhatsApp into SEVERAL separate cards of a planner, one per distinct subject or task.",
            aiIntro(lang),
            "Return JSON { cards: [...] } (at most 12). Each card: title (specific, at most 90 characters), " + SUMMARY_RULE + " checklist (action items, at most 15), due_date (YYYY-MM-DD or empty), blocks (the numbers of the content blocks that belong to this card; every block must belong to at least one card).",
            "", "CONTENT (numbered blocks, in the order received):", Triage.blocksForAi(blocks)
          ].join("\n").slice(0, 150000), SPLIT_SCHEMA);
          const specs = (Array.isArray(r.cards) ? r.cards : []).filter(x => x && x.title).slice(0, 12);
          if (!specs.length) throw new Error("EMPTY_SPLIT");
          const used = new Set();
          const made = specs.map(spec => {
            const own = blocks.filter(b => (spec.blocks || []).map(Number).includes(b.n));
            own.forEach(b => used.add(b.n));
            return { spec, own };
          });
          const orphans = blocks.filter(b => !used.has(b.n));
          if (orphans.length) made[0].own.push(...orphans);
          const cards = made.map(({ spec, own }) => {
            const ids = new Set(own.map(b => b.item.id));
            const r2 = createCard(trip, { title: String(spec.title).trim(), notes: "", from });
            const card = r2.card;
            card.notes = [String(spec.summary || "").trim(), Triage.contentSection(lang, own, stampOf(now()))].filter(Boolean).join("\n\n").slice(0, 120000);
            card.subtasks = cleanList(spec.checklist, 15).map(text => ({ id: ctx.uid("st_"), text: text.slice(0, 200), done: false }));
            const d = isoDay(spec.due_date);
            if (d && d >= card.start) card.end = d;
            attachPackFiles(trip, card.id, p.items, lang, from, ids);
            return card;
          });
          out = [`*${L.cardsCreated}* ${cards.length}`, `${L.project}: *${tripTitle(trip)}*`, "",
            ...cards.map((c, i) => `*${i + 1}.* ${c.name}\n${linkTo(trip, { card: c.id })}`), ...unreadLine].join("\n");
          memo = `Criei ${cards.length} cartões no projeto ${tripTitle(trip)}: ${cards.map(c => `"${c.name}" (${c.id})`).join(", ")}.`;
        } else if (act === "ata") {
          const ata = await aiJson(payer, lang, [
            "You write professional meeting minutes (ata) from what a user sent on WhatsApp (audios, notes, files).",
            aiIntro(lang),
            "Return JSON: title (at most 90 characters), summary (complete overview in plain text, paragraphs separated by a blank line), participants (names mentioned as present), topics [{title, points}], decisions, actions [{task, owner, due (YYYY-MM-DD or empty)}], open_questions. Skip what is not in the content.",
            "", "CONTENT (numbered blocks, in the order received):", Triage.blocksForAi(blocks)
          ].join("\n").slice(0, 150000), ATA_SCHEMA);
          const d = new Date(now());
          const p2 = x => String(x).padStart(2, "0");
          const minute = {
            id: ctx.uid("min_"), title: String(ata.title || "").trim() || fallbackTitle(blocks),
            meetingDate: `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`,
            location: "", participants: cleanList(ata.participants, 40), html: ataHtml(lang, ata, blocks),
            createdAt: new Date(now()).toISOString(), updatedAt: new Date(now()).toISOString()
          };
          let card = cardId ? cardOf(trip, cardId) : null;
          if (card) {
            if (!Array.isArray(card.minutes)) card.minutes = [];
            card.minutes.unshift(minute);
            attachPackFiles(trip, card.id, p.items, lang, from);
            card.updatedAt = now();
            trip.updatedAt = now();
            trip.revision = (trip.revision || 1) + 1;
          } else {
            const actions = (Array.isArray(ata.actions) ? ata.actions : []).map(a => a && a.task).filter(Boolean);
            card = buildCard(trip, lang, { title: minute.title, summary: ata.summary, checklist: actions, due: "" }, blocks, p.items, from);
            card.minutes = [minute];
          }
          out = [`*${L.ataSaved}* ${card.name}`, `${L.project}: *${tripTitle(trip)}*`, ...unreadLine, linkTo(trip, { card: card.id })].join("\n");
          memo = `Salvei a ata "${minute.title}" no cartão "${card.name}" (${card.id}).`;
        } else if (act === "attach") {
          const card = cardOf(trip, cardId);
          if (!card) throw new Error("CARD_NOT_FOUND");
          const section = Triage.contentSection(lang, blocks, stampOf(now()));
          if (section) card.notes = [String(card.notes || "").trim(), section].filter(Boolean).join("\n\n").slice(0, 120000);
          const nFiles = attachPackFiles(trip, card.id, p.items, lang, from);
          card.updatedAt = now();
          trip.updatedAt = now();
          trip.revision = (trip.revision || 1) + 1;
          out = [`*${L.attached}* ${card.name}`, `${L.project}: *${tripTitle(trip)}*`, ...(nFiles ? [`${L.files}: *${nFiles}*`] : []), ...unreadLine, linkTo(trip, { card: card.id })].join("\n");
          memo = `Adicionei o conteúdo enviado ao cartão "${card.name}" (${card.id}).`;
        } else if (act === "link") {
          const target = cardOf(trip, cardId);
          if (!target) throw new Error("CARD_NOT_FOUND");
          const c = await aiJson(payer, lang, cardPrompt(lang, blocks, `This new card will be linked to the existing card "${target.name}". Do not repeat that card; describe only the new content.`), CARD_SCHEMA);
          const card = buildCard(trip, lang, { title: c.title, summary: c.summary, checklist: c.checklist, due: c.due_date }, blocks, p.items, from);
          card.relatedCardIds = [...new Set([...(card.relatedCardIds || []), target.id])];
          target.relatedCardIds = [...new Set([...(target.relatedCardIds || []), card.id])];
          target.updatedAt = now();
          trip.revision = (trip.revision || 1) + 1;
          out = [`*${L.linked}* ${target.name}`, ...cardLines(L, trip, card), ...unreadLine].join("\n");
          memo = `Criei o cartão "${card.name}" (${card.id}) vinculado a "${target.name}".`;
        } else if (act === "write") {
          const before = new Set();
          scopeTrips.forEach(t => liveActs(t).forEach(a => before.add(`${t.id}:${a.id}`)));
          const text = `${instruction}\n\nThe user sent the content below on WhatsApp (complete, numbered, in the order received). Follow the instruction above using ALL of it. If you create a card, put every relevant detail in it.\n\n${Triage.blocksForAi(blocks)}`.slice(0, 60000);
          const r = await chargedAgent(payer, null, { ...agentScope, allowCreate: true, autoCards: false, media: null, text });
          if (r.status !== "replied") throw Object.assign(new Error(r.status || "agent"), { userMsg: r.reply });
          const created = [];
          scopeTrips.forEach(t => liveActs(t).forEach(a => { if (!before.has(`${t.id}:${a.id}`)) created.push({ trip: t, card: a }); }));
          if (created.length) {
            const first = created[0];
            const section = Triage.contentSection(lang, blocks, stampOf(now()));
            if (section && !String(first.card.notes || "").includes(Triage.tr(lang).contentTitle)) {
              first.card.notes = [String(first.card.notes || "").trim(), section].filter(Boolean).join("\n\n").slice(0, 120000);
            }
            attachPackFiles(first.trip, first.card.id, p.items, lang, from);
          }
          out = r.reply;
          await deliverFiles(instanceName, digits, r.files, lang);
        } else {
          throw new Error(`UNKNOWN_ACTION ${act}`);
        }
      } finally {
        stopTyping();
      }
      triage.close(key);
      if (memo) noteSession(key, memo);
      save();
      await say(out);
    };

    let p = triage.get(key);
    try {
      if (!p) {
        if (num !== null || Triage.isReady(single) || Triage.isCancel(single)) { await say(L.nothingPending); return; }
        await route(null);
        return;
      }
      if (p.state === "busy") triage.setState(p, "menu"); // reinício no meio de uma ação: volta às opções
      if (p.state === "write") {
        if (num === 0 || Triage.isCancel(single)) { await showMenu(p, []); return; }
        const media = incoming.filter(x => x.parsed.kind !== "text");
        for (const x of media) triage.add(p, await triageIntake(instanceName, x.parsed, x.data));
        if (media.length) save();
        const instr = texts.join("\n").trim();
        if (!instr) { await say(L.writeAsk); return; }
        await execute(p, "write", { instruction: instr });
        return;
      }
      if (p.state === "pick_project" || p.state === "pick_card" || p.state === "pick_main") {
        if (num === 0 || Triage.isCancel(single)) { await showMenu(p, []); return; }
        if (num !== null) { await onPick(p, num); return; }
        if (single && p.state !== "pick_main") { await onSearch(p, single); return; }
        const added = await intake(p);
        await showMenu(p, added);
        return;
      }
      // menu
      if (num !== null) {
        const act = Triage.pickAction(p.options && p.options.length ? p.options : Triage.menuOptions(lang, { hasLinks: hasLinks() }), single);
        if (!act) { await say(L.invalid); return; }
        await choose(p, act);
        return;
      }
      if (Triage.isReady(single)) { await showMenu(p, []); return; }
      if (Triage.isCancel(single)) { triage.close(key); save(); await say(L.cancelled); return; }
      await route(p);
    } catch (err) {
      log("triagem:", err.message);
      const cur = triage.get(key);
      if (cur) { triage.setState(cur, "menu"); save(); }
      await say(err.userMsg || L.aiFailed);
    }
  }

  /* ---------- v153: agrupamento (debounce) + fila serial por número ---------- */
  const turnQueues = new Map();
  /** Pega as próximas mensagens da fila: todos os textos até a 2ª mídia (a IA lê uma mídia por vez). */
  function takeBatch(items) {
    let media = 0, n = 0;
    for (const it of items) {
      const isMedia = ["image", "audio", "document"].includes(it.parsed.kind);
      if (isMedia && media >= 1) break;
      if (isMedia) media++;
      n++;
    }
    return items.splice(0, Math.max(1, n));
  }
  function enqueueTurn(key, item, runner, { all = false } = {}) {
    return new Promise(resolve => {
      let q = turnQueues.get(key);
      if (!q) { q = { items: [], timer: null, running: false, all }; turnQueues.set(key, q); }
      q.items.push({ ...item, resolve });
      scheduleTurn(key, q, runner);
    });
  }
  function scheduleTurn(key, q, runner) {
    if (q.running) return; // o laço em andamento pega as novas mensagens
    if (q.timer) clearTimeout(q.timer);
    const ms = cfg().debounceMs;
    if (ms <= 0) { q.timer = null; drainTurns(key, q, runner); return; }
    q.timer = setTimeout(() => drainTurns(key, q, runner), ms);
  }
  async function drainTurns(key, q, runner) {
    q.timer = null;
    q.running = true;
    try {
      while (q.items.length) {
        const batch = q.all ? q.items.splice(0, q.items.length) : takeBatch(q.items);
        try { await runner(batch); } catch (err) { log("fila:", err.message); batch.forEach(it => { if (it.entry.status === "received") it.entry.status = "error"; }); }
        save();
        batch.forEach(it => it.resolve(it.entry));
      }
    } finally {
      q.running = false;
      if (q.items.length) scheduleTurn(key, q, runner);
      else turnQueues.delete(key);
    }
  }
  /** Avisa uma única vez por janela (evita responder a cada mensagem bloqueada). */
  function noticeOnce(key, ttlMs) {
    const w = store();
    const last = w.notices[key] || 0;
    if (now() - last < ttlMs) return false;
    w.notices[key] = now();
    return true;
  }

  /** Uma "conversa" do Copiloto: junta os textos do lote, aplica limites e responde uma vez. */
  async function masterTurn(instanceName, digits, link, user, lang, batch) {
    const c = cfg();
    const entries = batch.map(it => it.entry);
    const setAll = st => entries.forEach(e => { e.status = st; });
    entries.forEach(e => { e.userId = user.id; });
    const usable = batch.filter(it => it.parsed.kind !== "unsupported");
    if (!usable.length) { setAll("unsupported"); await reply(instanceName, digits, msg(lang, "unsupported")); return; }
    // Uma IA só: cada mensagem (texto, áudio, foto ou PDF) é entendida na hora pelo agente, sem menu numerado.
    // Limite equilibrado por pessoa (conta conversas, não mensagens picadas).
    const r5 = ctx.checkRateLimit ? ctx.checkRateLimit(`wa_turn5:${user.id}`, c.turns5m, 5 * 60 * 1000) : { allowed: true };
    const rH = r5.allowed && ctx.checkRateLimit ? ctx.checkRateLimit(`wa_turnH:${user.id}`, c.turnsHour, 60 * 60 * 1000) : r5;
    if (!r5.allowed || !rH.allowed) {
      setAll("rate_limited");
      if (noticeOnce(`slow:${digits}`, 5 * 60 * 1000)) await reply(instanceName, digits, msg(lang, "slowDown"));
      return;
    }
    let mediaItem = usable.find(it => it.parsed.kind !== "text") || null;
    if (mediaItem && mediaItem.parsed.kind === "audio" && mediaItem.parsed.seconds > c.audioMaxSec) {
      mediaItem.entry.status = "audio_too_long";
      await reply(instanceName, digits, msg(lang, "audioTooLong", { max: Math.round(c.audioMaxSec / 60) }));
      mediaItem = null;
    }
    const text = usable.map(it => (it.parsed.quoted ? `[Replying to: "${it.parsed.quoted}"]\n` : "") + (it.parsed.text || "")).filter(x => x.trim()).join("\n").slice(0, 8000);
    if (!mediaItem && !text) { entries.forEach(e => { if (e.status === "received") e.status = "audio_too_long"; }); return; }
    const primary = (mediaItem || usable[usable.length - 1]).entry;
    entries.forEach(e => { if (e !== primary && e.status === "received") e.status = "merged"; });
    const started = now();
    const lastData = (mediaItem || usable[usable.length - 1]).data;
    const stopTyping = startTyping(instanceName, digits, lastData);
    try {
      const media = mediaItem ? await loadMedia(instanceName, mediaItem.data, mediaItem.parsed) : null;
      const r = await chargedAgent(user, media, {
        user, trips: userTrips(user), allowCreate: true, autoCards: false, lang, media, from: digits, tz: notifyOf(link).tz,
        sessionKey: `${instanceName}:${digits}`, text
      });
      primary.status = r.status;
      primary.charged = r.charged || 0;
      // Envio natural: "digitando…" por pelo menos 1 a 3 s antes da resposta.
      const wait = randIn(c.replyDelay) - (now() - started);
      if (wait > 0) await sleep(wait);
      stopTyping();
      await reply(instanceName, digits, r.reply);
      await deliverFiles(instanceName, digits, r.files, lang);
    } catch (err) {
      stopTyping();
      log("copiloto:", err.message);
      primary.status = "error";
      await reply(instanceName, digits, msg(lang, "error"));
    }
  }

  async function handleIncoming(instanceName, data) {
    const w = store();
    const key = data.key || {};
    const id = String(key.id || "");
    if (!id || key.fromMe) return { skipped: "fromMe" };
    const digits = Phone.phoneFromJid(key.remoteJid, key);
    if (!digits) return { skipped: "group" };
    if (logHas(id)) return { skipped: "duplicate" };
    const entry = { id, instance: instanceName, phone: digits, ts: now(), kind: "", status: "received", userId: "", tripId: "", charged: 0 };
    logPut(entry);
    save();
    const rl = ctx.checkRateLimit ? ctx.checkRateLimit(`wa_in:${digits}`, 60, 10 * 60 * 1000) : { allowed: true };
    if (!rl.allowed) { entry.status = "rate_limited"; save(); return entry; }

    const parsed = parseIncoming(data);
    entry.kind = parsed.kind;
    const inst = w.instances[instanceName];
    const c = cfg();
    const isMaster = instanceName === c.master;

    if (isMaster) {
      const link = findLinkByPhone(digits);
      if (!link || !ctx.getDb().users[link.userId]) {
        const last = w.notices[digits] || 0;
        if (now() - last > NOTICE_TTL_MS) {
          w.notices[digits] = now();
          await reply(instanceName, digits, msg(Phone.langForPhone(digits), "notLinked", { url: c.appUrl }));
        }
        entry.status = "not_linked";
        save();
        return entry;
      }
      const user = ctx.getDb().users[link.userId];
      entry.userId = user.id;
      const lang = link.lang || Phone.langForPhone(digits);
      if (!link.welcomedAt) {
        link.welcomedAt = now();
        save();
        await reply(instanceName, digits, msg(lang, "welcome"));
      }
      // v153: mensagens picadas em poucos segundos viram uma única conversa (fila por número).
      return enqueueTurn(`${instanceName}:${digits}`, { entry, data, parsed }, batch => masterTurn(instanceName, digits, link, user, lang, batch));
    }

    /* Chip exclusivo do projeto */
    if (!inst || inst.kind !== "project") { entry.status = "unknown_instance"; save(); return entry; }
    const trip = ctx.getDb().trips[inst.tripId];
    const owner = trip && ctx.getDb().users[trip.ownerId];
    if (!trip || !owner || trip.deletedAt) { entry.status = "no_project"; save(); return entry; }
    entry.tripId = trip.id;
    const st = inst.settings || {};
    const allowed = Array.isArray(st.allowedPhones) && st.allowedPhones.length
      ? st.allowedPhones.some(p => Phone.samePhone(p, digits))
      : (ctx.getAllTripMemberIds ? ctx.getAllTripMemberIds(trip, null) : [trip.ownerId]).some(uidM => {
        const l = linkOf(uidM);
        return l && l.verified && Phone.samePhone(l.digits, digits);
      });
    if (!allowed) { entry.status = "not_allowed"; save(); return entry; }
    const senderLink = findLinkByPhone(digits);
    const sender = senderLink && ctx.getDb().users[senderLink.userId];
    const lang = (senderLink && senderLink.lang) || (linkOf(owner.id) || {}).lang || Phone.langForPhone(digits);
    entry.userId = sender ? sender.id : "";
    // v218 (C-12): quem não é membro do projeto (cliente/fornecedor da lista) fica no modo restrito
    const senderAccess = sender && senderLink && senderLink.verified ? (ctx.getTripAccess(trip, sender) || "") : "";
    const restricted = !["owner", "editor", "admin"].includes(senderAccess);
    // v218 (A-14): ritmo por número + teto diário de créditos do chip (protege o saldo do dono)
    if (st.aiReplies || st.autoCards) {
      const c = cfg();
      const r5 = ctx.checkRateLimit ? ctx.checkRateLimit(`wa_turn5:chip:${trip.id}:${digits}`, c.turns5m, 5 * 60 * 1000) : { allowed: true };
      const rH = r5.allowed && ctx.checkRateLimit ? ctx.checkRateLimit(`wa_turnH:chip:${trip.id}:${digits}`, c.turnsHour, 60 * 60 * 1000) : r5;
      if (!r5.allowed || !rH.allowed) {
        entry.status = "rate_limited";
        if (noticeOnce(`slow:${instanceName}:${digits}`, 5 * 60 * 1000)) await reply(instanceName, digits, msg(lang, "slowDown"));
        save(); return entry;
      }
      if (chipDailyCreditsUsed(trip.id) >= c.chipDailyCredits) {
        entry.status = "daily_cap";
        if (noticeOnce(`cap:${instanceName}:${digits}`, 6 * 60 * 60 * 1000)) await reply(instanceName, digits, msg(lang, "aiLimit"));
        save(); return entry;
      }
    }
    if (parsed.kind === "unsupported") {
      if (st.aiReplies || st.autoCards) await reply(instanceName, digits, msg(lang, "unsupported"));
      entry.status = "unsupported"; save(); return entry;
    }
    // v188: chip do projeto também passa pela triagem (fila por conversa, uma resposta por rajada)
    if ((st.aiReplies || st.autoCards) && cfg().triage) {
      return enqueueTurn(`${instanceName}:${digits}`, { entry, data, parsed }, async batch => {
        await triageTurn({
          instanceName, digits, lang, incoming: batch, scopeTrips: [trip], payer: owner,
          agentScope: { user: null, trips: [trip], lang, from: digits, tz: senderLink ? notifyOf(senderLink).tz : undefined, sessionKey: `${instanceName}:${digits}`, restricted, chipTripId: trip.id }
        });
        batch.forEach(b => { if (b.entry.status === "received") b.entry.status = "triage"; });
      }, { all: true });
    }
    try {
      const media = await loadMedia(instanceName, data, parsed);
      if (st.aiReplies) {
        const stopTyping = startTyping(instanceName, digits, data);
        let r;
        try {
          r = await chargedAgent(owner, media, {
            user: null, trips: [trip], allowCreate: true, autoCards: Boolean(st.autoCards), lang, media, from: digits, tz: senderLink ? notifyOf(senderLink).tz : undefined,
            sessionKey: `${instanceName}:${digits}`, text: parsed.text, restricted, chipTripId: trip.id
          });
        } finally { stopTyping(); }
        entry.status = r.status;
        entry.charged = r.charged || 0;
        await reply(instanceName, digits, r.reply);
        await deliverFiles(instanceName, digits, r.files, lang);
      } else if (st.autoCards) {
        const first = parsed.text.split(/\r?\n/)[0].trim();
        const title = first.slice(0, 120) || parsed.fileName || `WhatsApp (${parsed.kind})`;
        const notes = parsed.text.length > first.length ? parsed.text : "";
        const r = createCard(trip, { title, notes, from: digits, media });
        entry.status = "card";
        await reply(instanceName, digits, `${msg(lang, "cardCreated", { title: r.card.name, list: r.list, project: tripTitle(trip) })}\n${linkTo(trip, { card: r.card.id })}`);
      } else {
        entry.status = "stored";
      }
    } catch (err) {
      log("chip:", err.message);
      entry.status = "error";
      if (st.aiReplies || st.autoCards) await reply(instanceName, digits, msg(lang, "error"));
    }
    save();
    return entry;
  }

  /* ---------- Webhook ---------- */
  function normEvent(body, pathname) {
    let ev = String(body?.event || "");
    if (!ev) ev = String(pathname || "").split("/").pop();
    return ev.toUpperCase().replace(/[.\-]/g, "_");
  }
  function webhookAuthorized(req, body) {
    const c = cfg();
    const secrets = [c.webhookSecret, c.globalKey].filter(Boolean);
    if (!secrets.length) return false;
    const auth = String(req.headers?.authorization || "");
    const header = String(req.headers?.apikey || req.headers?.["x-api-key"] || (auth.startsWith("Bearer ") ? auth.slice(7) : "")).trim();
    if (header && secrets.some(s => safeEqual(header, s))) return true;
    const bodyKey = String(body?.apikey || "").trim();
    if (!bodyKey) return false;
    if (secrets.some(s => safeEqual(bodyKey, s))) return true;
    const h = sha256(bodyKey);
    return Object.values(store().instances).some(i => i && i.tokenHash && safeEqual(i.tokenHash, h));
  }

  async function processEvent(body, pathname = "") {
    const w = store();
    const ev = normEvent(body, pathname);
    const instanceName = String(typeof body?.instance === "string" ? body.instance : (body?.instance?.instanceName || body?.instanceName || "")).trim();
    if (!instanceName) return { skipped: "no_instance" };
    const c = cfg();
    let inst = w.instances[instanceName];
    if (!inst && instanceName === c.master) {
      inst = w.instances[instanceName] = { name: instanceName, kind: "master", tripId: "", ownerId: "", status: "close", qr: "", phone: "", settings: {}, createdAt: now() };
    }
    const data = body?.data || {};
    if (ev === "QRCODE_UPDATED") {
      if (!inst) return { skipped: "unknown_instance" };
      const qr = data.qrcode?.base64 || data.base64 || "";
      if (qr) { inst.qr = qr; inst.qrAt = now(); inst.status = "qr"; inst.updatedAt = now(); save(); }
      return { ok: true, event: ev };
    }
    if (ev === "CONNECTION_UPDATE") {
      if (!inst) return { skipped: "unknown_instance" };
      const state = String(data.state || "");
      if (state === "open") {
        if (inst.status !== "open") inst.connectedAt = now();
        inst.status = "open";
        inst.qr = "";
        inst.phone = Phone.phoneFromJid(data.wuid || body.sender || "") || inst.phone || "";
      } else if (state === "connecting") {
        inst.status = inst.qr ? "qr" : "connecting";
      } else if (state) {
        inst.status = "close";
      }
      inst.updatedAt = now();
      save();
      return { ok: true, event: ev, state };
    }
    if (ev === "MESSAGES_UPSERT") {
      const items = Array.isArray(data) ? data : (Array.isArray(data.messages) ? data.messages : [data]);
      const results = [];
      for (const it of items) results.push(await handleIncoming(instanceName, it || {}));
      return { ok: true, event: ev, results };
    }
    return { skipped: "event", event: ev };
  }

  /* ---------- Visões ---------- */
  function instanceView(inst) {
    if (!inst) return null;
    return {
      name: inst.name, tripId: inst.tripId, status: inst.status || "close", qr: inst.status === "open" ? "" : (inst.qr || ""),
      phone: inst.phone ? `+${inst.phone}` : "", connectedAt: inst.connectedAt || null, updatedAt: inst.updatedAt || null,
      settings: { aiReplies: Boolean(inst.settings?.aiReplies), autoCards: Boolean(inst.settings?.autoCards), allowedPhones: (inst.settings?.allowedPhones || []).map(d => `+${d}`) },
      lastError: inst.lastError || ""
    };
  }
  function statusView(user) {
    const c = cfg();
    const link = linkOf(user.id);
    const master = store().instances[c.master];
    const usage = usageOf(user.id);
    const b = billing();
    return {
      ok: true,
      configured: configured(),
      masterConnected: Boolean(master && master.status === "open"),
      masterNumber: master && master.status === "open" && master.phone ? `+${master.phone}` : "",
      link: link && link.verified ? { e164: `+${link.digits}`, verified: true, verifiedAt: link.verifiedAt || null, lang: link.lang || "" } : null,
      notify: link && link.verified ? notifyOf(link) : null,
      projects: link && link.verified ? userTrips(user).slice(0, 200).map(t => ({ id: t.id, title: tripTitle(t), mode: tripMode(t), people: projectPeople(t) })) : [],
      meTokens: link && link.verified ? [...meTokens(user, notifyOf(link))] : [],
      pending: link && link.otp && link.otp.expiresAt > now() ? { e164: `+${link.otp.digits}`, expiresAt: link.otp.expiresAt } : null,
      free: { limit: c.freeInteractions, used: Math.min(usage.freeUsed || 0, c.freeInteractions) },
      interactions: usage.interactions || 0,
      costs: { text: b.costOf("whatsapp-text"), media: b.costOf("whatsapp-media") },
      chipEnabled: b.hasFeature(user, "whatsappChip"),
      isSuperAdmin: Boolean(ctx.isSuperAdminEmail && ctx.isSuperAdminEmail(user.email))
    };
  }
  const projectInstanceName = tripId => `myplan_p_${String(tripId).replace(/[^a-zA-Z0-9]/g, "").slice(0, 40)}`;

  /* ---------- Rotas ---------- */
  /* ---------- v167: "Ziza" — a mesma IA do Copiloto, conversando dentro do app ---------- */
  const APP_CHAT_FILE_MAX = 4 * 1024 * 1024;
  const APP_CHAT_UPLOAD_MAX = 15 * 1024 * 1024; // v202: anexo enviado pela pessoa no chat (vai junto para a IA)
  function appChatBalance(user) {
    const b = billing();
    const bal = (b && b.balanceFor(user)) || { exempt: false, balance: 0, byok: false };
    const ownKey = String(ctx.getUserOwnGeminiKey ? ctx.getUserOwnGeminiKey(user) : "").trim();
    const creds = ctx.getEffectiveCredentials(user);
    const byok = Boolean(ownKey) && ownKey === String(creds.geminiKey || "").trim() && Boolean(bal.byok);
    return {
      balance: Number(bal.balance) || 0, exempt: Boolean(bal.exempt), byok,
      ai: Boolean(String(creds.geminiKey || "").trim()),
      costs: { text: b ? b.costOf("whatsapp-text") : 20, media: b ? b.costOf("whatsapp-media") : 40 }
    };
  }
  function appChatFiles(files) {
    return (files || []).slice(0, 5).map(f => {
      const m = f.meta || {};
      const base = { name: String(m.fileName || "arquivo"), mimeType: String(m.mimeType || "application/octet-stream"), size: Number(m.size) || 0, caption: String(f.caption || "") };
      if (m.buffer) return m.buffer.length <= APP_CHAT_FILE_MAX ? { ...base, dataUrl: `data:${base.mimeType};base64,${m.buffer.toString("base64")}` } : { ...base, tooLarge: true };
      return { ...base, url: `/api/attachments/${encodeURIComponent(String(m.id || ""))}` };
    });
  }
  async function appChat(req, user, send, fail) {
    const w = store();
    const key = `app:${user.id}`;
    if (req.method === "GET") {
      const sess = w.sessions[key];
      const history = sess && now() - (sess.updatedAt || 0) < SESSION_TTL_MS ? sess.history || [] : [];
      return send(200, { ok: true, history: history.map(h => ({ role: h.role === "model" ? "model" : "user", text: String(h.text || "") })), ...appChatBalance(user) });
    }
    if (req.method === "DELETE") { delete w.sessions[key]; save(); return send(200, { ok: true }); }
    if (req.method !== "POST") return fail(405, "METHOD_NOT_ALLOWED");
    let body;
    try { body = await ctx.readBody(req); } catch { return fail(400, "INVALID_BODY"); }
    let text = String(body.text || "").replace(/\r/g, "").trim().slice(0, 4000);
    // v202: um arquivo por mensagem (imagem, PDF e áudio a IA lê; os outros ela pode anexar a um cartão)
    let media = null;
    if (body.file && typeof body.file === "object") {
      const b64 = String(body.file.dataBase64 || "").replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
      const mimeType = String(body.file.mimeType || "application/octet-stream").toLowerCase().split(";")[0].trim().slice(0, 100) || "application/octet-stream";
      const fileName = String(body.file.fileName || "arquivo").replace(/[\r\n\\/]+/g, " ").trim().slice(0, 160) || "arquivo";
      if (!b64 || !/^[A-Za-z0-9+/]+=*$/.test(b64)) return fail(400, "INVALID_FILE");
      if (Math.floor(b64.length * 0.75) > APP_CHAT_UPLOAD_MAX) return fail(413, "FILE_TOO_LARGE", { maxMb: Math.round(APP_CHAT_UPLOAD_MAX / 1048576) });
      const kind = /^image\//.test(mimeType) ? "image" : /^audio\//.test(mimeType) ? "audio" : /^video\//.test(mimeType) ? "video" : "document";
      const readable = kind === "image" || kind === "audio" || /^(application\/pdf|text\/(plain|csv|markdown|html))/.test(mimeType);
      media = { base64: b64, mimeType, kind, fileName, readable };
      if (!text) text = `[${fileName}]`;
    }
    if (!text) return fail(400, "EMPTY_MESSAGE");
    const r5 = ctx.checkRateLimit ? ctx.checkRateLimit(`app_chat5:${user.id}`, 15, 5 * 60 * 1000) : { allowed: true };
    const rH = r5.allowed && ctx.checkRateLimit ? ctx.checkRateLimit(`app_chatH:${user.id}`, 60, 60 * 60 * 1000) : r5;
    if (!r5.allowed || !rH.allowed) return fail(429, "RATE_LIMIT");
    const lang = normLang(body.lang) || normLang(ctx.resolveRequestLang ? ctx.resolveRequestLang(req) : "") || "pt-BR";
    const trips = userTrips(user);
    // o que a pessoa está vendo no app (projeto/cartão abertos)
    const cx = body.context && typeof body.context === "object" ? body.context : {};
    const ctxTrip = trips.find(t => t.id === String(cx.tripId || ""));
    let ctxLine = "";
    if (ctxTrip) {
      const card = cx.cardId ? (ctxTrip.data?.activities || []).find(a => a && String(a.id) === String(cx.cardId) && !a.deletedAt) : null;
      ctxLine = `[App context: the user is viewing project ${ctxTrip.id} (${tripTitle(ctxTrip)})${card ? `, card ${card.id} "${String(card.name || "").slice(0, 120)}"` : ""}.]\n`;
    }
    let r;
    try {
      r = await chargedAgent(user, media, { user, trips, allowCreate: true, autoCards: false, lang, media, sessionKey: key, text: ctxLine + text, appChat: true });
    } catch (err) {
      log("app-chat:", err.message);
      return fail(502, "AI_ERROR");
    }
    // o histórico guarda o que a pessoa escreveu, sem a linha de contexto
    const sess = w.sessions[key];
    if (sess && Array.isArray(sess.history) && ctxLine) {
      const last = [...sess.history].reverse().find(h => h.role === "user");
      if (last && String(last.text || "").startsWith(ctxLine)) last.text = String(last.text).slice(ctxLine.length);
    }
    save();
    let reply = String(r.reply || "");
    const confirm = /\[\[CONFIRM\]\]/.test(reply);
    reply = reply.replace(/\s*\[\[CONFIRM\]\]\s*/g, "\n").trim();
    if (sess && Array.isArray(sess.history)) { const lastM = sess.history[sess.history.length - 1]; if (lastM && lastM.role === "model") lastM.text = reply; }
    return send(200, {
      ok: true, status: r.status, reply, confirm, charged: r.charged || 0, free: Boolean(r.free),
      changed: r.changed || [], files: appChatFiles(r.files),
      billingUrl: r.status === "paywall" ? "/?billing=1" : "", ...appChatBalance(user)
    });
  }

  async function handle(req, res, pathname) {
    const send = (status, data) => (ctx.sendJson(res, status, data), true);
    const fail = (status, code, extra = {}) => send(status, { ok: false, code, error: code, ...extra });

    if (pathname === "/api/webhooks/evolution" || pathname.startsWith("/api/webhooks/evolution/")) {
      if (req.method !== "POST") return fail(405, "METHOD_NOT_ALLOWED");
      let body;
      try { body = await ctx.readBody(req); } catch { return fail(400, "INVALID_BODY"); }
      if (!cfg().globalKey && !cfg().webhookSecret) return fail(503, "WA_NOT_CONFIGURED");
      if (!webhookAuthorized(req, body)) return fail(401, "UNAUTHORIZED");
      send(200, { ok: true });
      const p = processEvent(body, pathname).catch(err => log("webhook:", err.message)).finally(() => pending.delete(p));
      pending.add(p);
      return true;
    }

    const isAdmin = pathname.startsWith("/api/admin/whatsapp");
    if (!pathname.startsWith("/api/whatsapp/") && !isAdmin) return false;
    const auth = ctx.getAuthUser(req);
    if (!auth) return fail(401, "UNAUTHENTICATED");
    const user = auth.user;
    const w = store();
    const c = cfg();

    if (isAdmin) {
      if (!ctx.isSuperAdminEmail(user.email)) return fail(403, "SUPER_ADMIN_ONLY");
      if (pathname !== "/api/admin/whatsapp/master") return false;
      let inst = w.instances[c.master];
      if (req.method === "GET") {
        if (inst) { await refreshInstance(inst); save(); }
        return send(200, { ok: true, configured: configured(), instance: instanceView(inst) });
      }
      if (req.method === "POST") {
        if (!configured()) return fail(503, "WA_NOT_CONFIGURED");
        if (!inst) inst = w.instances[c.master] = { name: c.master, kind: "master", tripId: "", ownerId: user.id, status: "close", qr: "", phone: "", settings: {}, createdAt: now() };
        try { await evoCreate(c.master, req); await refreshInstance(inst); } catch (err) { save(); return fail(502, "EVOLUTION_ERROR", { detail: String(err.message).slice(0, 200) }); }
        save();
        if (ctx.auditLog) ctx.auditLog("whatsapp.master_connect", { userId: user.id, email: user.email });
        return send(200, { ok: true, instance: instanceView(inst) });
      }
      if (req.method === "DELETE") {
        if (inst && configured()) { try { await evo("DELETE", `/instance/logout/${encodeURIComponent(c.master)}`); } catch (err) { log("logout master:", err.message); } }
        if (inst) { inst.status = "close"; inst.qr = ""; inst.phone = ""; }
        save();
        return send(200, { ok: true, instance: instanceView(inst) });
      }
      return fail(405, "METHOD_NOT_ALLOWED");
    }

    if (pathname === "/api/whatsapp/app-chat") return appChat(req, user, send, fail);

    if (pathname === "/api/whatsapp/status" && req.method === "GET") return send(200, statusView(user));

    if (pathname === "/api/whatsapp/request-otp" && req.method === "POST") {
      const body = await ctx.readBody(req);
      if (!configured()) return fail(503, "WA_NOT_CONFIGURED");
      const n = Phone.normalizeE164(body.phone || body.number || "", body.dial || body.country || "");
      if (!n.ok) return fail(400, "INVALID_PHONE");
      // v153: anti "OTP bombing" — 60 s entre reenvios; 3/h e 5/dia por conta; 3/10 min e 5/dia por número; 10/dia por IP.
      const prevOtp = w.links[user.id] && w.links[user.id].otp;
      if (prevOtp && prevOtp.sentAt && now() - prevOtp.sentAt < OTP_RESEND_MS) {
        return fail(429, "RATE_LIMIT", { retryAfterSec: Math.ceil((OTP_RESEND_MS - (now() - prevOtp.sentAt)) / 1000) });
      }
      const ip = ctx.getClientIp ? String(ctx.getClientIp(req) || "") : "";
      const DAY = 24 * 60 * 60 * 1000;
      const checks = [
        [`wa_otp_u:${user.id}`, 3, 60 * 60 * 1000], [`wa_otp_ud:${user.id}`, 5, DAY],
        [`wa_otp_p:${n.digits}`, 3, 10 * 60 * 1000], [`wa_otp_pd:${n.digits}`, 5, DAY],
        ...(ip ? [[`wa_otp_ip:${ip}`, 10, DAY]] : [])
      ];
      for (const [k, max, win] of checks) {
        const rl = ctx.checkRateLimit(k, max, win);
        if (!rl.allowed) return fail(429, "RATE_LIMIT", { retryAfterSec: rl.retryAfterSec || 60 });
      }
      const other = Object.values(w.links).find(l => l && l.verified && l.userId !== user.id && Phone.samePhone(l.digits, n.digits));
      if (other) return fail(409, "PHONE_IN_USE");
      const masterInst = w.instances[c.master];
      if (masterInst && masterInst.phone && Phone.samePhone(masterInst.phone, n.digits)) return fail(409, "SAME_AS_MASTER");
      const lang = normLang(ctx.resolveRequestLang ? ctx.resolveRequestLang(req, body, user) : body.lang) || Phone.langForPhone(n.digits);
      const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
      const link = w.links[user.id] || (w.links[user.id] = { userId: user.id, digits: "", verified: false, createdAt: now() });
      link.otp = { digits: n.digits, hash: sha256(`${user.id}:${n.digits}:${code}`), expiresAt: now() + OTP_TTL_MS, attempts: 0, sentAt: now(), lang };
      try {
        await sendText(c.master, n.digits, msg(lang, "otp", { code }));
      } catch (err) {
        delete link.otp;
        save();
        return fail(502, "SEND_FAILED", { detail: String(err.message).slice(0, 160) });
      }
      save();
      if (ctx.auditLog) ctx.auditLog("whatsapp.otp_sent", { userId: user.id, email: user.email, detail: Phone.maskPhone(n.e164) });
      return send(200, { ok: true, e164: n.e164, expiresAt: link.otp.expiresAt });
    }

    if (pathname === "/api/whatsapp/verify-otp" && req.method === "POST") {
      const body = await ctx.readBody(req);
      const link = w.links[user.id];
      const otp = link && link.otp;
      if (!otp) return fail(400, "OTP_NONE");
      if (otp.expiresAt <= now()) { delete link.otp; save(); return fail(410, "OTP_EXPIRED"); }
      if (otp.attempts >= OTP_MAX_ATTEMPTS) return fail(429, "OTP_LOCKED");
      const code = String(body.code || "").replace(/\D/g, "");
      otp.attempts += 1;
      if (code.length !== 6 || !safeEqual(sha256(`${user.id}:${otp.digits}:${code}`), otp.hash)) {
        save();
        return fail(400, otp.attempts >= OTP_MAX_ATTEMPTS ? "OTP_LOCKED" : "OTP_INVALID", { attemptsLeft: Math.max(0, OTP_MAX_ATTEMPTS - otp.attempts) });
      }
      const other = Object.values(w.links).find(l => l && l.verified && l.userId !== user.id && Phone.samePhone(l.digits, otp.digits));
      if (other) { delete link.otp; save(); return fail(409, "PHONE_IN_USE"); }
      link.digits = otp.digits;
      link.lang = otp.lang;
      link.verified = true;
      link.verifiedAt = now();
      link.welcomedAt = now();
      delete link.otp;
      save();
      if (ctx.auditLog) ctx.auditLog("whatsapp.linked", { userId: user.id, email: user.email, detail: Phone.maskPhone(link.digits) });
      reply(c.master, link.digits, msg(link.lang, "welcome")).then(() => {});
      return send(200, statusView(user));
    }

    if (pathname === "/api/whatsapp/notify" && req.method === "PUT") {
      const body = await ctx.readBody(req);
      const link = w.links[user.id];
      if (!link || !link.verified) return fail(409, "NOT_LINKED");
      if (body.tz && !validTz(body.tz)) delete body.tz;
      if (Array.isArray(body.projects)) {
        const own = new Set(userTrips(user).map(t => t.id));
        body.projects = body.projects.filter(id => own.has(String(id)));
      }
      applyNotify(link, body);
      save();
      if (ctx.auditLog) ctx.auditLog("whatsapp.notify_settings", { userId: user.id, email: user.email, detail: link.notify.enabled ? "on" : "off" });
      return send(200, statusView(user));
    }

    if (pathname === "/api/whatsapp/link" && req.method === "DELETE") {
      const link = w.links[user.id];
      if (link && link.verified && configured()) reply(c.master, link.digits, msg(link.lang, "unlinked")).then(() => {});
      delete w.links[user.id];
      for (const k of Object.keys(w.sessions)) if (link && k.endsWith(`:${link.digits}`)) delete w.sessions[k];
      save();
      if (ctx.auditLog) ctx.auditLog("whatsapp.unlinked", { userId: user.id, email: user.email });
      return send(200, statusView(user));
    }

    const m = pathname.match(/^\/api\/whatsapp\/instances\/([A-Za-z0-9_-]{1,80})(\/settings)?$/);
    if (m) {
      const trip = ctx.getDb().trips[m[1]];
      if (!trip || trip.deletedAt) return fail(404, "NOT_FOUND");
      const access = ctx.getTripAccess(trip, user);
      if (access !== "owner") return fail(403, "NOT_OWNER");
      const name = projectInstanceName(trip.id);
      let inst = w.instances[name];

      if (m[2] && req.method === "PUT") {
        if (!inst) return fail(404, "NOT_FOUND");
        const body = await ctx.readBody(req);
        const phones = [];
        for (const raw of (Array.isArray(body.allowedPhones) ? body.allowedPhones : []).slice(0, 50)) {
          const n = Phone.normalizeE164(raw, body.dial || "");
          if (!n.ok) return fail(400, "INVALID_PHONE", { phone: String(raw).slice(0, 30) });
          if (!phones.includes(n.digits)) phones.push(n.digits);
        }
        inst.settings = { aiReplies: Boolean(body.aiReplies), autoCards: Boolean(body.autoCards), allowedPhones: phones };
        inst.updatedAt = now();
        save();
        return send(200, { ok: true, instance: instanceView(inst) });
      }
      if (m[2]) return fail(405, "METHOD_NOT_ALLOWED");

      if (req.method === "GET") {
        if (inst) { await refreshInstance(inst); save(); }
        return send(200, { ok: true, configured: configured(), chipEnabled: billing().hasFeature(user, "whatsappChip"), instance: instanceView(inst) });
      }
      if (req.method === "POST") {
        if (!billing().hasFeature(user, "whatsappChip")) {
          const pw = billing().featurePaywall("whatsappChip");
          return send(pw.status, pw.body);
        }
        if (!configured()) return fail(503, "WA_NOT_CONFIGURED");
        if (!inst) {
          inst = w.instances[name] = {
            name, kind: "project", tripId: trip.id, ownerId: user.id, status: "close", qr: "", phone: "",
            settings: { aiReplies: true, autoCards: true, allowedPhones: [] }, createdAt: now()
          };
        }
        try { await evoCreate(name, req); await refreshInstance(inst); } catch (err) { save(); return fail(502, "EVOLUTION_ERROR", { detail: String(err.message).slice(0, 200) }); }
        save();
        if (ctx.auditLog) ctx.auditLog("whatsapp.chip_connect", { userId: user.id, email: user.email, detail: trip.id });
        return send(200, { ok: true, instance: instanceView(inst) });
      }
      if (req.method === "DELETE") {
        if (inst && configured()) {
          try { await evo("DELETE", `/instance/logout/${encodeURIComponent(name)}`); } catch (err) { log("logout:", err.message); }
          try { await evo("DELETE", `/instance/delete/${encodeURIComponent(name)}`); } catch (err) { log("delete:", err.message); }
        }
        delete w.instances[name];
        save();
        if (ctx.auditLog) ctx.auditLog("whatsapp.chip_removed", { userId: user.id, email: user.email, detail: trip.id });
        return send(200, { ok: true, instance: null });
      }
      return fail(405, "METHOD_NOT_ALLOWED");
    }
    return false;
  }

  /* v219 (A-16): arquivos da triagem esquecidos no disco (pacote já encerrado ou
     perdido) saem depois de maxAgeMs; os de pacotes ainda abertos ficam. */
  function sweepSpool(maxAgeMs = 3 * 3600 * 1000) {
    let names = [];
    try { names = fs.readdirSync(SPOOL_DIR); } catch { return 0; }
    const live = new Set();
    for (const p of Object.values(store().triage || {})) for (const it of (p && p.items) || []) if (it && it.file) live.add(String(it.file));
    let removed = 0;
    const t = now();
    for (const name of names) {
      if (live.has(name)) continue;
      try {
        const st = fs.statSync(path.join(SPOOL_DIR, name));
        if (st.isFile() && t - st.mtimeMs > maxAgeMs) { fs.unlinkSync(path.join(SPOOL_DIR, name)); removed++; }
      } catch {}
    }
    return removed;
  }

  return {
    handle, processEvent, handleIncoming, statusView, createCard, projectSummary, searchCards, notifyTick, exportFile, buildDigest, peopleFilter, adminNotify, nextBoarding,
    whenIdle: () => Promise.all([...pending]), store, msg, webhookAuthorized, sweepSpool
  };
}

module.exports = { install, MSG, NOTIFY, normLang, LANGS, isConfirmationText, RESTRICTED_TOOLS };
