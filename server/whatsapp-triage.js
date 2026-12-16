"use strict";
/* ============================================================================
   Ziza — Triagem do WhatsApp (v186)
   Toda mensagem recebida vira um "pacote" pendente (texto, áudio transcrito,
   imagem, PDF...). O Ziza NÃO cria nem altera cartões antes de você escolher
   uma opção numerada. Pacote expira em 30 min. Este módulo guarda o estado e
   monta o menu; quem executa as ações é o whatsapp.js.
   ============================================================================ */

const TTL_MS = 30 * 60 * 1000;
const MAX_ITEMS = 25;
const LANGS = ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"];

/** Palavras que encerram a espera ("pronto", "terminei"...). */
const READY_RE = /^\s*(pronto|pronta|pode seguir|pode ir|terminei|terminei!|fim|acabei|pode processar|done|ready|that's all|listo|c'est tout|fertig|finito|完成|好了|完了)\s*[.!]?\s*$/i;
const CANCEL_RE = /^\s*(0|cancelar|descartar|cancel|annular|annuler|annulla|abbrechen|取消)\s*[.!]?\s*$/i;

const T = {
  "pt-BR": {
    ask: "Recebi essas informações. O que você deseja que eu faça com elas?",
    more: "Recebi mais. Continue enviando, ou responda o número da opção quando quiser.",
    menuTitle: "Escolha uma opção (responda só com o número):",
    waitAck: "Combinado, estou aguardando. Pode mandar o restante e me avise quando terminar (ex.: \"pronto\").",
    pickCard: "Em qual cartão? Responda com o número:",
    pickCardNone: "Não encontrei cartões. Responda 0 para descartar, ou escreva o que quer.",
    pickMain: "Qual cartão deve ser mantido como principal? Responda com o número:",
    writeAsk: "Escreva o que você quer que eu faça com essas informações.",
    cancelled: "Certo, descartei essas informações.",
    invalid: "Não entendi. Responda com um dos números da lista.",
    expired: "Essas informações já expiraram. Pode enviar de novo.",
    done: "Pronto.",
    labels: {
      wait: "Aguardar, ainda vou enviar mais",
      ata: "Criar uma ata com este conteúdo",
      create: "Criar um cartão novo com isto",
      attach: "Anexar a um cartão existente",
      link: "Vincular a um cartão existente (cria um cartão novo ligado a ele)",
      split: "Dividir e criar vários cartões separados",
      summary: "Só organizar e resumir, sem salvar no quadro",
      unify: "Unificar cartões vinculados",
      write: "Escrever o que eu quero",
      cancel: "Descartar tudo"
    }
  },
  "en-US": {
    ask: "I received this information. What do you want me to do with it?",
    more: "Got it. Keep sending, or reply with the option number whenever you want.",
    menuTitle: "Choose an option (reply with the number only):",
    waitAck: "Got it, I'm waiting. Send the rest and tell me when you're done (e.g. \"done\").",
    pickCard: "Which card? Reply with the number:",
    pickCardNone: "I found no cards. Reply 0 to discard, or write what you want.",
    pickMain: "Which card should be kept as the main one? Reply with the number:",
    writeAsk: "Write what you want me to do with this information.",
    cancelled: "Okay, I discarded this information.",
    invalid: "I didn't understand. Reply with one of the numbers in the list.",
    expired: "This information has expired. Please send it again.",
    done: "Done.",
    labels: {
      wait: "Wait, I'm still sending more",
      ata: "Create minutes with this content",
      create: "Create a new card with this",
      attach: "Attach to an existing card",
      link: "Link to an existing card (creates a new card linked to it)",
      split: "Split into several separate cards",
      summary: "Just organize and summarize, without saving to the board",
      unify: "Merge linked cards",
      write: "Write what I want",
      cancel: "Discard everything"
    }
  },
  es: {
    ask: "Recibí esta información. ¿Qué quieres que haga con ella?",
    more: "Recibido. Sigue enviando, o responde con el número de la opción cuando quieras.",
    menuTitle: "Elige una opción (responde solo con el número):",
    waitAck: "De acuerdo, estoy esperando. Envía el resto y avísame cuando termines (ej.: \"listo\").",
    pickCard: "¿En qué tarjeta? Responde con el número:",
    pickCardNone: "No encontré tarjetas. Responde 0 para descartar, o escribe lo que quieres.",
    pickMain: "¿Qué tarjeta debe quedar como principal? Responde con el número:",
    writeAsk: "Escribe lo que quieres que haga con esta información.",
    cancelled: "Listo, descarté esta información.",
    invalid: "No entendí. Responde con uno de los números de la lista.",
    expired: "Esta información ya expiró. Envíala de nuevo.",
    done: "Listo.",
    labels: {
      wait: "Esperar, todavía voy a enviar más",
      ata: "Crear un acta con este contenido",
      create: "Crear una tarjeta nueva con esto",
      attach: "Adjuntar a una tarjeta existente",
      link: "Vincular a una tarjeta existente (crea una tarjeta nueva enlazada)",
      split: "Dividir y crear varias tarjetas separadas",
      summary: "Solo organizar y resumir, sin guardar en el tablero",
      unify: "Unificar tarjetas vinculadas",
      write: "Escribir lo que quiero",
      cancel: "Descartar todo"
    }
  },
  fr: {
    ask: "J'ai reçu ces informations. Que voulez-vous que je fasse ?",
    more: "Reçu. Continuez d'envoyer, ou répondez avec le numéro de l'option quand vous voulez.",
    menuTitle: "Choisissez une option (répondez seulement avec le numéro) :",
    waitAck: "Entendu, j'attends. Envoyez le reste et prévenez-moi quand c'est fini (ex. : « terminé »).",
    pickCard: "Quelle carte ? Répondez avec le numéro :",
    pickCardNone: "Aucune carte trouvée. Répondez 0 pour annuler, ou écrivez ce que vous voulez.",
    pickMain: "Quelle carte doit être conservée comme principale ? Répondez avec le numéro :",
    writeAsk: "Écrivez ce que vous voulez que je fasse avec ces informations.",
    cancelled: "D'accord, j'ai annulé ces informations.",
    invalid: "Je n'ai pas compris. Répondez avec un des numéros de la liste.",
    expired: "Ces informations ont expiré. Envoyez-les à nouveau.",
    done: "Terminé.",
    labels: {
      wait: "Attendre, je vais encore envoyer",
      ata: "Créer un procès-verbal avec ce contenu",
      create: "Créer une nouvelle carte avec ceci",
      attach: "Joindre à une carte existante",
      link: "Lier à une carte existante (crée une nouvelle carte liée)",
      split: "Diviser et créer plusieurs cartes séparées",
      summary: "Seulement organiser et résumer, sans enregistrer sur le tableau",
      unify: "Fusionner les cartes liées",
      write: "Écrire ce que je veux",
      cancel: "Tout annuler"
    }
  },
  it: {
    ask: "Ho ricevuto queste informazioni. Cosa vuoi che ci faccia?",
    more: "Ricevuto. Continua a inviare, oppure rispondi con il numero dell'opzione quando vuoi.",
    menuTitle: "Scegli un'opzione (rispondi solo con il numero):",
    waitAck: "Va bene, sto aspettando. Mandami il resto e avvisami quando hai finito (es.: \"pronto\").",
    pickCard: "Quale scheda? Rispondi con il numero:",
    pickCardNone: "Non ho trovato schede. Rispondi 0 per scartare, o scrivi cosa vuoi.",
    pickMain: "Quale scheda deve restare come principale? Rispondi con il numero:",
    writeAsk: "Scrivi cosa vuoi che faccia con queste informazioni.",
    cancelled: "Ok, ho scartato queste informazioni.",
    invalid: "Non ho capito. Rispondi con uno dei numeri della lista.",
    expired: "Queste informazioni sono scadute. Inviale di nuovo.",
    done: "Fatto.",
    labels: {
      wait: "Aspetta, devo ancora inviare altro",
      ata: "Creare un verbale con questo contenuto",
      create: "Creare una nuova scheda con questo",
      attach: "Allegare a una scheda esistente",
      link: "Collegare a una scheda esistente (crea una nuova scheda collegata)",
      split: "Dividere e creare più schede separate",
      summary: "Solo organizzare e riassumere, senza salvare nel quadro",
      unify: "Unire le schede collegate",
      write: "Scrivere cosa voglio",
      cancel: "Scarta tutto"
    }
  },
  de: {
    ask: "Ich habe diese Informationen erhalten. Was soll ich damit tun?",
    more: "Verstanden. Schick weiter, oder antworte jederzeit mit der Nummer der Option.",
    menuTitle: "Wähle eine Option (antworte nur mit der Nummer):",
    waitAck: "Alles klar, ich warte. Schick den Rest und sag mir Bescheid, wenn du fertig bist (z. B. \"fertig\").",
    pickCard: "Welche Karte? Antworte mit der Nummer:",
    pickCardNone: "Ich habe keine Karten gefunden. Antworte 0 zum Verwerfen oder schreib, was du willst.",
    pickMain: "Welche Karte soll als Hauptkarte bleiben? Antworte mit der Nummer:",
    writeAsk: "Schreib, was ich mit diesen Informationen tun soll.",
    cancelled: "Okay, ich habe diese Informationen verworfen.",
    invalid: "Ich habe dich nicht verstanden. Antworte mit einer Nummer aus der Liste.",
    expired: "Diese Informationen sind abgelaufen. Bitte schick sie erneut.",
    done: "Erledigt.",
    labels: {
      wait: "Warten, ich schicke noch mehr",
      ata: "Protokoll mit diesem Inhalt erstellen",
      create: "Neue Karte damit erstellen",
      attach: "An eine vorhandene Karte anhängen",
      link: "Mit einer vorhandenen Karte verknüpfen (erstellt eine neue verknüpfte Karte)",
      split: "In mehrere getrennte Karten aufteilen",
      summary: "Nur ordnen und zusammenfassen, ohne im Board zu speichern",
      unify: "Verknüpfte Karten zusammenführen",
      write: "Ich schreibe, was ich will",
      cancel: "Alles verwerfen"
    }
  },
  "zh-CN": {
    ask: "我收到了这些信息。您希望我怎么处理？",
    more: "收到。请继续发送，随时回复选项编号即可。",
    menuTitle: "请选择一个选项（只回复编号）：",
    waitAck: "好的，我在等待。请发送剩余内容，完成后告诉我（例如“完成”）。",
    pickCard: "是哪张卡片？请回复编号：",
    pickCardNone: "没有找到卡片。回复 0 可丢弃，或直接写下您的需求。",
    pickMain: "保留哪张卡片作为主卡片？请回复编号：",
    writeAsk: "请写下您希望我如何处理这些信息。",
    cancelled: "好的，已丢弃这些信息。",
    invalid: "没有理解。请回复列表中的编号。",
    expired: "这些信息已过期，请重新发送。",
    done: "完成。",
    labels: {
      wait: "等待，我还会发送更多",
      ata: "用这些内容创建会议纪要",
      create: "用这些内容创建新卡片",
      attach: "附加到现有卡片",
      link: "关联到现有卡片（创建一张关联的新卡片）",
      split: "拆分为多张独立卡片",
      summary: "仅整理和总结，不保存到看板",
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

/**
 * Opções do menu, na ordem exibida. A numeração é a posição na lista.
 * `ctx` diz o que há no pacote: { hasLinks, hasMedia, hasText }.
 */
function menuOptions(lang, ctx = {}) {
  const L = tr(lang).labels;
  const opts = [
    { key: "wait", label: L.wait },
    { key: "ata", label: L.ata },
    { key: "create", label: L.create },
    { key: "attach", label: L.attach },
    { key: "link", label: L.link },
    { key: "split", label: L.split },
    { key: "summary", label: L.summary }
  ];
  if (ctx.hasLinks) opts.push({ key: "unify", label: L.unify });
  opts.push({ key: "write", label: L.write });
  opts.push({ key: "cancel", label: L.cancel });
  return opts.map((o, i) => ({ ...o, n: i + 1 }));
}

function renderMenu(lang, options) {
  const t = tr(lang);
  return `*${t.menuTitle}*\n${options.map(o => `*${o.n}.* ${o.label}`).join("\n")}`;
}

/** Ação escolhida pelo número. Retorna a chave (ex.: "ata") ou null se o número não existir. */
function pickAction(options, text) {
  const m = /^\s*(\d{1,2})\s*[.)]?\s*$/.exec(String(text || ""));
  if (!m) return null;
  const n = Number(m[1]);
  const opt = options.find(o => o.n === n);
  return opt ? opt.key : null;
}

function isReady(text) {
  return READY_RE.test(String(text || ""));
}
function isCancel(text) {
  return CANCEL_RE.test(String(text || ""));
}

/**
 * Guarda os pacotes pendentes por conversa. Estados:
 *   collecting  — recebendo itens, menu ainda não mostrado
 *   menu        — menu mostrado, aguardando número
 *   waiting     — usuário escolheu "Aguardar"; itens entram sem menu até "pronto"
 *   pick_card   — aguardando o número do cartão
 *   pick_main   — aguardando o número do cartão principal da unificação
 *   write       — aguardando texto livre com a instrução
 */
function createTriageStore(now = () => Date.now()) {
  const packs = new Map();
  function get(key) {
    const p = packs.get(key);
    if (!p) return null;
    if (now() - p.updatedAt > TTL_MS) { packs.delete(key); return null; }
    return p;
  }
  function open(key) {
    const p = { key, state: "collecting", items: [], action: "", cards: [], pendingAction: "", updatedAt: now() };
    packs.set(key, p);
    return p;
  }
  function getOrOpen(key) {
    return get(key) || open(key);
  }
  function add(p, item) {
    if (p.items.length >= MAX_ITEMS) p.items.shift();
    p.items.push(item);
    p.updatedAt = now();
  }
  function setState(p, state, patch = {}) {
    Object.assign(p, patch, { state });
    p.updatedAt = now();
  }
  function close(key) {
    packs.delete(key);
  }
  function size() { return packs.size; }
  return { get, open, getOrOpen, add, setState, close, size };
}

module.exports = {
  TTL_MS, MAX_ITEMS, LANGS, T, normLang, tr, menuOptions, renderMenu, pickAction, isReady, isCancel, createTriageStore
};
