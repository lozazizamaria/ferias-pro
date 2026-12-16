"use strict";
/* ============================================================================
   Ziza — Triagem do WhatsApp (v188)
   Tudo o que chega (texto, áudio, foto, PDF...) entra num "pacote". A cada
   rajada de mensagens o Ziza responde UMA vez: o que recebeu, o que já está no
   pacote e as opções numeradas. Nada é criado antes de o usuário escolher.
   O pacote fica gravado no banco (sobrevive a reinícios) e os arquivos ficam
   no disco até a ação terminar. Este módulo só guarda estado e monta textos;
   quem executa as ações é o whatsapp.js.
   ============================================================================ */

const TTL_MS = 12 * 60 * 60 * 1000;
const MAX_ITEMS = 30;
const LANGS = ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"];
const LIST_MAX = 9;

/** Palavras que pedem as opções de novo ("pronto", "terminei"...). */
const READY_RE = /^\s*(pronto|pronta|pode seguir|pode ir|terminei|fim|acabei|pode processar|opções|opcoes|menu|done|ready|that's all|options|listo|terminé|opciones|c'est tout|fini|options|fertig|optionen|finito|ho finito|opzioni|完成|好了|完了|选项)\s*[.!]*\s*$/i;
const CANCEL_RE = /^\s*(cancelar|descartar|cancel|discard|anular|descartar todo|annuler|annulla|scarta|abbrechen|verwerfen|取消|丢弃)\s*[.!]*\s*$/i;

