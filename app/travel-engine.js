/* =====================================================================
   My Plan — Travel Consolidation Engine (v84)
   Fonte Única de Verdade para Viagens, Controle, Dashboard e Exportações.

   Regras (puras, determinísticas e testáveis em Node e no navegador):
   1. isTravelCard(card): o cartão tem ao menos 1 responsável marcado como
      "Viaja" OU com datas explícitas de Ida/Regresso válidas.
   2. Segmento = (cartão × responsável viajante) com período efetivo
      (Ida/Regresso do responsável; na ausência, datas do evento).
   3. Viagem Consolidada = fusão (interval merging) dos segmentos da MESMA
      pessoa na MESMA localidade normalizada sempre que prox.start <= atual.end,
      independentemente do nome ou do Tipo de Cartão.
   4. Dias Reais = tamanho do Set de dias YYYY-MM-DD (nunca soma de durações).
      Total da pessoa = Set GLOBAL de dias (teto por calendário, mesmo com
      conflito de localidades diferentes no mesmo dia).
   5. Financeiro (Diárias / GratRep): calculado por DIA ÚNICO da pessoa —
      no máximo 1 cota por dia (vence o segmento de maior valor efetivo).
      Meia-diária apenas no último dia real de cada bloco contínuo
      (fusão por sobreposição de TODOS os segmentos da pessoa).
   ===================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.MyPlanTravelEngine = api;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";

  const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
  const NO_LOC_KEY = "__noloc__";
  const MAX_SPAN_DAYS = 1100;
  const MODE_PRIORITY = { diaria: 3, grat_rep: 2, comissionamento: 1 };

  /* ---------- Utilitários puros ---------- */
  function round2(n) {
    return Math.round(((Number(n) || 0) + Number.EPSILON) * 100) / 100;
  }

  function toIso(v) {
    const s = String(v || "").trim().slice(0, 10);
    return ISO_RE.test(s) ? s : "";
  }

  function dayIndex(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return Math.round(Date.UTC(y, m - 1, d) / 86400000);
  }

  function isoFromIndex(idx) {
    const dt = new Date(idx * 86400000);
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
  }

  function expandDays(startIso, endIso) {
    const s = toIso(startIso);
    if (!s) return [];
    const eRaw = toIso(endIso) || s;
    const e = eRaw >= s ? eRaw : s;
    const a = dayIndex(s);
    const b = Math.min(dayIndex(e), a + MAX_SPAN_DAYS);
    const out = [];
    for (let i = a; i <= b; i++) out.push(isoFromIndex(i));
    return out;
  }

  function normalizeLocationKey(raw) {
    return String(raw || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }

  function shortCityLabel(raw) {
    const clean = String(raw || "").trim();
    if (!clean) return "";
    return clean.split(",")[0].split(" - ")[0].trim() || clean;
  }

  function sanitizeMode(v) {
    const clean = String(v || "").trim().toLowerCase();
    return (clean === "diaria" || clean === "grat_rep" || clean === "comissionamento") ? clean : "";
  }

  function sanitizeDateTime(v) {
    const raw = String(v || "").trim();
    if (!raw) return "";
    const m = raw.match(/^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})/);
    if (m) return `${m[1]}T${m[2]}`;
    if (ISO_RE.test(raw)) return `${raw}T08:00`;
    return "";
  }

  function uniqueCaseInsensitive(list) {
    const seen = new Set();
    const out = [];
    (list || []).forEach(v => {
      const clean = String(v || "").trim();
      if (!clean) return;
      const k = normalizeLocationKey(clean);
      if (seen.has(k)) return;
      seen.add(k);
      out.push(clean);
    });
    return out;
  }

  /* ---------- Trechos (legs) por responsável ----------
     O mesmo responsável pode aparecer várias vezes no cartão quando viaja em
     TRECHOS distintos (ex.: 3 primeiros dias + 3 últimos dias de um evento de 20 dias).
     Regra: uma entrada repetida vira um NOVO trecho se for viajante com datas de
     Ida/Regresso explícitas diferentes de todos os trechos já existentes da pessoa.
     Caso contrário é mesclada à primeira entrada (comportamento legado). */
  function pushAssigneeLeg(list, raw, keyFn) {
    const clean = String(raw?.name || "").trim();
    if (!clean) return list;
    const keyOf = typeof keyFn === "function" ? keyFn : (s => String(s || "").toLowerCase());
    const k = keyOf(clean);
    const entry = {
      name: clean,
      travels: Boolean(raw.travels),
      travelMode: sanitizeMode(raw.travelMode),
      travelStart: sanitizeDateTime(raw.travelStart),
      travelEnd: sanitizeDateTime(raw.travelEnd)
    };
    const same = list.filter(e => keyOf(e.name) === k);
    if (!same.length) {
      list.push(entry);
      return list;
    }
    const hasDates = Boolean(entry.travelStart || entry.travelEnd);
    const identical = same.find(e => e.travelStart === entry.travelStart && e.travelEnd === entry.travelEnd);
    if (entry.travels && hasDates && !identical) {
      list.push(entry);
      return list;
    }
    const ex = identical || same[0];
    if (entry.travels) ex.travels = true;
    if (!ex.travelMode && entry.travelMode) ex.travelMode = entry.travelMode;
    if (!ex.travelStart && entry.travelStart) ex.travelStart = entry.travelStart;
    if (!ex.travelEnd && entry.travelEnd) ex.travelEnd = entry.travelEnd;
    return list;
  }

  /** Todas as entradas do cartão preservando trechos repetidos do mesmo responsável. */
  function getCardAssignees(card) {
    if (!card) return [];
    const out = [];
    if (Array.isArray(card.assigneesList)) {
      card.assigneesList.forEach(it => {
        if (it && typeof it === "object") pushAssigneeLeg(out, it);
        else if (typeof it === "string") pushAssigneeLeg(out, { name: it });
      });
    }
    // E5: assigneesList é a fonte da verdade; os campos espelhados (assignee*) só valem para dados legados sem lista
    if (card.assignee && !out.length) {
      pushAssigneeLeg(out, { name: card.assignee, travels: card.assigneeTravels, travelMode: card.assigneeTravelMode, travelStart: card.assigneeTravelStart, travelEnd: card.assigneeTravelEnd });
    }
    return out;
  }

  function hasExplicitTravelDates(entry) {
    return Boolean(sanitizeDateTime(entry?.travelStart) || sanitizeDateTime(entry?.travelEnd));
  }

  function isTravelAssignment(entry) {
    return Boolean(entry && (entry.travels || hasExplicitTravelDates(entry)));
  }

  function getPersonTravelRange(card, entry) {
    const ts = sanitizeDateTime(entry?.travelStart);
    const te = sanitizeDateTime(entry?.travelEnd);
    const evStart = toIso(card?._origStart || card?.start);
    const evEnd = toIso(card?._origEnd || card?.end) || evStart;
    const start = ts ? ts.slice(0, 10) : evStart;
    const rawEnd = te ? te.slice(0, 10) : evEnd;
    const end = (start && rawEnd && rawEnd < start) ? start : (rawEnd || start);
    return {
      start,
      end,
      idaDt: ts || (start ? `${start}T08:00` : ""),
      voltaDt: te || (end ? `${end}T18:00` : ""),
      hasExplicitStart: Boolean(ts),
      hasExplicitEnd: Boolean(te),
      eventStart: evStart,
      eventEnd: evEnd
    };
  }

  /** A6: local efetivo da viagem. Usa card.location; se vazio, o destino do último trecho
      de ida (ou do primeiro trecho com destino) em travelDetails.segments.
      "GRU - São Paulo" → "São Paulo" (remove o código IATA). */
  function cleanSegmentPlace(raw) {
    const s = String(raw || "").trim();
    const m = s.match(/^[A-Z]{3}\s*[-–—]\s*(.+)$/);
    return (m ? m[1] : s).trim();
  }
  function getCardTravelLocation(card) {
    const direct = String(card?.location || "").trim();
    if (direct) return direct;
    const segs = Array.isArray(card?.travelDetails?.segments) ? card.travelDetails.segments : [];
    const withDest = segs.filter(s => s && String(s.destination || "").trim());
    if (!withDest.length) return "";
    const idas = withDest.filter(s => !s.legType || s.legType === "ida" || s.legType === "conexao_ida");
    const pick = idas.length ? idas[idas.length - 1] : withDest[0];
    return cleanSegmentPlace(pick.destination);
  }

  /** Critério único e transparente de viagem em todo o sistema. */
  function isTravelCard(card) {
    return getCardAssignees(card).some(e => isTravelAssignment(e) && Boolean(getPersonTravelRange(card, e).start));
  }

  function resolveCanonicalPerson(rawName, opts = {}) {
    const clean = String(rawName || "").trim();
    if (!clean) return { key: "", name: "" };
    if (typeof opts.resolvePerson === "function") {
      try {
        const res = opts.resolvePerson(clean);
        if (typeof res === "string" && res.trim()) {
          const nm = res.trim();
          return { key: nm.toLowerCase(), name: nm };
        }
        if (res && typeof res === "object") {
          const nm = String(res.canonicalName || res.name || clean).trim();
          const ky = String(res.canonicalKey || res.key || nm).trim().toLowerCase();
          return { key: ky || nm.toLowerCase(), name: nm || clean };
        }
      } catch {}
    }
    if (opts.identityContext && typeof globalThis !== "undefined" && globalThis.MyPlanIdentityResolver?.resolveCanonicalUser) {
      const r = globalThis.MyPlanIdentityResolver.resolveCanonicalUser(clean, opts.identityContext);
      if (r && r.canonicalName) {
        return { key: String(r.canonicalKey || r.canonicalName).toLowerCase(), name: r.canonicalName };
      }
    }
    return { key: clean.toLowerCase(), name: clean };
  }

  /* ---------- Segmentos (cartão × responsável viajante) ---------- */
  function extractTravelSegments(cards, opts = {}) {
    const rawFilt = String(opts.assigneeFilter || "").trim();
    const filt = (rawFilt && rawFilt !== "__none__")
      ? resolveCanonicalPerson(rawFilt, opts).key
      : rawFilt.toLowerCase();
    const cityLabelFn = typeof opts.cityLabel === "function" ? opts.cityLabel : shortCityLabel;
    const periodFrom = toIso(opts.periodFrom);
    const periodTo = toIso(opts.periodTo);
    const segments = [];
    const undated = [];
    let outOfPeriod = 0;
    const seenCardIds = new Set();
    (cards || []).forEach((card, ci) => {
      if (!card) return;
      const cardId = String(card.id || `card_${ci}`);
      if (seenCardIds.has(cardId)) return; // nunca contar o mesmo cartão duas vezes
      seenCardIds.add(cardId);
      const asg = getCardAssignees(card);
      asg.forEach((entry, legIdx) => {
        if (!isTravelAssignment(entry)) return;
        const canon = resolveCanonicalPerson(entry.name, opts);
        const personKey = canon.key || entry.name.toLowerCase();
        const personName = canon.name || entry.name;
        if (filt && filt !== "__none__" && personKey !== filt) return;
        const rng = getPersonTravelRange(card, entry);
        const rawLoc = getCardTravelLocation(card);
        const label = rawLoc ? (cityLabelFn(rawLoc) || shortCityLabel(rawLoc)) : "";
        const seg = {
          id: `${cardId}|${personKey}|${legIdx}`,
          legIndex: legIdx,
          cardId,
          card,
          cardName: String(card.name || "").trim(),
          cardType: String(card.type || "").trim(),
          personName,
          personKey,
          rawPersonName: entry.name,
          entry,
          rawLocation: rawLoc,
          city: label,
          cityKey: label ? normalizeLocationKey(label) : NO_LOC_KEY,
          start: rng.start,
          end: rng.end,
          idaDt: rng.idaDt,
          voltaDt: rng.voltaDt,
          eventStart: rng.eventStart,
          eventEnd: rng.eventEnd,
          hasExplicitTravelDates: rng.hasExplicitStart || rng.hasExplicitEnd,
          mode: sanitizeMode(entry.travelMode) || sanitizeMode(card.travelFinanceMode) || "diaria",
          freeLodging: Boolean(card.travelFreeLodging)
        };
        if (!seg.start) {
          undated.push(seg);
          return;
        }
        // Recorte pelo período ativo (dias fora do filtro nunca entram no Set)
        seg.realStart = seg.start;
        seg.realEnd = seg.end;
        if ((periodFrom && seg.end < periodFrom) || (periodTo && seg.start > periodTo)) {
          outOfPeriod++;
          return;
        }
        if (periodFrom && seg.start < periodFrom) seg.start = periodFrom;
        if (periodTo && seg.end > periodTo) seg.end = periodTo;
        seg.clipped = seg.start !== seg.realStart || seg.end !== seg.realEnd;
        seg.days = expandDays(seg.start, seg.end);
        segments.push(seg);
      });
    });
    segments.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end) || a.cardId.localeCompare(b.cardId));
    return { segments, undated, outOfPeriod };
  }

  /* ---------- Interval Merging genérico ---------- */
  function mergeIntervals(items) {
    const sorted = items.slice().sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
    const groups = [];
    let cur = null;
    sorted.forEach(it => {
      if (cur && it.start <= cur.end) {
        cur.items.push(it);
        if (it.end > cur.end) cur.end = it.end;
      } else {
        cur = { start: it.start, end: it.end, items: [it] };
        groups.push(cur);
      }
    });
    return groups;
  }

  function buildConsolidatedTrip(person, cityKey, group) {
    const segs = group.items;
    const daySet = new Set();
    let rawDays = 0;
    segs.forEach(s => {
      rawDays += s.days.length;
      s.days.forEach(d => daySet.add(d));
    });
    const cardsSeen = new Set();
    const cards = [];
    segs.forEach(s => {
      if (!cardsSeen.has(s.cardId)) {
        cardsSeen.add(s.cardId);
        cards.push(s.card);
      }
    });
    const names = uniqueCaseInsensitive(segs.map(s => s.cardName || ""));
    const types = uniqueCaseInsensitive(segs.map(s => s.cardType || ""));
    const modes = [...new Set(segs.map(s => s.mode))];
    const city = segs.find(s => s.city)?.city || "";
    const dayList = [...daySet].sort();
    return {
      key: `${person.key}|${cityKey}|${group.start}`,
      personKey: person.key,
      personName: person.name,
      city,
      cityKey,
      rawLocation: segs.find(s => s.rawLocation)?.rawLocation || "",
      start: group.start,
      end: group.end,
      days: daySet.size,
      dayList,
      rawDays,
      overlapDays: Math.max(0, rawDays - daySet.size),
      segments: segs,
      cards,
      cardIds: cards.map(c => String(c?.id || "")),
      mergedCount: cards.length,
      isMerged: cards.length > 1,
      names,
      title: names.length ? names.join(" + ") : "",
      types,
      modes,
      mode: modes.length === 1 ? modes[0] : "mixed",
      finance: null
    };
  }

  /* ---------- Financeiro por dia único (anti-duplicação) ---------- */
  function emptyFinance() {
    return {
      paidDays: 0,
      diariasQty: 0,
      diariasQtyEff: 0,
      diariaValue: 0,
      gratBruta: 0,
      gratLiquida: 0,
      total: 0,
      potDiaria: 0,
      potGratBruta: 0,
      potGratLiquida: 0,
      diariaDays: 0,
      gratDays: 0,
      comissDays: 0
    };
  }

  function computePersonFinance(person, trips, resolver) {
    const segRates = new Map();
    const rateOf = (seg) => {
      if (!segRates.has(seg.id)) {
        let r = null;
        try { r = resolver ? resolver(seg) : null; } catch { r = null; }
        segRates.set(seg.id, {
          diariaDaily: Math.max(0, Number(r?.diariaDaily) || 0),
          gratDailyBruta: Math.max(0, Number(r?.gratDailyBruta) || 0),
          irPct: Math.max(0, Math.min(100, Number(r?.irPct) || 0)),
          meta: r || null
        });
      }
      return segRates.get(seg.id);
    };

    // Blocos contínuos globais da pessoa (qualquer localidade) → meia-diária só no último dia real
    const blocks = mergeIntervals(person.segments);
    // Meia-diária somente no dia real de regresso (bloco recortado pelo filtro não recebe meia-diária artificial)
    const lastDayOfBlock = new Set(blocks
      .filter(b => b.items.every(it => (it.realEnd || it.end) <= b.end))
      .map(b => b.end));

    // Mapa dia → segmentos que cobrem o dia
    const coverage = new Map();
    person.segments.forEach(s => s.days.forEach(d => {
      if (!coverage.has(d)) coverage.set(d, []);
      coverage.get(d).push(s);
    }));

    const tripBySeg = new Map();
    trips.forEach(t => {
      t.finance = emptyFinance();
      t.paidDayList = [];
      t.segments.forEach(s => tripBySeg.set(s.id, t));
    });

    const personFin = emptyFinance();
    const sortedDays = [...coverage.keys()].sort();
    sortedDays.forEach(d => {
      const weight = lastDayOfBlock.has(d) ? 0.5 : 1;
      let best = null;
      coverage.get(d).forEach(s => {
        const r = rateOf(s);
        const diaria = r.diariaDaily * weight;
        const gratB = r.gratDailyBruta;
        const gratL = gratB * (1 - r.irPct / 100);
        const eff = s.mode === "diaria" ? diaria : (s.mode === "grat_rep" ? gratL : 0);
        const cand = { s, r, diaria, gratB, gratL, eff };
        if (!best
          || cand.eff > best.eff + 1e-9
          || (Math.abs(cand.eff - best.eff) <= 1e-9 && (
            (MODE_PRIORITY[cand.s.mode] || 0) > (MODE_PRIORITY[best.s.mode] || 0)
            || ((MODE_PRIORITY[cand.s.mode] || 0) === (MODE_PRIORITY[best.s.mode] || 0)
              && (cand.s.start < best.s.start || (cand.s.start === best.s.start && cand.s.cardId < best.s.cardId)))
          ))) {
          best = cand;
        }
      });
      const trip = tripBySeg.get(best.s.id);
      const f = trip.finance;
      trip.paidDayList.push(d);
      f.paidDays += 1;
      f.diariasQty += weight;
      f.potDiaria += best.diaria;
      f.potGratBruta += best.gratB;
      f.potGratLiquida += best.gratL;
      if (best.s.mode === "diaria") {
        f.diariaValue += best.diaria;
        f.diariaDays += 1;
        f.diariasQtyEff += weight;
      } else if (best.s.mode === "grat_rep") {
        f.gratBruta += best.gratB;
        f.gratLiquida += best.gratL;
        f.gratDays += 1;
      } else {
        f.comissDays += 1;
      }
    });

    // Arredondamento único por viagem consolidada; agregados somam valores já arredondados
    trips.forEach(t => {
      const f = t.finance;
      ["diariaValue", "gratBruta", "gratLiquida", "potDiaria", "potGratBruta", "potGratLiquida"].forEach(k => { f[k] = round2(f[k]); });
      f.diariasQty = Math.round(f.diariasQty * 10) / 10;
      f.total = round2(f.diariaValue + f.gratLiquida);
      f.conflictDaysElsewhere = Math.max(0, t.days - f.paidDays);
      const firstSeg = t.segments[0];
      t.rate = firstSeg ? rateOf(firstSeg) : null;
      Object.keys(personFin).forEach(k => { personFin[k] += f[k]; });
    });
    ["diariaValue", "gratBruta", "gratLiquida", "total", "potDiaria", "potGratBruta", "potGratLiquida"].forEach(k => { personFin[k] = round2(personFin[k]); });
    personFin.diariasQty = Math.round(personFin.diariasQty * 10) / 10;
    personFin.blocks = blocks.length;
    return personFin;
  }

  /* ---------- Conflitos de localidade (mesma pessoa, cidades diferentes, mesmas datas) ---------- */
  function detectLocationConflicts(segments) {
    const out = [];
    const sorted = segments.slice().sort((a, b) => a.start.localeCompare(b.start));
    for (let i = 0; i < sorted.length; i++) {
      const A = sorted[i];
      for (let j = i + 1; j < sorted.length; j++) {
        const B = sorted[j];
        if (B.start > A.end) break;
        if (A.cardId === B.cardId) continue;
        if (A.cityKey === NO_LOC_KEY || B.cityKey === NO_LOC_KEY || A.cityKey === B.cityKey) continue;
        const ovStart = A.start > B.start ? A.start : B.start;
        const ovEnd = A.end < B.end ? A.end : B.end;
        out.push({ a: A, b: B, overlapStart: ovStart, overlapEnd: ovEnd, overlapDays: expandDays(ovStart, ovEnd).length });
      }
    }
    return out;
  }

  /* ---------- Consolidação principal ---------- */
  function consolidate(cards, opts = {}) {
    const { segments, undated, outOfPeriod } = extractTravelSegments(cards, opts);
    const resolver = typeof opts.financeResolver === "function" ? opts.financeResolver : null;
    const rawFilt = String(opts.assigneeFilter || "").trim();
    const filt = (rawFilt && rawFilt !== "__none__")
      ? resolveCanonicalPerson(rawFilt, opts).key
      : rawFilt.toLowerCase();

    const personMap = new Map();
    segments.forEach(s => {
      if (!personMap.has(s.personKey)) personMap.set(s.personKey, { key: s.personKey, name: s.personName, segments: [] });
      personMap.get(s.personKey).segments.push(s);
    });

    const people = [...personMap.values()].map(p => {
      const byCity = new Map();
      p.segments.forEach(s => {
        if (!byCity.has(s.cityKey)) byCity.set(s.cityKey, []);
        byCity.get(s.cityKey).push(s);
      });
      const trips = [];
      const cities = [];
      byCity.forEach((segs, cityKey) => {
        const groups = mergeIntervals(segs);
        const cityTrips = groups.map(g => buildConsolidatedTrip(p, cityKey, g));
        const daySet = new Set();
        cityTrips.forEach(t => t.dayList.forEach(d => daySet.add(d)));
        cities.push({
          cityKey,
          city: cityTrips.find(t => t.city)?.city || "",
          days: daySet.size,
          tripCount: cityTrips.length,
          trips: cityTrips
        });
        trips.push(...cityTrips);
      });
      trips.sort((a, b) => a.start.localeCompare(b.start) || a.city.localeCompare(b.city));
      cities.sort((a, b) => b.days - a.days || b.tripCount - a.tripCount || a.city.localeCompare(b.city));

      const globalDays = new Set();
      p.segments.forEach(s => s.days.forEach(d => globalDays.add(d)));
      const finance = computePersonFinance(p, trips, resolver);
      const conflicts = detectLocationConflicts(p.segments);
      const rawDays = p.segments.reduce((sum, s) => sum + s.days.length, 0);
      return {
        key: p.key,
        name: p.name,
        segments: p.segments,
        trips,
        cities,
        uniqueDays: globalDays.size,
        dayList: [...globalDays].sort(),
        rawDays,
        dedupedDays: Math.max(0, rawDays - globalDays.size),
        tripCount: trips.length,
        avgDays: trips.length ? globalDays.size / trips.length : 0,
        citiesCount: cities.filter(c => c.cityKey !== NO_LOC_KEY).length,
        conflicts,
        finance
      };
    }).sort((a, b) => b.uniqueDays - a.uniqueDays || b.tripCount - a.tripCount || a.name.localeCompare(b.name));

    // Equipe (quem viaja × quem não viaja)
    const teamMap = new Map();
    (opts.team || []).forEach(nm => {
      const clean = String(nm || "").trim();
      if (!clean) return;
      const canon = resolveCanonicalPerson(clean, opts);
      const k = canon.key || clean.toLowerCase();
      if (filt && filt !== "__none__" && k !== filt) return;
      if (!teamMap.has(k)) teamMap.set(k, canon.name || clean);
    });
    people.forEach(p => { if (!teamMap.has(p.key)) teamMap.set(p.key, p.name); });
    const travelerKeys = new Set(people.map(p => p.key));
    const team = [...teamMap.entries()]
      .map(([key, name]) => ({ key, name, travels: travelerKeys.has(key) }))
      .sort((a, b) => Number(b.travels) - Number(a.travels) || a.name.localeCompare(b.name));
    const nonTravelers = team.filter(m => !m.travels);

    // Localidades
    const locMap = new Map();
    people.forEach(p => p.cities.forEach(c => {
      if (!locMap.has(c.cityKey)) locMap.set(c.cityKey, { cityKey: c.cityKey, city: c.city, days: 0, tripCount: 0, people: [] });
      const L = locMap.get(c.cityKey);
      if (!L.city && c.city) L.city = c.city;
      L.days += c.days;
      L.tripCount += c.tripCount;
      L.people.push({ key: p.key, name: p.name, days: c.days, tripCount: c.tripCount, trips: c.trips });
    }));
    const locations = [...locMap.values()]
      .map(L => ({ ...L, people: L.people.sort((a, b) => b.days - a.days || a.name.localeCompare(b.name)) }))
      .sort((a, b) => b.days - a.days || b.tripCount - a.tripCount || a.city.localeCompare(b.city));

    // Totais canônicos (iguais em Viagens, Controle, Dashboard e Exportações)
    const allTrips = people.flatMap(p => p.trips);
    const totals = {
      teamCount: team.length,
      travelersCount: people.length,
      nonTravelersCount: nonTravelers.length,
      travelersPct: team.length ? Math.round((people.length / team.length) * 100) : 0,
      totalDays: people.reduce((s, p) => s + p.uniqueDays, 0),
      totalRawDays: people.reduce((s, p) => s + p.rawDays, 0),
      totalTrips: allTrips.length,
      mergedTrips: allTrips.filter(t => t.isMerged).length,
      destinationsCount: locations.filter(l => l.cityKey !== NO_LOC_KEY).length,
      conflictsCount: people.reduce((s, p) => s + p.conflicts.length, 0),
      undatedCount: undated.length,
      outOfPeriodCount: outOfPeriod,
      segmentsCount: segments.length,
      finance: emptyFinance()
    };
    totals.dedupedDays = Math.max(0, totals.totalRawDays - totals.totalDays);
    totals.avgDays = totals.totalTrips ? totals.totalDays / totals.totalTrips : 0;
    people.forEach(p => Object.keys(totals.finance).forEach(k => { totals.finance[k] += Number(p.finance[k]) || 0; }));
    ["diariaValue", "gratBruta", "gratLiquida", "total", "potDiaria", "potGratBruta", "potGratLiquida"].forEach(k => { totals.finance[k] = round2(totals.finance[k]); });
    totals.finance.diariasQty = Math.round(totals.finance.diariasQty * 10) / 10;

    // Panorama Geral do Projeto: viagens consolidadas idênticas (mesma cidade + mesmo período + mesmos cartões) agrupadas com seus viajantes
    const projMap = new Map();
    allTrips.forEach(t => {
      const k = `${t.cityKey}|${t.start}|${t.end}|${t.cardIds.slice().sort().join(",")}`;
      if (!projMap.has(k)) projMap.set(k, { key: k, trip: t, travelers: [], personDays: 0 });
      t.projectKey = k;
      const P = projMap.get(k);
      P.travelers.push(t.personName);
      P.personDays += t.days;
    });
    const projectRows = [...projMap.values()].sort((a, b) => a.trip.start.localeCompare(b.trip.start) || a.trip.city.localeCompare(b.trip.city));

    return { segments, undated, people, team, nonTravelers, locations, projectRows, trips: allTrips, totals };
  }

  return {
    NO_LOC_KEY,
    round2,
    toIso,
    expandDays,
    normalizeLocationKey,
    shortCityLabel,
    sanitizeMode,
    sanitizeDateTime,
    getCardAssignees,
    pushAssigneeLeg,
    isTravelAssignment,
    getPersonTravelRange,
    isTravelCard,
    getCardTravelLocation,
    extractTravelSegments,
    mergeIntervals,
    detectLocationConflicts,
    consolidate
  };
});
