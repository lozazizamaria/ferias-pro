"use strict";
/* ==========================================================================
   My Plan — Telefones E.164 globais (v126, Copiloto WhatsApp)
   - normalizeE164: aceita "+", prefixo internacional "00" e zero nacional
     (tronco) quando um DDI padrão é informado. Total de 7 a 15 dígitos.
   - phoneVariants: formas equivalentes que o WhatsApp usa na prática
     (9º dígito do Brasil, México 52/521, Argentina 54/549).
   - phoneFromJid: extrai o número de um JID e ignora grupos/listas/canais.
   ========================================================================== */

const LANG_DIAL = { "pt-BR": "+55", "en-US": "+1", es: "+34", fr: "+33", it: "+39", de: "+49", "zh-CN": "+86" };

/* Idioma padrão das mensagens do sistema conforme o DDI do número. */
const DIAL_LANG = [
  ["55", "pt-BR"], ["351", "pt-BR"], ["244", "pt-BR"], ["258", "pt-BR"],
  ["86", "zh-CN"], ["852", "zh-CN"], ["853", "zh-CN"], ["886", "zh-CN"],
  ["49", "de"], ["43", "de"], ["41", "de"],
  ["33", "fr"], ["32", "fr"], ["39", "it"],
  ["34", "es"], ["52", "es"], ["54", "es"], ["56", "es"], ["57", "es"], ["51", "es"], ["58", "es"],
  ["593", "es"], ["595", "es"], ["598", "es"], ["591", "es"], ["502", "es"], ["503", "es"], ["504", "es"],
  ["505", "es"], ["506", "es"], ["507", "es"], ["53", "es"]
];

const onlyDigits = v => String(v ?? "").replace(/\D/g, "");

/**
 * Normaliza para E.164. Retorna { ok, e164: "+5561995885522", digits } ou { ok:false, error }.
 * @param {string} input número digitado (pode ter +, 00, espaços, parênteses, hífens)
 * @param {string} [defaultDial] DDI padrão ("+55") quando o número veio sem DDI
 */
function normalizeE164(input, defaultDial = "") {
  const raw = String(input ?? "").trim();
  if (!raw) return { ok: false, error: "EMPTY" };
  let digits;
  if (raw.startsWith("+")) {
    digits = onlyDigits(raw);
  } else {
    const d = onlyDigits(raw);
    if (d.startsWith("00")) {
      digits = d.replace(/^00/, "");
    } else {
      const dial = onlyDigits(defaultDial);
      if (dial) {
        let local = d;
        // Número já colado com o DDI completo (ex.: 5561995885522 com DDI +55)
        if (local.startsWith(dial) && local.length - dial.length >= 8 && local.length <= 15) {
          digits = local;
        } else {
          local = local.replace(/^0+/, ""); // zero nacional (tronco)
          digits = dial + local;
        }
      } else {
        digits = d;
      }
    }
  }
  if (!/^[1-9]\d{6,14}$/.test(digits)) return { ok: false, error: "INVALID_LENGTH" };
  return { ok: true, e164: `+${digits}`, digits };
}

/** Variantes equivalentes (somente dígitos), sempre incluindo o próprio número. */
function phoneVariants(input) {
  const d = onlyDigits(input);
  const out = new Set(d ? [d] : []);
  // Brasil: 55 + DDD(2) + 9 + 8 dígitos  <->  55 + DDD + 8 dígitos (contas antigas no WhatsApp)
  if (/^55\d{11}$/.test(d) && d[4] === "9") out.add(d.slice(0, 4) + d.slice(5));
  if (/^55\d{10}$/.test(d) && /[6-9]/.test(d[4])) out.add(d.slice(0, 4) + "9" + d.slice(4));
  // México: 52 + 10  <->  521 + 10
  if (/^52\d{10}$/.test(d)) out.add("521" + d.slice(2));
  if (/^521\d{10}$/.test(d)) out.add("52" + d.slice(3));
  // Argentina: 54 + 10  <->  549 + 10
  if (/^54\d{10}$/.test(d) && d[2] !== "9") out.add("549" + d.slice(2));
  if (/^549\d{10}$/.test(d)) out.add("54" + d.slice(3));
  return [...out];
}

/** Dois números são o mesmo telefone do WhatsApp? */
function samePhone(a, b) {
  const va = phoneVariants(a);
  const vb = new Set(phoneVariants(b));
  return va.some(x => vb.has(x));
}

/**
 * Número (dígitos) de um JID do WhatsApp. Grupos, status, listas e canais => "".
 * Para endereços @lid usa key.senderPn / key.remoteJidAlt quando existirem.
 */
function phoneFromJid(jid, key = {}) {
  const j = String(jid || "").trim().toLowerCase();
  if (!j || /@g\.us$|@broadcast$|@newsletter$|^status@/.test(j)) return "";
  if (j.endsWith("@lid")) {
    const alt = key.senderPn || key.remoteJidAlt || key.participantPn || "";
    return alt && !String(alt).endsWith("@lid") ? phoneFromJid(alt) : "";
  }
  const user = j.split("@")[0].split(":")[0];
  const d = onlyDigits(user);
  return /^[1-9]\d{6,14}$/.test(d) ? d : "";
}

function dialForLang(lang) {
  return LANG_DIAL[lang] || LANG_DIAL[String(lang || "").split("-")[0]] || "+1";
}

function langForPhone(digits) {
  const d = onlyDigits(digits);
  let best = null;
  for (const [dial, lang] of DIAL_LANG) {
    if (d.startsWith(dial) && (!best || dial.length > best[0].length)) best = [dial, lang];
  }
  return best ? best[1] : "en-US";
}

function maskPhone(e164) {
  const d = onlyDigits(e164);
  if (d.length < 7) return "";
  return `+${d.slice(0, Math.min(3, d.length - 4))} ••• ${d.slice(-4)}`;
}

module.exports = { normalizeE164, phoneVariants, samePhone, phoneFromJid, dialForLang, langForPhone, maskPhone, LANG_DIAL, onlyDigits };