const T = {
  "pt-BR": {
    received: "Recebi {what}.",
    packTotal: "No pacote até agora: {what}.",
    question: "O que você quer fazer?",
    answerHint: "Responda só com o número.",
    waitAck: "Combinado, pode enviar o restante. A cada envio eu confirmo o que recebi e mostro as opções de novo.",
    processing: "Processando {what}. Isso pode levar alguns segundos.",
    pickProject: "Em qual projeto?",
    pickCard: "Em qual cartão?",
    pickAta: "Onde salvar a ata?",
    newCard: "Em um cartão novo",
    searchHint: "Ou escreva parte do nome do cartão para buscar.",
    back: "Voltar às opções",
    pickCardNone: "Não encontrei cartões com esse nome. Escreva outra parte do nome, ou responda 0 para voltar às opções.",
    pickMain: "Qual cartão fica como principal? Os outros serão arquivados dentro dele.",
    writeAsk: "Escreva o que você quer que eu faça com essas informações.",
    cancelled: "Certo, descartei essas informações.",
    invalid: "Não entendi. Responda com um dos números da lista.",
    nothingPending: "Não há nada pendente agora. Envie textos, áudios, fotos ou arquivos e eu pergunto o que fazer com eles.",
    stillPending: "Você ainda tem informações aguardando: {what}. Responda *opções* para ver o que fazer com elas.",
    aiFailed: "Não consegui processar agora. Suas informações continuam guardadas: responda o número da opção para tentar de novo.",
    downloadFailed: "Não consegui baixar {n} arquivo(s). Se puder, envie de novo.",
    cardCreated: "Cartão criado:",
    cardsCreated: "Cartões criados:",
    ataSaved: "Ata salva no cartão:",
    attached: "Adicionado ao cartão:",
    linked: "Cartão novo vinculado a",
    unified: "Cartões unificados em:",
    unifyUndo: "Para desfazer, abra o cartão no app e use Unificar.",
    project: "Projeto",
    files: "Anexos",
    checklist: "Checklist",
    unread: "Itens que não consegui ler (anexados mesmo assim): {n}",
    contentTitle: "Conteúdo recebido pelo WhatsApp",
    unreadable: "(não foi possível ler este item)",
    kinds: { text: ["mensagem", "mensagens"], audio: ["áudio", "áudios"], image: ["imagem", "imagens"], document: ["arquivo", "arquivos"] },
    attachedOnly: "(arquivo anexado ao cartão; o conteúdo dele não é lido automaticamente)",
    ataHeads: { participants: "Participantes", summary: "Resumo", topics: "Assuntos tratados", decisions: "Decisões", actions: "Ações", questions: "Questões em aberto", owner: "Responsável", due: "Prazo", original: "Conteúdo original" },
    blockLabels: { text: "Mensagem", audio: "Áudio", image: "Imagem", document: "Arquivo" },
    labels: {
      wait: "Aguardar, ainda vou enviar mais",
      ata: "Criar uma ata com este conteúdo",
      create: "Criar um cartão novo com tudo",
      attach: "Adicionar a um cartão existente",
      link: "Criar um cartão novo vinculado a outro",
      split: "Dividir em vários cartões",
      summary: "Só resumir aqui, sem salvar",
      unify: "Unificar cartões vinculados",
      write: "Escrever o que eu quero",
      cancel: "Descartar tudo"
    }
  },
  "en-US": {
    received: "I received {what}.",
    packTotal: "In this batch so far: {what}.",
    question: "What do you want to do?",
    answerHint: "Reply with the number only.",
    waitAck: "Sure, send the rest. After each message I will confirm what I received and show the options again.",
    processing: "Processing {what}. This may take a few seconds.",
    pickProject: "Which project?",
    pickCard: "Which card?",
    pickAta: "Where should I save the minutes?",
    newCard: "In a new card",
    searchHint: "Or type part of the card name to search.",
    back: "Back to the options",
    pickCardNone: "I found no cards with that name. Type another part of the name, or reply 0 to go back to the options.",
    pickMain: "Which card stays as the main one? The others will be archived into it.",
    writeAsk: "Write what you want me to do with this information.",
    cancelled: "Okay, I discarded this information.",
    invalid: "I didn't understand. Reply with one of the numbers in the list.",
    nothingPending: "There is nothing pending now. Send texts, audios, photos or files and I will ask what to do with them.",
    stillPending: "You still have information waiting: {what}. Reply *options* to see what to do with it.",
    aiFailed: "I couldn't process it right now. Your information is still saved: reply with the option number to try again.",
    downloadFailed: "I couldn't download {n} file(s). Please send them again if you can.",
    cardCreated: "Card created:",
    cardsCreated: "Cards created:",
    ataSaved: "Minutes saved on the card:",
    attached: "Added to the card:",
    linked: "New card linked to",
    unified: "Cards merged into:",
    unifyUndo: "To undo, open the card in the app and use Merge.",
    project: "Project",
    files: "Attachments",
    checklist: "Checklist",
    unread: "Items I couldn't read (attached anyway): {n}",
    contentTitle: "Content received on WhatsApp",
    unreadable: "(this item could not be read)",
    kinds: { text: ["message", "messages"], audio: ["audio", "audios"], image: ["image", "images"], document: ["file", "files"] },
    attachedOnly: "(file attached to the card; its content is not read automatically)",
    ataHeads: { participants: "Participants", summary: "Summary", topics: "Topics discussed", decisions: "Decisions", actions: "Action items", questions: "Open questions", owner: "Owner", due: "Due", original: "Original content" },
    blockLabels: { text: "Message", audio: "Audio", image: "Image", document: "File" },
    labels: {
      wait: "Wait, I'm still sending more",
      ata: "Create minutes with this content",
      create: "Create one new card with everything",
      attach: "Add to an existing card",
      link: "Create a new card linked to another",
      split: "Split into several cards",
      summary: "Just summarize here, without saving",
      unify: "Merge linked cards",
      write: "Write what I want",
      cancel: "Discard everything"
    }
  },
  es: {
    received: "Recibí {what}.",
    packTotal: "En el paquete hasta ahora: {what}.",
    question: "¿Qué quieres hacer?",
    answerHint: "Responde solo con el número.",
    waitAck: "De acuerdo, envía el resto. Tras cada envío confirmaré lo que recibí y te mostraré las opciones de nuevo.",
    processing: "Procesando {what}. Puede tardar unos segundos.",
    pickProject: "¿En qué proyecto?",
    pickCard: "¿En qué tarjeta?",
    pickAta: "¿Dónde guardo el acta?",
    newCard: "En una tarjeta nueva",
    searchHint: "O escribe parte del nombre de la tarjeta para buscar.",
    back: "Volver a las opciones",
    pickCardNone: "No encontré tarjetas con ese nombre. Escribe otra parte del nombre, o responde 0 para volver a las opciones.",
    pickMain: "¿Qué tarjeta queda como principal? Las demás se archivarán dentro de ella.",
    writeAsk: "Escribe lo que quieres que haga con esta información.",
    cancelled: "Listo, descarté esta información.",
    invalid: "No entendí. Responde con uno de los números de la lista.",
    nothingPending: "No hay nada pendiente ahora. Envía textos, audios, fotos o archivos y te pregunto qué hacer con ellos.",
    stillPending: "Todavía tienes información esperando: {what}. Responde *opciones* para ver qué hacer con ella.",
    aiFailed: "No pude procesarlo ahora. Tu información sigue guardada: responde con el número de la opción para intentarlo de nuevo.",
    downloadFailed: "No pude descargar {n} archivo(s). Si puedes, envíalos de nuevo.",
    cardCreated: "Tarjeta creada:",
    cardsCreated: "Tarjetas creadas:",
    ataSaved: "Acta guardada en la tarjeta:",
    attached: "Añadido a la tarjeta:",
    linked: "Tarjeta nueva vinculada a",
    unified: "Tarjetas unificadas en:",
    unifyUndo: "Para deshacer, abre la tarjeta en la app y usa Unificar.",
    project: "Proyecto",
    files: "Adjuntos",
    checklist: "Checklist",
    unread: "Elementos que no pude leer (adjuntados igualmente): {n}",
    contentTitle: "Contenido recibido por WhatsApp",
    unreadable: "(no se pudo leer este elemento)",
    kinds: { text: ["mensaje", "mensajes"], audio: ["audio", "audios"], image: ["imagen", "imágenes"], document: ["archivo", "archivos"] },
    attachedOnly: "(archivo adjuntado a la tarjeta; su contenido no se lee automáticamente)",
    ataHeads: { participants: "Participantes", summary: "Resumen", topics: "Temas tratados", decisions: "Decisiones", actions: "Acciones", questions: "Preguntas abiertas", owner: "Responsable", due: "Plazo", original: "Contenido original" },
    blockLabels: { text: "Mensaje", audio: "Audio", image: "Imagen", document: "Archivo" },
    labels: {
      wait: "Esperar, todavía voy a enviar más",
      ata: "Crear un acta con este contenido",
      create: "Crear una tarjeta nueva con todo",
      attach: "Añadir a una tarjeta existente",
      link: "Crear una tarjeta nueva vinculada a otra",
      split: "Dividir en varias tarjetas",
      summary: "Solo resumir aquí, sin guardar",
      unify: "Unificar tarjetas vinculadas",
      write: "Escribir lo que quiero",
      cancel: "Descartar todo"
    }
  },
  fr: {
    received: "J'ai reçu {what}.",
    packTotal: "Dans le lot jusqu'ici : {what}.",
    question: "Que voulez-vous faire ?",
    answerHint: "Répondez seulement avec le numéro.",
    waitAck: "D'accord, envoyez le reste. Après chaque envoi, je confirme ce que j'ai reçu et je montre de nouveau les options.",
    processing: "Traitement de {what}. Cela peut prendre quelques secondes.",
    pickProject: "Dans quel projet ?",
    pickCard: "Dans quelle carte ?",
    pickAta: "Où enregistrer le procès-verbal ?",
    newCard: "Dans une nouvelle carte",
    searchHint: "Ou écrivez une partie du nom de la carte pour la chercher.",
    back: "Revenir aux options",
    pickCardNone: "Aucune carte trouvée avec ce nom. Écrivez une autre partie du nom, ou répondez 0 pour revenir aux options.",
    pickMain: "Quelle carte reste la principale ? Les autres y seront archivées.",
    writeAsk: "Écrivez ce que vous voulez que je fasse avec ces informations.",
    cancelled: "D'accord, j'ai supprimé ces informations.",
    invalid: "Je n'ai pas compris. Répondez avec un des numéros de la liste.",
    nothingPending: "Rien n'est en attente. Envoyez des textes, audios, photos ou fichiers et je vous demanderai quoi en faire.",
    stillPending: "Des informations sont toujours en attente : {what}. Répondez *options* pour voir quoi en faire.",
    aiFailed: "Je n'ai pas pu le traiter maintenant. Vos informations sont toujours gardées : répondez avec le numéro de l'option pour réessayer.",
    downloadFailed: "Je n'ai pas pu télécharger {n} fichier(s). Renvoyez-les si possible.",
    cardCreated: "Carte créée :",
    cardsCreated: "Cartes créées :",
    ataSaved: "Procès-verbal enregistré dans la carte :",
    attached: "Ajouté à la carte :",
    linked: "Nouvelle carte liée à",
    unified: "Cartes fusionnées dans :",
    unifyUndo: "Pour annuler, ouvrez la carte dans l'app et utilisez Fusionner.",
    project: "Projet",
    files: "Pièces jointes",
    checklist: "Checklist",
    unread: "Éléments que je n'ai pas pu lire (joints quand même) : {n}",
    contentTitle: "Contenu reçu sur WhatsApp",
    unreadable: "(cet élément n'a pas pu être lu)",
    kinds: { text: ["message", "messages"], audio: ["audio", "audios"], image: ["image", "images"], document: ["fichier", "fichiers"] },
    attachedOnly: "(fichier joint à la carte ; son contenu n’est pas lu automatiquement)",
    ataHeads: { participants: "Participants", summary: "Résumé", topics: "Sujets abordés", decisions: "Décisions", actions: "Actions", questions: "Questions ouvertes", owner: "Responsable", due: "Échéance", original: "Contenu original" },
    blockLabels: { text: "Message", audio: "Audio", image: "Image", document: "Fichier" },
    labels: {
      wait: "Attendre, je vais encore envoyer",
      ata: "Créer un procès-verbal avec ce contenu",
      create: "Créer une nouvelle carte avec tout",
      attach: "Ajouter à une carte existante",
      link: "Créer une nouvelle carte liée à une autre",
      split: "Diviser en plusieurs cartes",
      summary: "Seulement résumer ici, sans enregistrer",
      unify: "Fusionner les cartes liées",
      write: "Écrire ce que je veux",
      cancel: "Tout supprimer"
    }
  },
  it: {
    received: "Ho ricevuto {what}.",
    packTotal: "Nel pacchetto finora: {what}.",
    question: "Cosa vuoi fare?",
    answerHint: "Rispondi solo con il numero.",
    waitAck: "Va bene, invia il resto. Dopo ogni invio confermo cosa ho ricevuto e ti mostro di nuovo le opzioni.",
    processing: "Elaborazione di {what}. Potrebbe richiedere qualche secondo.",
    pickProject: "In quale progetto?",
    pickCard: "In quale scheda?",
    pickAta: "Dove salvo il verbale?",
    newCard: "In una nuova scheda",
    searchHint: "Oppure scrivi parte del nome della scheda per cercarla.",
    back: "Torna alle opzioni",
    pickCardNone: "Non ho trovato schede con quel nome. Scrivi un'altra parte del nome, o rispondi 0 per tornare alle opzioni.",
    pickMain: "Quale scheda resta come principale? Le altre verranno archiviate al suo interno.",
    writeAsk: "Scrivi cosa vuoi che faccia con queste informazioni.",
    cancelled: "Ok, ho scartato queste informazioni.",
    invalid: "Non ho capito. Rispondi con uno dei numeri della lista.",
    nothingPending: "Non c'è niente in sospeso. Invia testi, audio, foto o file e ti chiederò cosa farne.",
    stillPending: "Hai ancora informazioni in attesa: {what}. Rispondi *opzioni* per vedere cosa farne.",
    aiFailed: "Non sono riuscito a elaborarlo ora. Le tue informazioni sono ancora salvate: rispondi con il numero dell'opzione per riprovare.",
    downloadFailed: "Non sono riuscito a scaricare {n} file. Se puoi, inviali di nuovo.",
    cardCreated: "Scheda creata:",
    cardsCreated: "Schede create:",
    ataSaved: "Verbale salvato nella scheda:",
    attached: "Aggiunto alla scheda:",
    linked: "Nuova scheda collegata a",
    unified: "Schede unite in:",
    unifyUndo: "Per annullare, apri la scheda nell'app e usa Unisci.",
    project: "Progetto",
    files: "Allegati",
    checklist: "Checklist",
    unread: "Elementi che non ho potuto leggere (allegati comunque): {n}",
    contentTitle: "Contenuto ricevuto su WhatsApp",
    unreadable: "(impossibile leggere questo elemento)",
    kinds: { text: ["messaggio", "messaggi"], audio: ["audio", "audio"], image: ["immagine", "immagini"], document: ["file", "file"] },
    attachedOnly: "(file allegato alla scheda; il suo contenuto non viene letto automaticamente)",
    ataHeads: { participants: "Partecipanti", summary: "Riepilogo", topics: "Argomenti trattati", decisions: "Decisioni", actions: "Azioni", questions: "Questioni aperte", owner: "Responsabile", due: "Scadenza", original: "Contenuto originale" },
    blockLabels: { text: "Messaggio", audio: "Audio", image: "Immagine", document: "File" },
    labels: {
      wait: "Aspetta, devo ancora inviare altro",
      ata: "Creare un verbale con questo contenuto",
      create: "Creare una nuova scheda con tutto",
      attach: "Aggiungere a una scheda esistente",
      link: "Creare una nuova scheda collegata a un'altra",
      split: "Dividere in più schede",
      summary: "Solo riassumere qui, senza salvare",
      unify: "Unire le schede collegate",
      write: "Scrivere cosa voglio",
      cancel: "Scarta tutto"
    }
  },
  de: {
    received: "Ich habe {what} erhalten.",
    packTotal: "Bisher im Paket: {what}.",
    question: "Was möchtest du tun?",
    answerHint: "Antworte nur mit der Nummer.",
    waitAck: "Alles klar, schick den Rest. Nach jeder Nachricht bestätige ich, was angekommen ist, und zeige die Optionen erneut.",
    processing: "Verarbeite {what}. Das kann einige Sekunden dauern.",
    pickProject: "In welchem Projekt?",
    pickCard: "In welcher Karte?",
    pickAta: "Wo soll ich das Protokoll speichern?",
    newCard: "In einer neuen Karte",
    searchHint: "Oder schreib einen Teil des Kartennamens, um zu suchen.",
    back: "Zurück zu den Optionen",
    pickCardNone: "Ich habe keine Karte mit diesem Namen gefunden. Schreib einen anderen Teil des Namens oder antworte 0, um zu den Optionen zurückzukehren.",
    pickMain: "Welche Karte bleibt die Hauptkarte? Die anderen werden darin archiviert.",
    writeAsk: "Schreib, was ich mit diesen Informationen tun soll.",
    cancelled: "Okay, ich habe diese Informationen verworfen.",
    invalid: "Ich habe dich nicht verstanden. Antworte mit einer Nummer aus der Liste.",
    nothingPending: "Gerade ist nichts offen. Schick Texte, Audios, Fotos oder Dateien, und ich frage dich, was ich damit tun soll.",
    stillPending: "Es warten noch Informationen: {what}. Antworte *Optionen*, um zu sehen, was damit passieren soll.",
    aiFailed: "Ich konnte es gerade nicht verarbeiten. Deine Informationen sind weiterhin gespeichert: antworte mit der Nummer der Option, um es erneut zu versuchen.",
    downloadFailed: "Ich konnte {n} Datei(en) nicht herunterladen. Schick sie bitte erneut, wenn möglich.",
    cardCreated: "Karte erstellt:",
    cardsCreated: "Karten erstellt:",
    ataSaved: "Protokoll in der Karte gespeichert:",
    attached: "Zur Karte hinzugefügt:",
    linked: "Neue Karte verknüpft mit",
    unified: "Karten zusammengeführt in:",
    unifyUndo: "Zum Rückgängigmachen öffne die Karte in der App und nutze Zusammenführen.",
    project: "Projekt",
    files: "Anhänge",
    checklist: "Checkliste",
    unread: "Elemente, die ich nicht lesen konnte (trotzdem angehängt): {n}",
    contentTitle: "Über WhatsApp erhaltene Inhalte",
    unreadable: "(dieses Element konnte nicht gelesen werden)",
    kinds: { text: ["Nachricht", "Nachrichten"], audio: ["Audio", "Audios"], image: ["Bild", "Bilder"], document: ["Datei", "Dateien"] },
    attachedOnly: "(Datei an die Karte angehängt; ihr Inhalt wird nicht automatisch gelesen)",
    ataHeads: { participants: "Teilnehmende", summary: "Zusammenfassung", topics: "Besprochene Themen", decisions: "Entscheidungen", actions: "Maßnahmen", questions: "Offene Fragen", owner: "Verantwortlich", due: "Frist", original: "Originalinhalt" },
    blockLabels: { text: "Nachricht", audio: "Audio", image: "Bild", document: "Datei" },
    labels: {
      wait: "Warten, ich schicke noch mehr",
      ata: "Protokoll mit diesem Inhalt erstellen",
      create: "Eine neue Karte mit allem erstellen",
      attach: "Zu einer vorhandenen Karte hinzufügen",
      link: "Neue Karte erstellen, mit einer anderen verknüpft",
      split: "In mehrere Karten aufteilen",
      summary: "Nur hier zusammenfassen, ohne zu speichern",
      unify: "Verknüpfte Karten zusammenführen",
      write: "Ich schreibe, was ich will",
      cancel: "Alles verwerfen"
    }
  },
  "zh-CN": {
    received: "已收到 {what}。",
    packTotal: "目前本批共有：{what}。",
    question: "您想怎么处理？",
    answerHint: "只需回复编号。",
    waitAck: "好的，请继续发送。每次发送后我都会确认收到的内容，并再次显示选项。",
    processing: "正在处理 {what}，可能需要几秒钟。",
    pickProject: "放在哪个项目？",
    pickCard: "放在哪张卡片？",
    pickAta: "会议纪要保存到哪里？",
    newCard: "新建一张卡片",
    searchHint: "也可以输入卡片名称的一部分来搜索。",
    back: "返回选项",
    pickCardNone: "没有找到该名称的卡片。请输入名称的其他部分，或回复 0 返回选项。",
    pickMain: "保留哪张卡片作为主卡片？其他卡片会归档到其中。",
    writeAsk: "请写下您希望我如何处理这些信息。",
    cancelled: "好的，已丢弃这些信息。",
    invalid: "没有理解。请回复列表中的编号。",
    nothingPending: "目前没有待处理的内容。发送文字、语音、照片或文件后，我会询问您如何处理。",
    stillPending: "还有待处理的信息：{what}。回复 *选项* 查看处理方式。",
    aiFailed: "暂时无法处理。您的信息仍已保存：回复选项编号即可重试。",
    downloadFailed: "有 {n} 个文件无法下载。如可以，请重新发送。",
    cardCreated: "已创建卡片：",
    cardsCreated: "已创建卡片：",
    ataSaved: "会议纪要已保存到卡片：",
    attached: "已添加到卡片：",
    linked: "新卡片已关联到",
    unified: "卡片已合并到：",
    unifyUndo: "如需撤销，请在应用中打开该卡片并使用合并功能。",
    project: "项目",
    files: "附件",
    checklist: "清单",
    unread: "无法读取的项目（仍已附加）：{n}",
    contentTitle: "通过 WhatsApp 收到的内容",
    unreadable: "（无法读取此项目）",
    kinds: { text: ["条消息", "条消息"], audio: ["条语音", "条语音"], image: ["张图片", "张图片"], document: ["个文件", "个文件"] },
    attachedOnly: "（文件已附加到卡片；不会自动读取其内容）",
    ataHeads: { participants: "参与者", summary: "摘要", topics: "讨论事项", decisions: "决定", actions: "行动项", questions: "待解决问题", owner: "负责人", due: "截止日期", original: "原始内容" },
    blockLabels: { text: "消息", audio: "语音", image: "图片", document: "文件" },
    labels: {
      wait: "等待，我还会发送更多",
      ata: "用这些内容创建会议纪要",
      create: "用全部内容新建一张卡片",
      attach: "添加到现有卡片",
      link: "新建一张关联到其他卡片的卡片",
      split: "拆分为多张卡片",
      summary: "只在这里总结，不保存",
      unify: "合并已关联的卡片",
      write: "我来写需求",
      cancel: "全部丢弃"
    }
  }
};

