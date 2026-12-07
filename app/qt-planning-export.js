/* ============================================================================
   My Plan — Exportador Seletivo Clean (.pptx + .pdf 16:9) — QT F-39 & F-5 (v86)
   Fundo branco puro (#FFFFFF) e tipografia preta/grafite (#000000 / #111827).
   ============================================================================ */
(function () {
  "use strict";

  const EXPORT_SECTIONS = [
    { id: "premises", label: "Resumo de Premissas & Cenário (incl. Atraso do Biposto e Esforço Aéreo)", defaultChecked: true },
    { id: "chartRank", label: "Gráfico F-39: Pilotos por Posto × Ano", defaultChecked: true },
    { id: "chartOrigin", label: "Gráfico F-39: Origem (F-5 vs. A-29) e Marco de Entrada do A-29", defaultChecked: true },
    { id: "chartF5", label: "Impacto no F-5: Drenagem para o F-39, Saídas e Necessidade de PFOs", defaultChecked: true },
    { id: "matrices", label: "Matriz de Escalonamento (Turma AFA × Ano) e Evolução de Postos", defaultChecked: true },
    { id: "schedule", label: "Cronograma Consolidado Ano a Ano (F-39 + F-5)", defaultChecked: true },
    { id: "secondBase", label: "Estudo da 2ª Base de F-39", defaultChecked: true },
    { id: "rosters", label: "Relação Nominal F-5 & Espelho F-39 (opcional p/ privacidade)", defaultChecked: false },
    { id: "experience", label: "Curva de Experiência Acumulada (quando ativa)", defaultChecked: false }
  ];

  const RANK_COLORS = {
    "2T": "#64748B",
    "1T": "#0EA5E9",
    "TEN": "#0284C7",
    "CP": "#2563EB",
    "MJ": "#1D4ED8",
    "TC": "#0F172A",
    "CL": "#7C3AED"
  };

  function getEng() {
    return window.MyPlanQtPlanningEngine;
  }

  function chunk(arr, size) {
    const out = [];
    for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
    return out;
  }

  /* ---------- Renderizadores de Gráficos Clean (Canvas White #FFFFFF) ---------- */
  function createChartCanvas(w = 1600, h = 720) {
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, w, h);
    return { cv, ctx, w, h };
  }

  function drawAxesAndGrid(ctx, { padL, padT, plotW, plotH, maxVal, steps = 5, years }) {
    ctx.strokeStyle = "#E5E7EB";
    ctx.lineWidth = 1.5;
    ctx.font = "600 20px 'Outfit', Arial, sans-serif";
    ctx.fillStyle = "#374151";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";

    for (let i = 0; i <= steps; i++) {
      const val = Math.round((maxVal * i) / steps);
      const y = padT + plotH - (plotH * i) / steps;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      ctx.fillText(String(val), padL - 14, y);
    }

    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + plotH);
    ctx.lineTo(padL + plotW, padT + plotH);
    ctx.stroke();

    const slotW = plotW / Math.max(1, years.length);
    ctx.fillStyle = "#111827";
    ctx.font = "700 20px 'Outfit', Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    years.forEach((yr, i) => {
      const cx = padL + slotW * i + slotW / 2;
      ctx.fillText(String(yr), cx, padT + plotH + 14);
    });

    return slotW;
  }

  function drawVerticalMarker(ctx, { x, padT, plotH, label, color = "#DC2626", topOffset = 6 }) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(x, padT);
    ctx.lineTo(x, padT + plotH);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = color;
    ctx.font = "700 18px 'Outfit', Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(label, x, padT - topOffset);
    ctx.restore();
  }

  function renderF39RankChartPng(sim, years) {
    const Eng = getEng();
    const { cv, ctx, w, h } = createChartCanvas(1600, 720);
    const padL = 86, padR = 40, padT = 84, padB = 82;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const rows = sim.f39Yearly.filter(r => years.includes(r.year));
    const activeRanks = Eng.filterNonZeroRanks(rows, sim.groupTenentes);
    const maxY = Math.max(
      10,
      ...rows.map(r => Math.max(r.totalPilots, r.fleet.qtMaxSupported)),
      10
    );
    const niceMax = Math.ceil(maxY / 10) * 10;
    const slotW = drawAxesAndGrid(ctx, { padL, padT, plotW, plotH, maxVal: niceMax, years: rows.map(r => r.year) });

    // Barras Empilhadas por Posto (omitindo postos zerados)
    const barW = Math.min(54, slotW * 0.62);
    rows.forEach((r, idx) => {
      const x = padL + idx * slotW + (slotW - barW) / 2;
      let accH = 0;
      activeRanks.forEach(rk => {
        const val = r.byRank[rk] || 0;
        if (val <= 0) return;
        const segH = (val / niceMax) * plotH;
        const y = padT + plotH - accH - segH;
        ctx.fillStyle = RANK_COLORS[rk] || "#2563EB";
        ctx.fillRect(x, y, barW, segH);
        if (segH >= 24) {
          ctx.fillStyle = "#FFFFFF";
          ctx.font = "700 16px 'Outfit', Arial, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(val), x + barW / 2, y + segH / 2);
        }
        accH += segH;
      });
      // Total no topo da barra
      ctx.fillStyle = "#000000";
      ctx.font = "800 19px 'Outfit', Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(String(r.totalPilots), x + barW / 2, padT + plotH - accH - 6);
    });

    // Linha de Capacidade Máxima Suportada (Logística)
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 3;
    ctx.beginPath();
    rows.forEach((r, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const cy = padT + plotH - (r.fleet.qtMaxSupported / niceMax) * plotH;
      if (idx === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    });
    ctx.stroke();

    // Marcadores verticais (Início A-29 / Biposto + 2ª Base)
    const a29Yr = sim.actualFirstA29Year || sim.effectivePfoYear;
    const a29Idx = rows.findIndex(r => r.year === a29Yr);
    if (a29Idx >= 0) {
      drawVerticalMarker(ctx, {
        x: padL + a29Idx * slotW + slotW / 2,
        padT,
        plotH,
        label: `Início A-29 (${a29Yr})`,
        color: "#D97706",
        topOffset: 28
      });
    }
    const b2Yr = sim.secondBase.openingYear;
    const b2Idx = rows.findIndex(r => r.year === b2Yr);
    if (b2Idx >= 0) {
      drawVerticalMarker(ctx, {
        x: padL + b2Idx * slotW + slotW / 2,
        padT,
        plotH,
        label: `2ª Base (${b2Yr})`,
        color: "#059669",
        topOffset: 6
      });
    }

    // Legenda limpa no topo esquerdo
    let lx = padL;
    const ly = 24;
    activeRanks.forEach(rk => {
      ctx.fillStyle = RANK_COLORS[rk] || "#2563EB";
      ctx.fillRect(lx, ly - 10, 18, 18);
      ctx.fillStyle = "#111827";
      ctx.font = "700 18px 'Outfit', Arial, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const lbl = Eng.RANK_LABELS[rk] || rk;
      ctx.fillText(lbl, lx + 24, ly);
      lx += 48 + ctx.measureText(lbl).width;
    });
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(lx + 10, ly);
    ctx.lineTo(lx + 36, ly);
    ctx.stroke();
    ctx.fillStyle = "#111827";
    ctx.fillText("Teto Logístico (QT Máx)", lx + 44, ly);

    return cv.toDataURL("image/png");
  }

  function renderOriginChartPng(sim, years) {
    const { cv, ctx, w, h } = createChartCanvas(1600, 720);
    const padL = 86, padR = 40, padT = 84, padB = 82;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const rows = sim.f39Yearly.filter(r => years.includes(r.year));
    const maxY = Math.max(10, ...rows.map(r => r.totalPilots));
    const niceMax = Math.ceil(maxY / 10) * 10;
    const slotW = drawAxesAndGrid(ctx, { padL, padT, plotW, plotH, maxVal: niceMax, years: rows.map(r => r.year) });
    const barW = Math.min(54, slotW * 0.62);

    rows.forEach((r, idx) => {
      const x = padL + idx * slotW + (slotW - barW) / 2;
      const vF5 = r.byOrigin["F-5"] || 0;
      const vA29 = r.byOrigin["A-29"] || 0;
      const hF5 = (vF5 / niceMax) * plotH;
      const hA29 = (vA29 / niceMax) * plotH;

      if (vF5 > 0) {
        ctx.fillStyle = "#1E3A8A";
        ctx.fillRect(x, padT + plotH - hF5, barW, hF5);
        if (hF5 >= 24) {
          ctx.fillStyle = "#FFFFFF";
          ctx.font = "700 17px 'Outfit', Arial, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(vF5), x + barW / 2, padT + plotH - hF5 / 2);
        }
      }
      if (vA29 > 0) {
        ctx.fillStyle = "#0D9488";
        ctx.fillRect(x, padT + plotH - hF5 - hA29, barW, hA29);
        if (hA29 >= 24) {
          ctx.fillStyle = "#FFFFFF";
          ctx.font = "700 17px 'Outfit', Arial, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(vA29), x + barW / 2, padT + plotH - hF5 - hA29 / 2);
        }
      }
      const inTxt = (r.intakeF5 || r.intakeA29) ? `+${r.intakeF5}/${r.intakeA29}` : "";
      ctx.fillStyle = "#000000";
      ctx.font = "800 18px 'Outfit', Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(`${r.totalPilots}${inTxt ? ` (${inTxt})` : ""}`, x + barW / 2, padT + plotH - hF5 - hA29 - 6);
    });

    const a29Yr = sim.actualFirstA29Year || sim.effectivePfoYear;
    const a29Idx = rows.findIndex(r => r.year === a29Yr);
    if (a29Idx >= 0) {
      drawVerticalMarker(ctx, {
        x: padL + a29Idx * slotW + slotW / 2,
        padT,
        plotH,
        label: `Entrada A-29 (${a29Yr})`,
        color: "#0D9488",
        topOffset: 10
      });
    }

    // Legenda
    let lx = padL;
    const items = [
      { color: "#1E3A8A", label: "Efetivo Origem F-5" },
      { color: "#0D9488", label: "Efetivo Origem A-29" }
    ];
    items.forEach(it => {
      ctx.fillStyle = it.color;
      ctx.fillRect(lx, 14, 18, 18);
      ctx.fillStyle = "#111827";
      ctx.font = "700 18px 'Outfit', Arial, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(it.label, lx + 26, 23);
      lx += 60 + ctx.measureText(it.label).width;
    });
    ctx.fillStyle = "#4B5563";
    ctx.font = "600 16px 'Outfit', Arial, sans-serif";
    ctx.fillText("Rótulo superior: Total (+Entradas F-5 / A-29)", lx + 12, 23);

    return cv.toDataURL("image/png");
  }

  /**
   * Respeita o Filtro de Series do Grafico 3 salvo no cenario
   * (`scenario.chartSeriesHidden.chart3`), para que a exportacao e o Estudio de
   * Relatorios mostrem exatamente as barras que o usuario deixou visiveis.
   */
  function chart3Visible(sim, key) {
    const Eng = getEng();
    if (!Eng || typeof Eng.getHiddenChartSeries !== "function") return true;
    return !Eng.getHiddenChartSeries(sim.scenario, "chart3").includes(String(key));
  }

  /** O efetivo ativo so e plotado se ao menos uma serie de composicao estiver visivel. */
  function chart3ActiveVisible(sim) {
    const Eng = getEng();
    if (!Eng || typeof Eng.getHiddenChartSeries !== "function") return true;
    const hidden = Eng.getHiddenChartSeries(sim.scenario, "chart3");
    const groups = ["role:operational", "role:pfo", "role:op", "role:cmt"];
    return groups.some(k => !hidden.includes(k));
  }

  function renderF5ImpactChartPng(sim, years) {
    const { cv, ctx, w, h } = createChartCanvas(1600, 720);
    const padL = 86, padR = 40, padT = 84, padB = 82;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const rows = sim.f5Yearly.filter(r => years.includes(r.year));

    const showActive = chart3ActiveVisible(sim);
    const showDrain = chart3Visible(sim, "drainedToF39");
    const showExits = chart3Visible(sim, "naturalExits");
    const showPfo = chart3Visible(sim, "suggestedPfos");
    const showTarget = chart3Visible(sim, "qtTarget");

    /* Eixo Y reescalado apenas com as series visiveis. */
    const maxY = Math.max(5, ...rows.map(r => Math.max(
      showActive ? r.activeCount : 0,
      showTarget ? r.qtTarget : 0,
      showDrain ? r.drainedToF39 : 0,
      showExits ? r.naturalExits : 0,
      showPfo ? r.suggestedPfos : 0
    )));
    const niceMax = Math.ceil(maxY / 5) * 5;
    const slotW = drawAxesAndGrid(ctx, { padL, padT, plotW, plotH, maxVal: niceMax, years: rows.map(r => r.year) });
    const barW = Math.min(22, slotW * 0.2);

    const series = [
      { on: showActive, color: "#1D4ED8", label: "Efetivo Ativo F-5", get: r => r.activeCount },
      { on: showExits, color: "#475569", label: "Saida Natural (5o ano)", get: r => r.naturalExits },
      { on: showDrain, color: "#DC2626", label: "Drenados p/ F-39", get: r => r.drainedToF39 },
      { on: showPfo, color: "#D97706", label: "PFOs Sugeridos F-5", get: r => r.suggestedPfos }
    ].filter(sr => sr.on);

    rows.forEach((r, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const groupW = series.length * barW;
      let bx = cx - groupW / 2;
      series.forEach(sr => {
        const val = Number(sr.get(r)) || 0;
        const bh = (val / niceMax) * plotH;
        if (bh > 0) {
          ctx.fillStyle = sr.color;
          ctx.fillRect(bx, padT + plotH - bh, barW, bh);
          ctx.fillStyle = "#111827";
          ctx.font = "700 14px 'Outfit', Arial, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "bottom";
          ctx.fillText(String(val), bx + barW / 2, padT + plotH - bh - 4);
        }
        bx += barW;
      });
    });

    if (showTarget) {
      ctx.strokeStyle = "#059669";
      ctx.lineWidth = 3;
      ctx.beginPath();
      rows.forEach((r, idx) => {
        const cx = padL + idx * slotW + slotW / 2;
        const cy = padT + plotH - (r.qtTarget / niceMax) * plotH;
        if (idx === 0) ctx.moveTo(cx, cy);
        else ctx.lineTo(cx, cy);
      });
      ctx.stroke();
    }

    let lx = padL;
    series.map(sr => ({ color: sr.color, label: sr.label }))
      .concat(showTarget ? [{ color: "#059669", label: "QT Alvo F-5 (Linha)", line: true }] : [])
      .forEach(it => {
        if (it.line) {
          ctx.strokeStyle = it.color;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(lx, 23);
          ctx.lineTo(lx + 24, 23);
          ctx.stroke();
        } else {
          ctx.fillStyle = it.color;
          ctx.fillRect(lx, 14, 18, 18);
        }
        ctx.fillStyle = "#111827";
        ctx.font = "700 17px 'Outfit', Arial, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(it.label, lx + 28, 23);
        lx += 54 + ctx.measureText(it.label).width;
      });

    return cv.toDataURL("image/png");
  }

  function renderExpCurveChartPng(sim, years) {
    const Eng = getEng();
    const { cv, ctx, w, h } = createChartCanvas(1600, 720);
    const padL = 86, padR = 40, padT = 84, padB = 82;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const rows = sim.f39Yearly.filter(r => years.includes(r.year));
    const maxY = Math.max(10, ...rows.map(r => r.totalPilots));
    const niceMax = Math.ceil(maxY / 10) * 10;
    const slotW = drawAxesAndGrid(ctx, { padL, padT, plotW, plotH, maxVal: niceMax, years: rows.map(r => r.year) });
    const barW = Math.min(54, slotW * 0.62);
    const bandColors = ["#94A3B8", "#38BDF8", "#2563EB", "#1D4ED8", "#0F766E", "#111827"];

    rows.forEach((r, idx) => {
      const x = padL + idx * slotW + (slotW - barW) / 2;
      let acc = 0;
      Eng.EXP_BANDS.forEach((b, bi) => {
        const val = r.expBands[b.id] || 0;
        if (val <= 0) return;
        const segH = (val / niceMax) * plotH;
        const y = padT + plotH - acc - segH;
        ctx.fillStyle = bandColors[bi] || "#2563EB";
        ctx.fillRect(x, y, barW, segH);
        acc += segH;
      });
    });

    let lx = padL;
    Eng.EXP_BANDS.forEach((b, bi) => {
      ctx.fillStyle = bandColors[bi];
      ctx.fillRect(lx, 14, 18, 18);
      ctx.fillStyle = "#111827";
      ctx.font = "700 17px 'Outfit', Arial, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(b.label, lx + 24, 23);
      lx += 48 + ctx.measureText(b.label).width;
    });

    return cv.toDataURL("image/png");
  }

  /* ---------- Construtor Único de Slides Clean (Single Source of Truth) ---------- */
  function buildSlideDeck(sim, selection, horizonYears) {
    const Eng = getEng();
    const sc = sim.scenario;
    const years = Array.isArray(horizonYears) && horizonYears.length ? horizonYears : sim.years;
    const sel = selection || {};
    const slides = [];

    // Capa Obrigatória Clean
    slides.push({
      kind: "cover",
      kicker: "ESTUDO DE EVOLUÇÃO DO QUADRO DE TRIPULANTES · F-39 GRIPEN & F-5",
      title: `Planejamento Estratégico QT F-39 — ${sc.name}`,
      subtitle: `Horizonte ${years[0]}–${years[years.length - 1]} | Atraso do Biposto: ${sc.bipostoDelayYears || 0} ano(s) (Início A-29: ${sim.effectivePfoYear})`,
      metaLines: [
        `QT F-39 (${years[0]} → ${years[years.length - 1]}): ${sim.f39Yearly.find(r => r.year === years[0])?.totalPilots || 0} → ${sim.f39Yearly.find(r => r.year === years[years.length - 1])?.totalPilots || 0} pilotos`,
        `Abertura 2ª Base F-39: ${sim.secondBase.openingYear || "Não atingido no horizonte"} | Drenagem Total F-5: ${sim.kpis.totalDrainedF5} piloto(s)`,
        `Gerado em ${new Date().toLocaleDateString("pt-BR")} · My Plan Super Admin`
      ]
    });

    if (sel.premises) {
      const tmpp = Eng.getCareerMilestones(sc.tmpp);
      slides.push({
        kind: "summary",
        sectionTag: "PREMISSAS & CENÁRIO",
        title: `Premissas Estruturais — ${sc.name}`,
        kpis: [
          { label: "Atraso Biposto", value: `${sc.bipostoDelayYears || 0} ano(s)`, sub: `Modo: ${sc.bipostoDelayMode === "origin_only" ? "Isolar Origem" : "Impacto Completo"}` },
          { label: "Início Efetivo A-29", value: String(sim.effectivePfoYear), sub: `Base ${sc.basePfoYear} + ${sc.bipostoDelayYears || 0}a` },
          { label: "Banda F-39 (h/pil)", value: `${sc.minHoursPerPilot}–${sc.idealMaxHoursPerPilot}h`, sub: `Permanência: ${sc.f39StandardStayYears} anos` },
          { label: "2ª Base F-39", value: sim.secondBase.openingYear ? String(sim.secondBase.openingYear) : "N/A", sub: `Critério: ${sc.secondBase.criteriaMode}` }
        ],
        bullets: [
          `Carreira FAB (TMPP): 2T (${tmpp.t2}a), 1T (${tmpp.t1}a, promo +${tmpp.promo1tcp}), CP (${tmpp.cp}a, promo +${tmpp.promocpmj}), MJ (${tmpp.mj}a, promo +${tmpp.promomjtc}), TC (${tmpp.tc}a, promo +${tmpp.promotccl}).`,
          `Virada de Ano: Oficiais em ano de promoção de fim de ano computam no posto anterior até 31/dez, assumindo o novo posto no ano seguinte.`,
          `F-5 Vasos Comunicantes: Permanência padrão ${sc.f5StandardStayYears} anos (5º ano é o último); Liderança (CMT/OP) com saída própria e isenta de PFO.`,
          `Meta Hierárquica F-39 (${sc.pyramidMode === "ratio" ? "Proporção Direta" : "Porcentagem"}): ${Object.entries(sim.pyramidTargets).filter(([, v]) => v > 0).map(([k, v]) => `${Eng.RANK_LABELS[k] || k}: ${v}%`).join(" · ")}.`,
          sim.bottlenecks.length ? `Alertas de Gargalo Detectados: ${sim.bottlenecks.length} ocorrência(s) no fluxo F-5 → F-39.` : `Fluxo F-5 → F-39 sem gargalos de disponibilidade no cenário.`
        ]
      });
    }

    if (sel.chartRank) {
      slides.push({
        kind: "chart",
        sectionTag: "QUADRO DE TRIPULANTES F-39",
        title: `F-39: Pilotos por Posto × Ano (${years[0]}–${years[years.length - 1]})`,
        lead: `Postos zerados ocultados automaticamente. Linha preta indica Teto Logístico suportado pelas aeronaves (${sc.minHoursPerPilot}h/piloto).`,
        fullImageDataUrl: renderF39RankChartPng(sim, years)
      });
    }

    if (sel.chartOrigin) {
      slides.push({
        kind: "chart",
        sectionTag: "COMPOSIÇÃO DE ORIGENS",
        title: `F-39: Origem dos Pilotos (F-5 vs. A-29) & Marco do A-29`,
        lead: `Início efetivo de ingresso via A-29: ${sim.actualFirstA29Year || sim.effectivePfoYear}. Rótulos superiores indicam Total (+Entradas F-5 / A-29).`,
        fullImageDataUrl: renderOriginChartPng(sim, years)
      });
    }

    if (sel.chartF5) {
      slides.push({
        kind: "chart",
        sectionTag: "IMPACTO NOS ESQUADRÕES DE F-5",
        title: `F-5: Efetivo Ativo, Drenagem para o F-39 & PFOs Sugeridos`,
        lead: `Total drenado para o F-39 no horizonte: ${sim.kpis.totalDrainedF5} piloto(s). PFOs sugeridos (2027–2035): ${sim.kpis.totalSuggestedPfosF5}.`,
        fullImageDataUrl: renderF5ImpactChartPng(sim, years)
      });
    }

    if (sel.matrices) {
      const mYears = years.slice(0, 11); // até 11 colunas anuais por slide para legibilidade executiva
      const headers = ["Turma AFA", "Origem", ...mYears.map(String), "Total"];
      const rows = sim.turmaMatrix.map(tm => [
        String(tm.turmaAfa),
        tm.primaryOrigin,
        ...mYears.map(y => (tm.cells[y]?.count > 0 ? String(tm.cells[y].count) : "")),
        String(tm.totalUnique)
      ]);
      chunk(rows, 17).forEach((part, pi, all) => {
        slides.push({
          kind: "table",
          sectionTag: "MATRIZ DE ESCALONAMENTO",
          title: `Matriz Turma AFA × Ano — F-39${all.length > 1 ? ` (${pi + 1}/${all.length})` : ""}`,
          lead: sim.skippedTurmas.length ? `Atenção — Turma(s) pulada(s): ${sim.skippedTurmas.join(", ")}.` : "Escalonamento contínuo de turmas AFA no F-39.",
          table: { headers, rows: part, compact: true }
        });
      });

      const evHeaders = ["Turma", ...mYears.map(String)];
      const evRows = sim.evolutionBlocks.map(eb => [
        String(eb.turmaAfa),
        ...mYears.map(y => {
          const c = eb.cells[y];
          return c && c.activeCount > 0 ? `${c.stageLabel} (${c.activeCount})` : "";
        })
      ]);
      chunk(evRows, 17).forEach((part, pi, all) => {
        slides.push({
          kind: "table",
          sectionTag: "EVOLUÇÃO DE POSTOS",
          title: `Evolução de Postos por Bloco/Turma${all.length > 1 ? ` (${pi + 1}/${all.length})` : ""}`,
          lead: "Anos de promoção (ex: 1T/CP, CP/MJ, MJ/TC) contam no posto anterior até a virada do ano.",
          table: { headers: evHeaders, rows: part, compact: true }
        });
      });
    }

    if (sel.schedule) {
      const headers = ["Ano", "ANV (M/B)", "Esforço F-39", "In F-5/A-29", "QT F-39", "h/Pil", "QT Alvo F-5", "Efet. F-5", "Dren. F-39", "PFO Sug./Plan"];
      const rows = sim.consolidatedSchedule
        .filter(r => years.includes(r.year))
        .map(r => [
          String(r.year),
          `${r.f39.fleet.totalAnv} (${r.f39.fleet.mono}/${r.f39.fleet.bi})`,
          `${r.f39.fleet.totalHours}h`,
          `${r.f39.intakeF5}/${r.f39.intakeA29}`,
          String(r.f39.totalPilots),
          `${r.f39.realHoursPerPilot}h`,
          String(r.f5.qtTarget),
          String(r.f5.activeCount),
          String(r.f5.drainedToF39),
          `${r.f5.suggestedPfos}/${r.f5.plannedPfos}`
        ]);
      chunk(rows, 16).forEach((part, pi, all) => {
        slides.push({
          kind: "table",
          sectionTag: "CRONOGRAMA CONSOLIDADO",
          title: `Cronograma Consolidado Ano a Ano (F-39 + F-5)${all.length > 1 ? ` (${pi + 1}/${all.length})` : ""}`,
          table: { headers, rows: part, compact: true }
        });
      });
    }

    if (sel.secondBase) {
      const sb = sim.secondBase;
      const rows = sb.timeline.map(r => [
        String(r.year),
        String(r.totalPilots),
        `${r.base1.pilots} pil (${r.base1.origin["F-5"]} F-5 / ${r.base1.origin["A-29"]} A-29)`,
        `${r.base2.pilots} pil (${r.base2.origin["F-5"]} F-5 / ${r.base2.origin["A-29"]} A-29)`,
        sb.splitScope === "full" ? `${r.base1.totalAnv} ANV / ${r.base1.hours}h` : "Pilotos apenas",
        sb.splitScope === "full" ? `${r.base2.totalAnv} ANV / ${r.base2.hours}h` : "Pilotos apenas"
      ]);
      slides.push({
        kind: "table",
        sectionTag: "EXPANSÃO OPERACIONAL",
        title: `Estudo da 2ª Base de F-39 — Abertura: ${sb.openingYear || "Não atingido"}`,
        lead: sb.bipostoSensitivity?.message ? `${sb.triggerReason} ${sb.bipostoSensitivity.message}` : sb.triggerReason,
        table: {
          headers: ["Ano", "QT Total", "1ª Base (Pilotos/Origem)", "2ª Base (Pilotos/Origem)", "1ª Base (Frota)", "2ª Base (Frota)"],
          rows: rows.length ? rows : [["—", "—", "Critério não atingido no horizonte", "—", "—", "—"]],
          compact: true
        }
      });
    }

    if (sel.experience) {
      slides.push({
        kind: "chart",
        sectionTag: "EXPERIÊNCIA OPERACIONAL",
        title: `Curva de Experiência Acumulada no F-39 (${years[0]}–${years[years.length - 1]})`,
        lead: "Distribuição do efetivo ativo do F-39 por faixas de horas acumuladas no projeto.",
        fullImageDataUrl: renderExpCurveChartPng(sim, years)
      });
    }

    if (sel.rosters) {
      const f5Headers = ["UAE", "Nome de Guerra", "Turma", "Posto 26", "Prorrog.", "Papel/Status", "Saída / Destino"];
      const f5Rows = sim.f5RosterResolved.map(p => [
        p.uae,
        p.warName || p.fullName,
        String(p.turmaAfa),
        p.stageLabel2026,
        `+${p.prorrogacaoAnos || 0}a`,
        [p.isComandante ? "CMT" : "", p.isOperacoes ? "OP" : "", p.isPfo2026 ? "PFO" : "", p.isNaoOrganico ? "Não Org." : ""].filter(Boolean).join(", ") || "Operacional",
        p.exitReason
      ]);
      chunk(f5Rows, 16).forEach((part, pi, all) => {
        slides.push({
          kind: "table",
          sectionTag: "RELAÇÃO NOMINAL F-5",
          title: `Relação Nominal F-5 (${pi + 1}/${all.length})`,
          table: { headers: f5Headers, rows: part, compact: true }
        });
      });

      const f39Headers = ["Identificação", "Turma AFA", "Posto 2026", "Origem", "Entrada", "Saída Prev.", "Papel"];
      const f39Rows = sim.f39BaseResolved.map(p => [
        p.warName || p.id,
        String(p.turmaAfa),
        p.stageLabel2026,
        p.origin,
        String(p.entryYear),
        String(p.expectedExitYear || ""),
        [p.isComandante ? "Comandante" : "", p.isOperacoes ? "Operações" : "", p.isPfo ? "PFO" : ""].filter(Boolean).join(", ") || "Operacional"
      ]);
      slides.push({
        kind: "table",
        sectionTag: "ESPELHO 1º GDA (2026)",
        title: "Espelho Base 2026 — 1º GDA (F-39)",
        table: { headers: f39Headers, rows: f39Rows, compact: true }
      });
    }

    return slides;
  }

  /* ---------- Renderização de Slide 16:9 em Canvas Branco (#FFFFFF) p/ PDF ---------- */
  function loadImageObj(src) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function wrapLines(ctx, text, maxW) {
    const words = String(text || "").split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = "";
    words.forEach(w => {
      const test = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(test).width <= maxW) cur = test;
      else {
        if (cur) lines.push(cur);
        cur = w;
      }
    });
    if (cur) lines.push(cur);
    return lines;
  }

  async function renderSlideToCleanWhiteCanvas(sl, idx, totalSlides, footerLeft) {
    const W = 1920;
    const H = 1080;
    const padX = 110;
    const contentW = W - padX * 2;
    const cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext("2d");
    const font = "'Outfit', Arial, sans-serif";

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = "top";

    const drawFooter = () => {
      ctx.fillStyle = "#E5E7EB";
      ctx.fillRect(padX, H - 88, contentW, 2);
      ctx.font = `500 20px ${font}`;
      ctx.fillStyle = "#6B7280";
      ctx.textAlign = "left";
      ctx.fillText(footerLeft, padX, H - 66);
      ctx.textAlign = "right";
      ctx.fillText(`Slide ${idx + 1} / ${totalSlides}`, W - padX, H - 66);
      ctx.textAlign = "left";
    };

    if (sl.kind === "cover" || idx === 0) {
      ctx.fillStyle = "#111827";
      ctx.fillRect(padX, 110, 220, 8);
      if (sl.kicker) {
        ctx.font = `700 20px ${font}`;
        ctx.fillStyle = "#6B7280";
        ctx.fillText(String(sl.kicker).toUpperCase(), padX, 150);
      }
      ctx.font = `800 60px ${font}`;
      ctx.fillStyle = "#000000";
      let ty = 225;
      wrapLines(ctx, sl.title || "Planejamento QT F-39", contentW).slice(0, 3).forEach(ln => {
        ctx.fillText(ln, padX, ty);
        ty += 76;
      });
      ctx.fillStyle = "#E5E7EB";
      ctx.fillRect(padX, 510, contentW, 2);
      let sy = 555;
      if (sl.subtitle) {
        ctx.font = `700 28px ${font}`;
        ctx.fillStyle = "#111827";
        wrapLines(ctx, sl.subtitle, contentW).forEach(ln => {
          ctx.fillText(ln, padX, sy);
          sy += 40;
        });
        sy += 18;
      }
      ctx.font = `500 24px ${font}`;
      ctx.fillStyle = "#4B5563";
      (sl.metaLines || []).forEach(ln => {
        ctx.fillText(ln, padX, sy);
        sy += 38;
      });
      drawFooter();
      return cv;
    }

    if (sl.sectionTag) {
      ctx.font = `700 18px ${font}`;
      ctx.fillStyle = "#6B7280";
      ctx.fillText(String(sl.sectionTag).toUpperCase(), padX, 54);
    }
    ctx.font = `800 40px ${font}`;
    ctx.fillStyle = "#000000";
    ctx.fillText(sl.title || `Slide ${idx + 1}`, padX, sl.sectionTag ? 86 : 68);
    ctx.fillStyle = "#E5E7EB";
    ctx.fillRect(padX, 154, contentW, 2);

    let y = 182;
    if (Array.isArray(sl.kpis) && sl.kpis.length) {
      const kpis = sl.kpis.slice(0, 4);
      const gap = 28;
      const cw = (contentW - gap * (kpis.length - 1)) / kpis.length;
      const ch = 138;
      kpis.forEach((kp, ki) => {
        const kx = padX + ki * (cw + gap);
        ctx.fillStyle = "#F9FAFB";
        ctx.fillRect(kx, y, cw, ch);
        ctx.strokeStyle = "#E5E7EB";
        ctx.lineWidth = 2;
        ctx.strokeRect(kx, y, cw, ch);
        ctx.font = `700 17px ${font}`;
        ctx.fillStyle = "#6B7280";
        ctx.fillText(String(kp.label || "").toUpperCase(), kx + 20, y + 18);
        ctx.font = `800 34px ${font}`;
        ctx.fillStyle = "#000000";
        ctx.fillText(String(kp.value ?? "—"), kx + 20, y + 50);
        if (kp.sub) {
          ctx.font = `500 17px ${font}`;
          ctx.fillStyle = "#4B5563";
          ctx.fillText(String(kp.sub).slice(0, 38), kx + 20, y + 100);
        }
      });
      y += ch + 30;
    }

    if (sl.lead) {
      ctx.font = `500 22px ${font}`;
      ctx.fillStyle = "#111827";
      wrapLines(ctx, sl.lead, contentW).slice(0, 2).forEach(ln => {
        ctx.fillText(ln, padX, y);
        y += 32;
      });
      y += 12;
    }

    if (sl.fullImageDataUrl) {
      const img = await loadImageObj(sl.fullImageDataUrl);
      if (img) {
        const boxH = (H - 110) - y;
        const scale = Math.min(contentW / img.width, boxH / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        const dx = padX + (contentW - dw) / 2;
        ctx.drawImage(img, dx, y, dw, dh);
        ctx.strokeStyle = "#E5E7EB";
        ctx.lineWidth = 2;
        ctx.strokeRect(dx, y, dw, dh);
      }
    } else if (sl.table && Array.isArray(sl.table.headers)) {
      const headers = sl.table.headers;
      const rows = sl.table.rows || [];
      const colW = contentW / Math.max(1, headers.length);
      const maxTblH = (H - 110) - y;
      const rowH = Math.min(48, Math.max(32, Math.floor(maxTblH / (rows.length + 1))));

      ctx.fillStyle = "#F3F4F6";
      ctx.fillRect(padX, y, contentW, rowH);
      ctx.strokeStyle = "#E5E7EB";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(padX, y, contentW, rowH);
      ctx.font = `700 ${headers.length > 9 ? 16 : 18}px ${font}`;
      ctx.fillStyle = "#000000";
      headers.forEach((hd, ci) => {
        ctx.fillText(String(hd), padX + ci * colW + 10, y + Math.max(8, (rowH - 20) / 2));
      });
      y += rowH;

      ctx.font = `500 ${headers.length > 9 ? 15 : 17}px ${font}`;
      rows.slice(0, 18).forEach((rw, ri) => {
        ctx.fillStyle = ri % 2 === 1 ? "#F9FAFB" : "#FFFFFF";
        ctx.fillRect(padX, y, contentW, rowH);
        ctx.strokeStyle = "#E5E7EB";
        ctx.strokeRect(padX, y, contentW, rowH);
        ctx.fillStyle = "#111827";
        headers.forEach((_, ci) => {
          const val = String(rw[ci] ?? "");
          ctx.fillText(val.slice(0, headers.length > 9 ? 18 : 28), padX + ci * colW + 10, y + Math.max(7, (rowH - 18) / 2));
        });
        y += rowH;
      });
    } else if (Array.isArray(sl.bullets)) {
      ctx.font = `500 24px ${font}`;
      ctx.fillStyle = "#111827";
      sl.bullets.forEach(b => {
        wrapLines(ctx, b, contentW - 40).forEach((ln, li) => {
          if (y < H - 115) {
            ctx.fillText(li === 0 ? `•  ${ln}` : `   ${ln}`, padX + 8, y);
            y += 35;
          }
        });
        y += 10;
      });
    }

    drawFooter();
    return cv;
  }

  function dataUrlToBytes(dataUrl) {
    const b64 = String(dataUrl).split(",")[1] || "";
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  function buildWidescreenPdfBlob(canvases) {
    const pageW = 960;
    const pageH = 540;
    const enc = new TextEncoder();
    const chunks = [];
    let offset = 0;
    const offsets = [0];

    const pushBytes = (u8) => { chunks.push(u8); offset += u8.length; };
    const pushStr = (s) => pushBytes(enc.encode(s));

    pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");
    const n = canvases.length;
    const pagesObjId = 2;
    const firstPageObjId = 3;
    const pageIds = Array.from({ length: n }, (_, i) => firstPageObjId + i * 3);

    offsets[1] = offset;
    pushStr(`1 0 obj\n<< /Type /Catalog /Pages ${pagesObjId} 0 R >>\nendobj\n`);
    offsets[2] = offset;
    pushStr(`2 0 obj\n<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(" ")}] /Count ${n} >>\nendobj\n`);

    for (let i = 0; i < n; i++) {
      const cv = canvases[i];
      const jpegBytes = dataUrlToBytes(cv.toDataURL("image/jpeg", 0.92));
      const pId = firstPageObjId + i * 3;
      const cId = pId + 1;
      const imId = pId + 2;
      offsets[pId] = offset;
      pushStr(`${pId} 0 obj\n<< /Type /Page /Parent ${pagesObjId} 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 ${imId} 0 R >> >> /Contents ${cId} 0 R >>\nendobj\n`);
      const contentStream = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
      offsets[cId] = offset;
      pushStr(`${cId} 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);
      offsets[imId] = offset;
      pushStr(`${imId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`);
      pushBytes(jpegBytes);
      pushStr("\nendstream\nendobj\n");
    }

    const xrefOffset = offset;
    const totalObjs = 2 + n * 3 + 1;
    pushStr(`xref\n0 ${totalObjs}\n0000000000 65535 f \n`);
    for (let id = 1; id < totalObjs; id++) {
      pushStr(`${String(offsets[id] || 0).padStart(10, "0")} 00000 n \n`);
    }
    pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
    return new Blob(chunks, { type: "application/pdf" });
  }

  function triggerDownloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function exportPptx(sim, selection, horizonYears) {
    const slides = buildSlideDeck(sim, selection, horizonYears);
    const title = `Planejamento_QT_F39_${sim.scenario.name}`;
    const res = await fetch("/api/export/qt-planning-pptx", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: `Planejamento QT F-39 — ${sim.scenario.name}`,
        fileName: title,
        footerLeft: `Planejamento QT F-39 & F-5 · ${sim.scenario.name}`,
        slides
      })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || "Falha ao gerar PowerPoint (.pptx).");
    }
    const blob = await res.blob();
    triggerDownloadBlob(blob, `${title.replace(/[\\/:*?"<>|\s\u0000-\u001f]+/g, "_").slice(0, 64)}.pptx`);
    return slides.length;
  }

  async function exportPdf16x9(sim, selection, horizonYears) {
    const slides = buildSlideDeck(sim, selection, horizonYears);
    const footerLeft = `Planejamento QT F-39 & F-5 · ${sim.scenario.name}`;
    const canvases = [];
    for (let i = 0; i < slides.length; i++) {
      canvases.push(await renderSlideToCleanWhiteCanvas(slides[i], i, slides.length, footerLeft));
    }
    const pdfBlob = buildWidescreenPdfBlob(canvases);
    const title = `Planejamento_QT_F39_${sim.scenario.name}`;
    triggerDownloadBlob(pdfBlob, `${title.replace(/[\\/:*?"<>|\s\u0000-\u001f]+/g, "_").slice(0, 64)}.pdf`);
    return slides.length;
  }

  /* ---------- Galeria de visuais reutilizada pelo Estudio de Relatorios ----------
     Renderiza em canvas de 1600 px de largura, fundo branco #FFFFFF e tipografia
     escura de alto contraste; o PNG resultante e embutido no .docx a 16 cm.      */
  const REPORT_VISUALS = [
    { id: "chartRank", label: "Gráfico 1 — F-39: pilotos por posto × ano", caption: "Evolução do QT do F-39 por posto, com marcos do A-29 e da 2ª Base", render: (sim, years) => renderF39RankChartPng(sim, years) },
    { id: "chartOrigin", label: "Gráfico 2 — Origem dos pilotos (F-5 vs. A-29)", caption: "Transição de origem dos pilotos e marco de entrada do Biposto", render: (sim, years) => renderOriginChartPng(sim, years) },
    { id: "chartF5", label: "Gráfico 3 — Impacto no F-5: efetivo, drenagem e PFOs", caption: "Impacto das transferências ao F-39 sobre o efetivo de F-5 e a necessidade de PFOs", render: (sim, years) => renderF5ImpactChartPng(sim, years) },
    { id: "chartExp", label: "Curva de experiência acumulada", caption: "Distribuição do efetivo do F-39 por faixa de horas de voo", render: (sim, years) => renderExpCurveChartPng(sim, years) }
  ];

  function renderReportVisual(id, sim, years) {
    const found = REPORT_VISUALS.find(v => v.id === id);
    if (!found) return null;
    try {
      return found.render(sim, years);
    } catch {
      return null;
    }
  }

  window.MyPlanQtPlanningExport = {
    EXPORT_SECTIONS,
    REPORT_VISUALS,
    renderReportVisual,
    buildSlideDeck,
    exportPptx,
    exportPdf16x9
  };
})();
