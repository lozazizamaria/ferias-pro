"use strict";
/* ==========================================================================
   v218 (C-13) — SPF básico para o receptor SMTP (porta 25), zero dependências.
   spfCheck(domain, ip) → "pass" | "fail" | "softfail" | "neutral" | "none".
   Mecanismos: all, ip4, ip6, a, mx, include, redirect (até 10 consultas DNS).
   Quem chama só recusa em "fail" (registro com -all sem nenhum mecanismo casando).
   ========================================================================== */
const dnsDefault = require("node:dns").promises;

function ipv4ToInt(ip) {
  const p = String(ip || "").split(".").map(Number);
  if (p.length !== 4 || p.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3];
}
function ipv4InCidr(ip, cidr) {
  const [base, bitsRaw] = String(cidr || "").split("/");
  const a = ipv4ToInt(ip), b = ipv4ToInt(base);
  if (a === null || b === null) return false;
  const bits = bitsRaw === undefined ? 32 : Math.max(0, Math.min(32, Number(bitsRaw) || 0));
  if (bits === 0) return true;
  const mask = (0xffffffff << (32 - bits)) >>> 0;
  return ((a & mask) >>> 0) === ((b & mask) >>> 0);
}
/** "2001:db8::1" → 8 números de 16 bits (null se não for IPv6 puro). */
function expandIpv6(ip) {
  const s = String(ip || "").toLowerCase().split("%")[0].replace(/^\[|\]$/g, "");
  if (!s.includes(":") || s.includes(".")) return null;
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const fill = halves.length === 2 ? 8 - head.length - tail.length : 0;
  if (fill < 0) return null;
  const parts = [...head, ...Array(fill).fill("0"), ...tail];
  if (parts.length !== 8 || parts.some(h => !/^[0-9a-f]{1,4}$/.test(h))) return null;
  return parts.map(h => parseInt(h, 16));
}
function ipv6InCidr(ip, cidr) {
  const [base, bitsRaw] = String(cidr || "").split("/");
  const a = expandIpv6(ip), b = expandIpv6(base);
  if (!a || !b) return false;
  let bits = bitsRaw === undefined ? 128 : Math.max(0, Math.min(128, Number(bitsRaw) || 0));
  for (let i = 0; i < 8 && bits > 0; i++, bits -= 16) {
    const take = Math.min(16, bits);
    const mask = take === 16 ? 0xffff : ((0xffff << (16 - take)) & 0xffff);
    if ((a[i] & mask) !== (b[i] & mask)) return false;
  }
  return true;
}

async function spfCheck(domain, ip, opts = {}, depth = 0, budget = { lookups: 0 }) {
  const dns = opts.dns || dnsDefault;
  if (depth > 4 || budget.lookups > 10) return "neutral";
  let txt;
  try { budget.lookups++; txt = await dns.resolveTxt(domain); } catch { return "none"; }
  const rec = (txt || []).map(r => (Array.isArray(r) ? r.join("") : String(r))).find(r => /^v=spf1(\s|$)/i.test(r.trim()));
  if (!rec) return "none";
  const isV4 = ipv4ToInt(ip) !== null;
  const terms = rec.trim().split(/\s+/).slice(1);
  for (const term of terms) {
    const m = term.match(/^([+\-~?]?)([a-z0-9]+)(?:[:=](.*))?$/i);
    if (!m) continue;
    const qual = m[1] || "+";
    const mech = m[2].toLowerCase();
    const arg = m[3] || "";
    const verdict = qual === "-" ? "fail" : qual === "~" ? "softfail" : qual === "?" ? "neutral" : "pass";
    let hit = false;
    try {
      if (mech === "all") hit = true;
      else if (mech === "ip4") hit = isV4 && ipv4InCidr(ip, arg);
      else if (mech === "ip6") hit = !isV4 && ipv6InCidr(ip, arg);
      else if (mech === "a" || mech === "mx") {
        const [hostPart, cidrPart] = String(arg || "").split("/");
        const host = hostPart || domain;
        budget.lookups++;
        const hosts = mech === "mx" ? ((await dns.resolveMx(host)) || []).map(x => x.exchange).slice(0, 10) : [host];
        for (const h of hosts) {
          budget.lookups++;
          const addrs = isV4 ? await dns.resolve4(h).catch(() => []) : await dns.resolve6(h).catch(() => []);
          if (addrs.some(a => (isV4 ? ipv4InCidr(ip, cidrPart ? `${a}/${cidrPart}` : a) : ipv6InCidr(ip, `${a}/${cidrPart || 128}`)))) { hit = true; break; }
        }
      } else if (mech === "include" && arg) {
        hit = (await spfCheck(arg, ip, opts, depth + 1, budget)) === "pass";
      } else if (mech === "redirect" && arg) {
        return spfCheck(arg, ip, opts, depth + 1, budget);
      }
    } catch { hit = false; }
    if (hit) return verdict;
  }
  return "neutral";
}

function isLoopbackOrPrivateIp(ip) {
  const s = String(ip || "").replace(/^::ffff:/i, "");
  return s === "::1" || /^127\./.test(s) || /^10\./.test(s) || /^192\.168\./.test(s)
    || /^172\.(1[6-9]|2\d|3[01])\./.test(s) || s === "unknown" || s === "";
}

module.exports = { spfCheck, ipv4ToInt, ipv4InCidr, expandIpv6, ipv6InCidr, isLoopbackOrPrivateIp };