function normLang(lang) {
  const s = String(lang || "").trim();
  if (LANGS.includes(s)) return s;
  const base = s.split(/[-_]/)[0].toLowerCase();
  if (base === "pt") return "pt-BR";
  if (base === "en") return "en-US";
  if (base === "zh") return "zh-CN";
  return LANGS.includes(base) ? base : "en-US";
}
function tr(lang) {
  return T[normLang(lang)] || T["en-US"];
}
function fill(s, vars = {}) {
  return String(s || "").replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined ? m : String(vars[k])));
}
function mmss(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
const kindOf = it => (["audio", "image", "document"].includes(it && it.kind) ? it.kind : "text");

/** "*2 áudios* (1:40) · *1 mensagem*" */
function describeItems(lang, items) {
  const t = tr(lang);
  const zh = normLang(lang) === "zh-CN";
  const out = [];
  for (const k of ["audio", "text", "image", "document"]) {
    const list = (items || []).filter(i => kindOf(i) === k);
    if (!list.length) continue;
    const word = t.kinds[k][list.length === 1 ? 0 : 1];
    let part = `*${list.length}${zh ? "" : " "}${word}*`;
    if (k === "audio") {
      const sec = list.reduce((s, i) => s + (Number(i.seconds) || 0), 0);
      if (sec > 0) part += ` (${mmss(sec)})`;
    }
    out.push(part);
  }
  return out.join(" · ");
}

/** Opções do menu. A numeração começa em 1; "Descartar tudo" é sempre o 0. */
function menuOptions(lang, ctx = {}) {
  const L = tr(lang).labels;
  const keys = ["wait", "ata", "create", "attach", "link", "split", "summary"];
  if (ctx.hasLinks) keys.push("unify");
  keys.push("write");
  const opts = keys.map((key, i) => ({ key, label: L[key], n: i + 1 }));
  opts.push({ key: "cancel", label: L.cancel, n: 0 });
  return opts;
}

function renderMenu(lang, options) {
  const t = tr(lang);
  const main = options.filter(o => o.n > 0).map(o => `*${o.n}.* ${o.label}`);
  const zero = options.find(o => o.n === 0);
  return `*${t.question}* ${t.answerHint}\n${main.join("\n")}${zero ? `\n*0.* ${zero.label}` : ""}`;
}

/** Mensagem única de cada rajada: o que chegou agora, o total do pacote e as opções. */
function renderStatus(lang, { newItems = [], allItems = [], options = [] } = {}) {
  const t = tr(lang);
  const lines = [];
  if (newItems.length) lines.push(fill(t.received, { what: describeItems(lang, newItems) }));
  if (allItems.length > newItems.length) lines.push(fill(t.packTotal, { what: describeItems(lang, allItems) }));
  return `${lines.join("\n")}${lines.length ? "\n\n" : ""}${renderMenu(lang, options)}`;
}

/** Lista numerada (projetos ou cartões). `extraFirst` entra como 1 (ex.: "Em um cartão novo"). */
function renderPick(lang, title, rows, { extraFirst = "", search = false } = {}) {
  const t = tr(lang);
  const lines = [`*${title}* ${t.answerHint}`];
  let n = 1;
  if (extraFirst) lines.push(`*${n++}.* ${extraFirst}`);
  for (const r of rows) lines.push(`*${n++}.* *${r.name}*${r.project ? ` (${r.project})` : ""}`);
  lines.push(`*0.* ${t.back}`);
  if (search) lines.push("", `_${t.searchHint}_`);
  return lines.join("\n");
}

/** Ação escolhida pelo número. Retorna a chave (ex.: "ata") ou null. */
function pickAction(options, text) {
  const n = pickNumber(text);
  if (n === null) return null;
  const opt = options.find(o => o.n === n);
  return opt ? opt.key : null;
}
function pickNumber(text) {
  const m = /^\s*\*?(\d{1,2})\*?\s*[.)]?\s*$/.exec(String(text || ""));
  return m ? Number(m[1]) : null;
}

function isReady(text) {
  return READY_RE.test(String(text || ""));
}
function isCancel(text) {
  return CANCEL_RE.test(String(text || ""));
}

const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const STOP = new Set("a o os as de da do das dos e em no na nos nas um uma para por com que se ao the of and to in on for with is are la el los las y en con le les des du et il lo gli di che der die das und mit ist".split(" "));
function words(s) {
  return norm(s).split(/[^a-z0-9一-鿿]+/).filter(w => w.length > 2 && !STOP.has(w));
}

/**
 * Ordena cartões pela relevância para o conteúdo (palavras em comum no título,
 * com peso, e nas notas) e, no empate, pelos mais recentes.
 * cards: [{ name, notes, updatedAt, ... }]
 */
function rankCards(cards, content, limit = LIST_MAX) {
  const want = new Set(words(content));
  const scored = (cards || []).map(c => {
    let score = 0;
    if (want.size) {
      const title = new Set(words(c.name));
      const body = new Set(words(c.notes).slice(0, 400));
      for (const w of want) { if (title.has(w)) score += 3; else if (body.has(w)) score += 1; }
    }
    return { c, score };
  });
  scored.sort((a, b) => b.score - a.score || (Number(b.c.updatedAt) || 0) - (Number(a.c.updatedAt) || 0));
  return scored.slice(0, limit).map(x => x.c);
}

/** Busca por texto digitado (todas as palavras precisam aparecer no nome ou no projeto). */
function searchCards(cards, query, limit = LIST_MAX) {
  const terms = norm(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return (cards || []).filter(c => {
    const hay = norm(`${c.name} ${c.project || ""}`);
    return terms.every(t => hay.includes(t));
  }).sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0)).slice(0, limit);
}

/**
 * Blocos de conteúdo do pacote, na ordem em que chegaram:
 * [{ n, kind, label, body, item }]. Textos e transcrições completos.
 */
function contentBlocks(lang, items) {
  const t = tr(lang);
  const count = { text: 0, audio: 0, image: 0, document: 0 };
  return (items || []).map(it => {
    const k = kindOf(it);
    count[k]++;
    let label = `${t.blockLabels[k]} ${count[k]}`;
    if (k === "audio" && it.seconds) label += ` · ${mmss(it.seconds)}`;
    if ((k === "document" || k === "image") && it.fileName) label += ` · ${it.fileName}`;
    const parts = [];
    if (it.quoted) parts.push(`> ${String(it.quoted).replace(/\n/g, "\n> ")}`);
    if (it.text) parts.push(String(it.text).trim());
    if (k !== "text") parts.push(it.transcript ? String(it.transcript).trim() : (it.readable === false && it.file ? t.attachedOnly : t.unreadable));
    return { kind: k, label, body: parts.filter(Boolean).join("\n"), item: it };
  }).filter(b => b.body).map((b, i) => ({ ...b, n: i + 1 }));
}

/** Texto plano para a IA: "[1] Áudio 1 · 0:42\n<transcrição>" */
function blocksForAi(blocks) {
  return blocks.map(b => `[${b.n}] ${b.label}\n${b.body}`).join("\n\n");
}

/** Seção "Conteúdo recebido pelo WhatsApp" que vai no fim das notas do cartão. */
function contentSection(lang, blocks, stamp) {
  const t = tr(lang);
  if (!blocks.length) return "";
  const head = `${t.contentTitle}${stamp ? ` (${stamp})` : ""}`;
  return `${"─".repeat(24)}\n${head}\n\n${blocks.map(b => `[${b.label}]\n${b.body}`).join("\n\n")}`;
}

/**
 * Pacotes pendentes, gravados dentro de `bag()` (um objeto do banco), por conversa.
 * Estados: menu · pick_project · pick_card · pick_main · write · busy
 * `onDrop(pack)` é chamado quando o pacote é descartado ou expira (limpar arquivos).
 */
function createTriageStore(bag, now = () => Date.now(), onDrop = () => {}) {
  const box = () => {
    const b = bag();
    return b && typeof b === "object" ? b : {};
  };
  function sweep() {
    const b = box();
    for (const [k, p] of Object.entries(b)) {
      if (!p || now() - (p.updatedAt || 0) > TTL_MS) { delete b[k]; try { onDrop(p || {}); } catch {} }
    }
  }
  function get(key) {
    sweep();
    return box()[key] || null;
  }
  function open(key) {
    const p = { key, state: "menu", items: [], options: [], list: [], pendingAction: "", tripId: "", createdAt: now(), updatedAt: now() };
    box()[key] = p;
    return p;
  }
  function add(p, item) {
    if (p.items.length >= MAX_ITEMS) {
      const old = p.items.shift();
      try { onDrop({ items: [old] }); } catch {}
    }
    p.items.push(item);
    p.updatedAt = now();
  }
  function setState(p, state, patch = {}) {
    Object.assign(p, patch, { state });
    p.updatedAt = now();
  }
  function close(key, { keepFiles = false } = {}) {
    const b = box();
    const p = b[key];
    delete b[key];
    if (p && !keepFiles) { try { onDrop(p); } catch {} }
  }
  function size() { return Object.keys(box()).length; }
  return { get, open, add, setState, close, size, sweep };
}

module.exports = {
  TTL_MS, MAX_ITEMS, LANGS, LIST_MAX, T, normLang, tr, fill, mmss, describeItems, menuOptions, renderMenu, renderStatus,
  renderPick, pickAction, pickNumber, isReady, isCancel, rankCards, searchCards, contentBlocks, blocksForAi, contentSection,
  createTriageStore
};
