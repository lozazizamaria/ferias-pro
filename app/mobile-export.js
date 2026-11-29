/* ==========================================================================
   My Plan — Central "Exportar para Celular" (Vertical 9:16 + Lote PNG/ZIP/PDF)
   Zero-dependências: Canvas 2D (1080x1920), ZIP Store (CRC-32) e PDF 1.4 nativo.
   ========================================================================== */
(() => {
  const W = 1080;
  const H = 1920;
  const MON_PT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  const PALETTE = ["#2563eb", "#0ea5e9", "#10b981", "#8b5cf6", "#f59e0b", "#ec4899", "#14b8a6", "#6366f1"];

  const $ = s => document.querySelector(s);
  const esc = s => (window.MyPlanUtils?.esc ? window.MyPlanUtils.esc(s) : String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));

  function fmtBR(iso) {
    const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
  }
  function fmtShortBR(iso) {
    const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}` : "";
  }
  function safeFileSlug(str) {
    return String(str || "myplan")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 40) || "myplan";
  }

  /* ---------- CRC-32 & ZIP STORE ZERO-DEPENDÊNCIAS ---------- */
  const CRC_TABLE = (() => {
    const tbl = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      tbl[n] = c >>> 0;
    }
    return tbl;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function buildZipBlob(files) {
    // files: [{ name: string, bytes: Uint8Array }]
    const enc = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    files.forEach(f => {
      const nameBytes = enc.encode(f.name);
      const data = f.bytes;
      const crc = crc32(data);

      const lh = new ArrayBuffer(30 + nameBytes.length);
      const dv = new DataView(lh);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(6, 0x0800, true);
      dv.setUint16(8, 0, true); // store
      dv.setUint16(10, 0, true);
      dv.setUint16(12, 0, true);
      dv.setUint32(14, crc, true);
      dv.setUint32(18, data.length, true);
      dv.setUint32(22, data.length, true);
      dv.setUint16(26, nameBytes.length, true);
      dv.setUint16(28, 0, true);
      new Uint8Array(lh, 30).set(nameBytes);
      localParts.push(new Uint8Array(lh), data);

      const ch = new ArrayBuffer(46 + nameBytes.length);
      const cdv = new DataView(ch);
      cdv.setUint32(0, 0x02014b50, true);
      cdv.setUint16(4, 20, true);
      cdv.setUint16(6, 20, true);
      cdv.setUint16(8, 0x0800, true);
      cdv.setUint16(10, 0, true);
      cdv.setUint16(12, 0, true);
      cdv.setUint16(14, 0, true);
      cdv.setUint32(16, crc, true);
      cdv.setUint32(20, data.length, true);
      cdv.setUint32(24, data.length, true);
      cdv.setUint16(28, nameBytes.length, true);
      cdv.setUint16(30, 0, true);
      cdv.setUint16(32, 0, true);
      cdv.setUint16(34, 0, true);
      cdv.setUint16(36, 0, true);
      cdv.setUint32(38, 0, true);
      cdv.setUint32(42, offset, true);
      new Uint8Array(ch, 46).set(nameBytes);
      centralParts.push(new Uint8Array(ch));

      offset += lh.byteLength + data.length;
    });

    const centralSize = centralParts.reduce((s, p) => s + p.byteLength, 0);
    const eocd = new ArrayBuffer(22);
    const edv = new DataView(eocd);
    edv.setUint32(0, 0x06054b50, true);
    edv.setUint16(4, 0, true);
    edv.setUint16(6, 0, true);
    edv.setUint16(8, files.length, true);
    edv.setUint16(10, files.length, true);
    edv.setUint32(12, centralSize, true);
    edv.setUint32(16, offset, true);
    edv.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, new Uint8Array(eocd)], { type: "application/zip" });
  }

  /* ---------- GERADOR DE PDF 1.4 BINÁRIO (PÁGINAS VERTICAIS 9:16 — 324x576pt) ---------- */
  function dataUrlToBytes(dataUrl) {
    const base64 = dataUrl.split(",")[1] || "";
    const bin = atob(base64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  function buildMobilePdfBlob(canvases) {
    // Cada página tem proporção exata 9:16 (324pt x 576pt)
    const PW = 324;
    const PH = 576;
    const enc = new TextEncoder();
    const chunks = [];
    const offsets = [0]; // obj 0 (free)
    let cursor = 0;

    const pushStr = s => {
      const b = enc.encode(s);
      chunks.push(b);
      cursor += b.length;
    };
    const pushBytes = b => {
      chunks.push(b);
      cursor += b.length;
    };

    pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

    const n = canvases.length;
    // Obj 1: Catalog, Obj 2: Pages
    // Para página i (0..n-1):
    //   pageObj = 3 + i*3
    //   contentObj = 4 + i*3
    //   imgObj = 5 + i*3
    const pageIds = [];
    for (let i = 0; i < n; i++) pageIds.push(`${3 + i * 3} 0 R`);

    offsets.push(cursor);
    pushStr(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`);

    offsets.push(cursor);
    pushStr(`2 0 obj\n<< /Type /Pages /Kids [ ${pageIds.join(" ")} ] /Count ${n} >>\nendobj\n`);

    for (let i = 0; i < n; i++) {
      const jpgBytes = dataUrlToBytes(canvases[i].toDataURL("image/jpeg", 0.92));
      const pageId = 3 + i * 3;
      const contentId = 4 + i * 3;
      const imgId = 5 + i * 3;
      const streamCmd = `q\n${PW} 0 0 ${PH} 0 0 cm\n/Im0 Do\nQ\n`;
      const streamBytes = enc.encode(streamCmd);

      offsets.push(cursor);
      pushStr(`${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`);

      offsets.push(cursor);
      pushStr(`${contentId} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`);
      pushBytes(streamBytes);
      pushStr(`\nendstream\nendobj\n`);

      offsets.push(cursor);
      pushStr(`${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpgBytes.length} >>\nstream\n`);
      pushBytes(jpgBytes);
      pushStr(`\nendstream\nendobj\n`);
    }

    const xrefOffset = cursor;
    const totalObjs = 2 + n * 3;
    pushStr(`xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`);
    for (let id = 1; id <= totalObjs; id++) {
      pushStr(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
    }
    pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

    return new Blob(chunks, { type: "application/pdf" });
  }

  /* ---------- HELPERS DE DESENHO CANVAS 2D (9:16 — 1080x1920) ---------- */
  function rrect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function truncText(ctx, txt, maxW) {
    const s = String(txt || "");
    if (ctx.measureText(s).width <= maxW) return s;
    let out = s;
    while (out.length > 1 && ctx.measureText(out + "…").width > maxW) out = out.slice(0, -1);
    return out + "…";
  }

  function createSlideCanvas(meta) {
    const cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext("2d");

    // Fundo clean premium
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, W, H);

    // Cabeçalho executivo minimalista
    const hasFilters = Array.isArray(meta.filterSummary) && meta.filterSummary.length > 0;
    const hdrH = hasFilters ? 228 : 178;
    const grad = ctx.createLinearGradient(0, 0, W, hdrH);
    grad.addColorStop(0, "#0b162c");
    grad.addColorStop(1, "#1d4ed8");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, hdrH);

    // Badge categoria
    ctx.font = "700 22px Outfit, Arial, sans-serif";
    ctx.fillStyle = "#93c5fd";
    ctx.fillText(String(meta.kicker || "MY PLAN · EXPORTAÇÃO CELULAR").toUpperCase(), 56, 54);

    // Título principal da lâmina
    ctx.font = "800 42px Outfit, Arial, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(truncText(ctx, meta.slideTitle || "Visão Geral", W - 112), 56, 108);

    // Subtítulo (Projeto + Período)
    ctx.font = "500 24px Outfit, Arial, sans-serif";
    ctx.fillStyle = "#dbeafe";
    const subLine = `${meta.projectTitle || "Projeto"}${meta.periodLabel ? ` · ${meta.periodLabel}` : ""}`;
    ctx.fillText(truncText(ctx, subLine, W - 112), 56, 148);

    // Faixa discreta de filtros ativos (omitida quando sem filtros)
    if (hasFilters) {
      rrect(ctx, 56, 168, W - 112, 42, 10);
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      ctx.fill();
      ctx.font = "600 21px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#eff6ff";
      ctx.fillText(truncText(ctx, `Filtrado por: ${meta.filterSummary.join(" · ")}`, W - 144), 72, 196);
    }

    // Rodapé discreto
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(56, H - 72, W - 112, 1.5);
    ctx.font = "600 20px Outfit, Arial, sans-serif";
    ctx.fillStyle = "#64748b";
    ctx.fillText(`${meta.appName || "My Plan"} · Emitido em ${meta.emittedAt || ""}`, 56, H - 34);
    const pageTxt = `${meta.slideIndex || 1} / ${meta.slideTotal || 1}`;
    ctx.textAlign = "right";
    ctx.fillText(pageTxt, W - 56, H - 34);
    ctx.textAlign = "left";

    return { cv, ctx, contentTop: hdrH + 34, contentBottom: H - 96 };
  }

  function drawEmptyState(ctx, top, bottom, msg) {
    const midY = (top + bottom) / 2;
    ctx.font = "600 28px Outfit, Arial, sans-serif";
    ctx.fillStyle = "#64748b";
    ctx.textAlign = "center";
    ctx.fillText(msg || "Nenhum registro encontrado neste filtro.", W / 2, midY);
    ctx.textAlign = "left";
  }

  /* ---------- RENDERIZADORES 9:16 POR TIPO DE ITEM ---------- */
  function renderDashKpisSlide(data, meta) {
    const { cv, ctx, contentTop, contentBottom } = createSlideCanvas({ ...meta, kicker: "Dashboard Executivo", slideTitle: "Indicadores-Chave (KPIs)" });
    const t = data.totals;
    const tr = data.travelRep;
    const donePct = t.totalCards > 0 ? Math.round((t.doneCards / t.totalCards) * 100) : 0;

    const kpis = [
      { lbl: "TOTAL DE CARTÕES", val: String(t.totalCards), sub: `${donePct}% concluído (${t.doneCards}/${t.totalCards})`, col: "#2563eb" },
      { lbl: "PROGRESSO MÉDIO", val: `${Math.round(t.avgProgress || 0)}%`, sub: `${t.totalCards - t.doneCards} em andamento`, col: "#0ea5e9" },
      { lbl: "VIAGENS DO PROJETO", val: String(tr.projectTotalTrips || 0), sub: `${tr.projectTotalDays || 0} dias em deslocamento`, col: "#8b5cf6" },
      { lbl: "DESTINOS ÚNICOS", val: String(tr.projectUniqueCitiesCount || 0), sub: tr.projectTopCities?.[0] ? `Top 1: ${tr.projectTopCities[0].city}` : "Sem destinos", col: "#10b981" },
      { lbl: "PRAZOS ATRASADOS", val: String(t.overdueCount || 0), sub: `${t.dueSoonCount || 0} vence(m) em 7 dias`, col: (t.overdueCount || 0) > 0 ? "#ef4444" : "#f59e0b" },
      { lbl: "RESPONSÁVEIS", val: String(data.allAssignees.length), sub: `${tr.people?.length || 0} com deslocamentos`, col: "#6366f1" }
    ];
    if ((t.totalIncome || 0) > 0 || (t.totalExpense || 0) > 0) {
      const money = v => (window.MyPlanUtils?.money ? window.MyPlanUtils.money(v) : `R$ ${Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`);
      kpis.push(
        { lbl: "RECEBIMENTOS", val: money(t.totalIncome), sub: `Liquidado: ${money(t.receivedIncome)}`, col: "#10b981" },
        { lbl: "DESPESAS & CUSTOS", val: money(t.totalExpense), sub: `Pago: ${money(t.paidExpense)}`, col: "#ef4444" }
      );
    }

    const cols = 2;
    const gap = 24;
    const cardW = (W - 112 - gap) / cols;
    const cardH = 220;
    kpis.forEach((k, i) => {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const x = 56 + c * (cardW + gap);
      const y = contentTop + r * (cardH + gap);
      if (y + cardH > contentBottom) return;
      rrect(ctx, x, y, cardW, cardH, 20);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 2;
      ctx.stroke();

      rrect(ctx, x, y, cardW, 10, 6);
      ctx.fillStyle = k.col;
      ctx.fill();

      ctx.font = "700 20px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#64748b";
      ctx.fillText(k.lbl, x + 26, y + 54);

      ctx.font = "800 54px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#0f172a";
      ctx.fillText(truncText(ctx, k.val, cardW - 52), x + 26, y + 132);

      ctx.font = "500 22px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#475569";
      ctx.fillText(truncText(ctx, k.sub, cardW - 52), x + 26, y + 182);
    });
    return cv;
  }

  function renderDashStatusSlide(data, meta) {
    const { cv, ctx, contentTop } = createSlideCanvas({ ...meta, kicker: "Dashboard Executivo", slideTitle: "Status & Saúde dos Prazos" });
    const t = data.totals;
    const total = t.totalCards || 0;
    const done = t.doneCards || 0;
    const late = t.overdueCount || 0;
    const soon = t.dueSoonCount || 0;
    const onTrack = Math.max(0, total - done - late - soon);
    const segs = [
      { label: "Concluídos", val: done, col: "#10b981" },
      { label: "Em dia", val: onTrack, col: "#38bdf8" },
      { label: "Vencem em 7 dias", val: soon, col: "#f59e0b" },
      { label: "Atrasados", val: late, col: "#ef4444" }
    ];

    const cx = W / 2;
    const cy = contentTop + 340;
    const R = 230;

    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 68;
    ctx.stroke();

    let startAng = -Math.PI / 2;
    segs.forEach(s => {
      if (!s.val || !total) return;
      const sweep = (s.val / total) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx, cy, R, startAng, startAng + sweep);
      ctx.strokeStyle = s.col;
      ctx.lineWidth = 68;
      ctx.stroke();
      startAng += sweep;
    });

    const pct = total ? Math.round((done / total) * 100) : 0;
    ctx.textAlign = "center";
    ctx.font = "800 84px Outfit, Arial, sans-serif";
    ctx.fillStyle = "#0f172a";
    ctx.fillText(`${pct}%`, cx, cy + 16);
    ctx.font = "600 28px Outfit, Arial, sans-serif";
    ctx.fillStyle = "#64748b";
    ctx.fillText(`${done} de ${total} concluídos`, cx, cy + 62);
    ctx.textAlign = "left";

    // Legenda em cards limpos
    let y = cy + R + 90;
    segs.forEach(s => {
      const sp = total ? Math.round((s.val / total) * 100) : 0;
      rrect(ctx, 56, y, W - 112, 108, 18);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(104, y + 54, 16, 0, Math.PI * 2);
      ctx.fillStyle = s.col;
      ctx.fill();

      ctx.font = "700 28px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#0f172a";
      ctx.fillText(s.label, 140, y + 64);

      ctx.textAlign = "right";
      ctx.font = "800 32px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#0f172a";
      ctx.fillText(`${s.val} (${sp}%)`, W - 88, y + 64);
      ctx.textAlign = "left";
      y += 126;
    });
    return cv;
  }

  function renderHorizontalBarsSlide(title, kicker, rows, meta) {
    const { cv, ctx, contentTop, contentBottom } = createSlideCanvas({ ...meta, kicker, slideTitle: title });
    if (!rows.length) {
      drawEmptyState(ctx, contentTop, contentBottom, "Sem dados para este gráfico no filtro atual.");
      return cv;
    }
    const maxV = Math.max(1, ...rows.map(r => r.val));
    const maxRows = Math.min(rows.length, 11);
    const rowH = Math.min(130, Math.floor((contentBottom - contentTop) / Math.max(1, maxRows)));

    let y = contentTop;
    rows.slice(0, maxRows).forEach((r, idx) => {
      const col = r.color || PALETTE[idx % PALETTE.length];
      rrect(ctx, 56, y, W - 112, rowH - 16, 16);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.font = "700 26px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#0f172a";
      ctx.fillText(truncText(ctx, r.label, W - 360), 82, y + 44);

      ctx.textAlign = "right";
      ctx.font = "800 26px Outfit, Arial, sans-serif";
      ctx.fillStyle = col;
      ctx.fillText(r.valText || String(r.val), W - 82, y + 44);
      ctx.textAlign = "left";

      const trackW = W - 164;
      const fillW = Math.max(14, Math.round((r.val / maxV) * trackW));
      rrect(ctx, 82, y + 64, trackW, 24, 12);
      ctx.fillStyle = "#e2e8f0";
      ctx.fill();

      rrect(ctx, 82, y + 64, fillW, 24, 12);
      ctx.fillStyle = col;
      ctx.fill();

      y += rowH;
    });
    return cv;
  }

  function renderMonthlySlide(data, meta) {
    const { cv, ctx, contentTop, contentBottom } = createSlideCanvas({ ...meta, kicker: "Dashboard Executivo", slideTitle: "Volume de Atividades por Mês" });
    const byMo = new Map();
    data.cards.forEach(c => {
      const iso = c.start || c.end || "";
      if (iso.length < 7) return;
      const ym = iso.slice(0, 7);
      byMo.set(ym, (byMo.get(ym) || 0) + 1);
    });
    const list = [...byMo.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-12);
    if (!list.length) {
      drawEmptyState(ctx, contentTop, contentBottom, "Sem cartões com data no filtro atual.");
      return cv;
    }
    const maxV = Math.max(1, ...list.map(([, v]) => v));
    const chartX = 72, chartW = W - 144;
    const chartTop = contentTop + 80;
    const chartH = 920;
    const baseLine = chartTop + chartH;

    // Linhas guia
    for (let g = 0; g <= 4; g++) {
      const gy = chartTop + (chartH / 4) * g;
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(chartX, gy);
      ctx.lineTo(chartX + chartW, gy);
      ctx.stroke();
    }

    const step = chartW / list.length;
    const barW = Math.min(62, step * 0.62);
    list.forEach(([ym, cnt], idx) => {
      const [yr, mo] = ym.split("-");
      const lbl = `${MON_PT[parseInt(mo, 10) - 1]}/${yr.slice(2)}`;
      const bh = Math.max(18, Math.round((cnt / maxV) * (chartH - 40)));
      const bx = chartX + idx * step + (step - barW) / 2;
      const by = baseLine - bh;

      const gr = ctx.createLinearGradient(0, by, 0, baseLine);
      gr.addColorStop(0, "#38bdf8");
      gr.addColorStop(1, "#2563eb");
      rrect(ctx, bx, by, barW, bh, 12);
      ctx.fillStyle = gr;
      ctx.fill();

      ctx.textAlign = "center";
      ctx.font = "800 24px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#0f172a";
      ctx.fillText(String(cnt), bx + barW / 2, by - 14);

      ctx.font = "600 20px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#475569";
      ctx.fillText(lbl, bx + barW / 2, baseLine + 38);
    });
    ctx.textAlign = "left";
    return cv;
  }

  function renderTimelineGanttSlide(data, meta) {
    const { cv, ctx, contentTop, contentBottom } = createSlideCanvas({ ...meta, kicker: "Timeline · Gantt", slideTitle: "Cronograma Gantt (Vertical)" });
    const dated = data.cards.filter(c => c.start).slice().sort((a, b) => String(a.start).localeCompare(String(b.start))).slice(0, 14);
    if (!dated.length) {
      drawEmptyState(ctx, contentTop, contentBottom, "Sem eventos com data para gerar o Gantt.");
      return cv;
    }
    const minT = new Date(dated[0].start + "T00:00:00").getTime();
    const maxIso = dated.reduce((m, c) => ((c.end || c.start) > m ? (c.end || c.start) : m), dated[0].start);
    const maxT = Math.max(minT + 86400000, new Date(maxIso + "T00:00:00").getTime());
    const span = maxT - minT;

    const rowH = Math.min(106, Math.floor((contentBottom - contentTop - 40) / dated.length));
    let y = contentTop + 20;
    dated.forEach((c, idx) => {
      const sT = new Date(c.start + "T00:00:00").getTime();
      const eT = new Date((c.end || c.start) + "T00:00:00").getTime();
      const trackX = 56, trackW = W - 112;
      const fx = Math.max(0, (sT - minT) / span);
      const fw = Math.max(0.08, ((eT - sT) + 86400000) / (span + 86400000));
      const bx = trackX + fx * trackW;
      const bw = Math.min(trackW - (bx - trackX), Math.max(70, fw * trackW));
      const col = data.getTypeColor(c.type) || PALETTE[idx % PALETTE.length];

      ctx.font = "700 23px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#0f172a";
      const dtTxt = `${fmtShortBR(c.start)}${c.end && c.end !== c.start ? `–${fmtShortBR(c.end)}` : ""}`;
      ctx.fillText(truncText(ctx, `${c.name || "Sem título"}`, W - 260), trackX, y + 24);
      ctx.textAlign = "right";
      ctx.font = "600 20px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#64748b";
      ctx.fillText(dtTxt, W - 56, y + 24);
      ctx.textAlign = "left";

      rrect(ctx, trackX, y + 38, trackW, 30, 10);
      ctx.fillStyle = "#e2e8f0";
      ctx.fill();

      rrect(ctx, bx, y + 38, bw, 30, 10);
      ctx.fillStyle = col;
      ctx.fill();

      y += rowH;
    });
    return cv;
  }

  function renderTimelineListSlide(title, kicker, cardsList, meta, data) {
    const { cv, ctx, contentTop, contentBottom } = createSlideCanvas({ ...meta, kicker, slideTitle: title });
    const list = cardsList.slice(0, 13);
    if (!list.length) {
      drawEmptyState(ctx, contentTop, contentBottom, "Nenhum evento encontrado neste filtro.");
      return cv;
    }
    const rowH = Math.min(116, Math.floor((contentBottom - contentTop) / list.length));
    let y = contentTop;

    // Trilho vertical
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(110, contentTop + 28);
    ctx.lineTo(110, contentTop + (list.length - 1) * rowH + 28);
    ctx.stroke();

    list.forEach((c, idx) => {
      const col = data.getTypeColor(c.type) || PALETTE[idx % PALETTE.length];
      ctx.beginPath();
      ctx.arc(110, y + 40, 14, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 4;
      ctx.stroke();

      rrect(ctx, 148, y, W - 204, rowH - 14, 16);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 2;
      ctx.stroke();

      const dt = c.start ? `${fmtShortBR(c.start)}${c.end && c.end !== c.start ? `–${fmtShortBR(c.end)}` : ""}` : "Sem prazo";
      ctx.font = "700 24px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#0f172a";
      ctx.fillText(truncText(ctx, c.name || "Sem título", W - 400), 172, y + 40);

      ctx.textAlign = "right";
      ctx.font = "700 20px Outfit, Arial, sans-serif";
      ctx.fillStyle = col;
      ctx.fillText(dt, W - 76, y + 40);
      ctx.textAlign = "left";

      const metaSub = [c.type || "", c.location || "", (c.progress || 0) + "%"].filter(Boolean).join(" · ");
      ctx.font = "500 20px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#64748b";
      ctx.fillText(truncText(ctx, metaSub, W - 250), 172, y + 74);

      y += rowH;
    });
    return cv;
  }

  function renderAnnualCalendarSlide(data, meta) {
    const { cv, ctx, contentTop } = createSlideCanvas({ ...meta, kicker: "Timeline · Calendário Anual", slideTitle: "Calendário Anual de Eventos" });
    const dated = data.cards.filter(c => c.start);
    const year = dated.length ? parseInt(dated[0].start.slice(0, 4), 10) : new Date().getFullYear();
    const dayCounts = new Map();
    const monthCounts = new Array(12).fill(0);
    dated.forEach(c => {
      if (parseInt(c.start.slice(0, 4), 10) !== year) return;
      const m = parseInt(c.start.slice(5, 7), 10) - 1;
      const d = parseInt(c.start.slice(8, 10), 10);
      if (m >= 0 && m < 12) {
        monthCounts[m]++;
        const k = `${m}-${d}`;
        dayCounts.set(k, (dayCounts.get(k) || 0) + 1);
      }
    });

    ctx.font = "800 32px Outfit, Arial, sans-serif";
    ctx.fillStyle = "#1e293b";
    ctx.fillText(`Ano ${year} · ${dated.length} evento(s) datado(s)`, 56, contentTop + 26);

    const cols = 3, rows = 4, gap = 18;
    const cellW = (W - 112 - gap * 2) / cols;
    const cellH = 340;
    const startY = contentTop + 56;

    for (let m = 0; m < 12; m++) {
      const r = Math.floor(m / cols);
      const c = m % cols;
      const x = 56 + c * (cellW + gap);
      const y = startY + r * (cellH + gap);

      rrect(ctx, x, y, cellW, cellH, 16);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.font = "800 24px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#0f172a";
      ctx.fillText(MON_PT[m], x + 16, y + 36);

      if (monthCounts[m] > 0) {
        ctx.textAlign = "right";
        ctx.font = "700 18px Outfit, Arial, sans-serif";
        ctx.fillStyle = "#2563eb";
        ctx.fillText(`${monthCounts[m]} ev.`, x + cellW - 16, y + 36);
        ctx.textAlign = "left";
      }

      const firstDow = new Date(year, m, 1).getDay();
      const daysInMo = new Date(year, m + 1, 0).getDate();
      const dw = (cellW - 24) / 7;
      const dh = 40;
      for (let d = 1; d <= daysInMo; d++) {
        const idx = firstDow + d - 1;
        const dc = idx % 7;
        const dr = Math.floor(idx / 7);
        const dx = x + 12 + dc * dw + dw / 2;
        const dy = y + 74 + dr * dh;
        const hit = dayCounts.get(`${m}-${d}`) || 0;
        if (hit > 0) {
          ctx.beginPath();
          ctx.arc(dx, dy - 6, 15, 0, Math.PI * 2);
          ctx.fillStyle = hit > 1 ? "#1d4ed8" : "#38bdf8";
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.font = "700 16px Outfit, Arial, sans-serif";
        } else {
          ctx.fillStyle = "#64748b";
          ctx.font = "500 16px Outfit, Arial, sans-serif";
        }
        ctx.textAlign = "center";
        ctx.fillText(String(d), dx, dy);
      }
      ctx.textAlign = "left";
    }
    return cv;
  }

  function renderByTypeTimelineSlide(data, meta) {
    const { cv, ctx, contentTop, contentBottom } = createSlideCanvas({ ...meta, kicker: "Timeline · Por Tipo de Cartão", slideTitle: "Eventos Agrupados por Tipo" });
    const byT = new Map();
    data.cards.forEach(c => {
      const k = c.type || "Outro";
      if (!byT.has(k)) byT.set(k, []);
      byT.get(k).push(c);
    });
    const groups = [...byT.entries()].sort((a, b) => b[1].length - a[1].length);
    if (!groups.length) {
      drawEmptyState(ctx, contentTop, contentBottom, "Nenhum cartão encontrado neste filtro.");
      return cv;
    }
    let y = contentTop;
    groups.forEach(([typeName, list], gIdx) => {
      if (y + 110 > contentBottom) return;
      const col = data.getTypeColor(typeName) || PALETTE[gIdx % PALETTE.length];
      const showItems = list.slice(0, 3);
      const boxH = 68 + showItems.length * 46 + (list.length > 3 ? 30 : 12);
      if (y + boxH > contentBottom) return;

      rrect(ctx, 56, y, W - 112, boxH, 18);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 2;
      ctx.stroke();

      rrect(ctx, 56, y, 10, boxH, 6);
      ctx.fillStyle = col;
      ctx.fill();

      ctx.font = "800 26px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#0f172a";
      ctx.fillText(typeName, 86, y + 42);

      ctx.textAlign = "right";
      ctx.font = "700 22px Outfit, Arial, sans-serif";
      ctx.fillStyle = col;
      ctx.fillText(`${list.length} cartão(ões)`, W - 82, y + 42);
      ctx.textAlign = "left";

      let iy = y + 82;
      showItems.forEach(c => {
        const dt = c.start ? fmtShortBR(c.start) : "S/P";
        ctx.font = "600 21px Outfit, Arial, sans-serif";
        ctx.fillStyle = "#334155";
        ctx.fillText(truncText(ctx, `• ${c.name || "Sem título"}`, W - 290), 86, iy);
        ctx.textAlign = "right";
        ctx.fillStyle = "#64748b";
        ctx.fillText(dt, W - 82, iy);
        ctx.textAlign = "left";
        iy += 46;
      });
      if (list.length > 3) {
        ctx.font = "600 18px Outfit, Arial, sans-serif";
        ctx.fillStyle = "#64748b";
        ctx.fillText(`+ ${list.length - 3} outro(s) item(ns)`, 86, iy - 4);
      }
      y += boxH + 18;
    });
    return cv;
  }

  function renderSmartMapSlide(data, meta) {
    const { cv, ctx, contentTop, contentBottom } = createSlideCanvas({ ...meta, kicker: "Mapa Inteligente · Zoom Automático", slideTitle: "Mapa de Eventos & Destinos" });
    const mapX = 48, mapY = contentTop, mapW = W - 96, mapH = contentBottom - contentTop;

    rrect(ctx, mapX, mapY, mapW, mapH, 24);
    ctx.fillStyle = "#0f172a";
    ctx.fill();
    ctx.save();
    rrect(ctx, mapX, mapY, mapW, mapH, 24);
    ctx.clip();

    // Grade cartográfica limpa
    ctx.strokeStyle = "rgba(148,163,184,0.12)";
    ctx.lineWidth = 1.5;
    for (let gx = mapX; gx < mapX + mapW; gx += 64) {
      ctx.beginPath(); ctx.moveTo(gx, mapY); ctx.lineTo(gx, mapY + mapH); ctx.stroke();
    }
    for (let gy = mapY; gy < mapY + mapH; gy += 64) {
      ctx.beginPath(); ctx.moveTo(mapX, gy); ctx.lineTo(mapX + mapW, gy); ctx.stroke();
    }

    // Construir grupos de cidades a partir dos cartões filtrados + cache de coordenadas do Mapa
    const cachedGroups = window.MyPlanPro?.getProMapCachedGroups?.() || [];
    const coordLookup = new Map();
    cachedGroups.forEach(g => {
      if (g?.cityLabel && Number.isFinite(g.lat) && Number.isFinite(g.lng)) {
        coordLookup.set(g.cityLabel.toLowerCase(), { lat: g.lat, lng: g.lng, color: g.cityColor });
      }
    });

    const locGroupsMap = new Map();
    data.cards.forEach(c => {
      const rawLoc = String(c.location || "").trim();
      if (!rawLoc) return;
      const city = window.MyPlanPro?.shortLocationCityName ? window.MyPlanPro.shortLocationCityName(rawLoc) : rawLoc.split(",")[0].trim();
      const key = city.toLowerCase();
      if (!locGroupsMap.has(key)) {
        const hit = coordLookup.get(key);
        locGroupsMap.set(key, {
          key,
          city,
          lat: hit?.lat ?? null,
          lng: hit?.lng ?? null,
          color: hit?.color || PALETTE[locGroupsMap.size % PALETTE.length],
          cards: []
        });
      }
      locGroupsMap.get(key).cards.push(c);
    });

    const groups = [...locGroupsMap.values()];
    if (!groups.length) {
      ctx.restore();
      drawEmptyState(ctx, contentTop, contentBottom, "Nenhum evento com local/cidade no filtro atual.");
      return cv;
    }

    // Projeção fitBounds automática com padding generoso
    const validGeo = groups.filter(g => g.lat !== null && g.lng !== null);
    let minLat = -24, maxLat = -14, minLng = -50, maxLng = -38;
    if (validGeo.length >= 2) {
      minLat = Math.min(...validGeo.map(g => g.lat));
      maxLat = Math.max(...validGeo.map(g => g.lat));
      minLng = Math.min(...validGeo.map(g => g.lng));
      maxLng = Math.max(...validGeo.map(g => g.lng));
      if (maxLat - minLat < 0.8) { minLat -= 0.4; maxLat += 0.4; }
      if (maxLng - minLng < 0.8) { minLng -= 0.4; maxLng += 0.4; }
    } else if (validGeo.length === 1) {
      minLat = validGeo[0].lat - 2; maxLat = validGeo[0].lat + 2;
      minLng = validGeo[0].lng - 2; maxLng = validGeo[0].lng + 2;
    }

    const padX = 180, padY = 160;
    const usableW = mapW - padX * 2;
    const usableH = mapH - padY * 2;

    const anchors = groups.map((g, idx) => {
      let ax, ay;
      if (g.lat !== null && g.lng !== null) {
        ax = mapX + padX + ((g.lng - minLng) / (maxLng - minLng)) * usableW;
        ay = mapY + padY + (1 - (g.lat - minLat) / (maxLat - minLat)) * usableH;
      } else {
        const ang = (idx / Math.max(1, groups.length)) * Math.PI * 2 - Math.PI / 2;
        ax = mapX + mapW / 2 + Math.cos(ang) * (usableW * 0.34);
        ay = mapY + mapH / 2 + Math.sin(ang) * (usableH * 0.34);
      }
      return { ...g, ax, ay };
    });

    // Posicionar tags com nome + data em colunas limpas com linha conectora até cada cidade
    const tags = [];
    anchors.forEach((anc, aIdx) => {
      const sortedC = anc.cards.slice().sort((a, b) => String(a.start || "9999").localeCompare(String(b.start || "9999"))).slice(0, 4);
      const side = anc.ax > (mapX + mapW / 2) ? -1 : 1;
      const tagW = 350, tagH = 54, gapY = 10;
      const totalH = sortedC.length * tagH + (sortedC.length - 1) * gapY;
      let startY = Math.max(mapY + 34, Math.min(mapY + mapH - totalH - 34, anc.ay - totalH / 2));
      const tx = Math.max(mapX + 24, Math.min(mapX + mapW - tagW - 24, side > 0 ? anc.ax + 54 : anc.ax - 54 - tagW));

      sortedC.forEach((c, i) => {
        tags.push({
          anc,
          card: c,
          x: tx,
          y: startY + i * (tagH + gapY),
          w: tagW,
          h: tagH,
          col: anc.color
        });
      });
    });

    // Resolver sobreposições verticais entre tags
    for (let iter = 0; iter < 30; iter++) {
      for (let i = 0; i < tags.length; i++) {
        for (let j = i + 1; j < tags.length; j++) {
          const A = tags[i], B = tags[j];
          const ovX = Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x);
          const ovY = Math.min(A.y + A.h + 8, B.y + B.h + 8) - Math.max(A.y, B.y);
          if (ovX > 0 && ovY > 0) {
            const push = ovY * 0.55;
            if (A.y <= B.y) { A.y -= push; B.y += push; }
            else { A.y += push; B.y -= push; }
            A.y = Math.max(mapY + 24, Math.min(mapY + mapH - A.h - 24, A.y));
            B.y = Math.max(mapY + 24, Math.min(mapY + mapH - B.h - 24, B.y));
          }
        }
      }
    }

    // 1. Linhas conectoras limpas
    tags.forEach(t => {
      const edgeX = (t.x + t.w / 2) >= t.anc.ax ? t.x : (t.x + t.w);
      const edgeY = t.y + t.h / 2;
      ctx.strokeStyle = t.col;
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(t.anc.ax, t.anc.ay);
      ctx.lineTo(edgeX, edgeY);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    // 2. Marcadores de cidade (Hubs)
    anchors.forEach(anc => {
      ctx.beginPath();
      ctx.arc(anc.ax, anc.ay, 16, 0, Math.PI * 2);
      ctx.fillStyle = anc.color;
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.font = "700 18px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#e2e8f0";
      ctx.textAlign = "center";
      ctx.fillText(anc.city, anc.ax, anc.ay + 36);
      ctx.textAlign = "left";
    });

    // 3. Tags brancas nítidas com NOME + DATA
    tags.forEach(t => {
      rrect(ctx, t.x, t.y, t.w, t.h, 27);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = t.col;
      ctx.lineWidth = 4;
      ctx.stroke();

      const dtStr = t.card.start ? fmtShortBR(t.card.start) : "";
      ctx.font = "700 20px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#0f172a";
      ctx.fillText(truncText(ctx, t.card.name || "Sem título", dtStr ? t.w - 114 : t.w - 36), t.x + 18, t.y + 34);

      if (dtStr) {
        rrect(ctx, t.x + t.w - 86, t.y + 11, 72, 32, 16);
        ctx.fillStyle = "rgba(15,23,42,0.09)";
        ctx.fill();
        ctx.font = "700 18px Outfit, Arial, sans-serif";
        ctx.fillStyle = "#334155";
        ctx.textAlign = "center";
        ctx.fillText(dtStr, t.x + t.w - 50, t.y + 33);
        ctx.textAlign = "left";
      }
    });

    ctx.restore();
    return cv;
  }

  function renderTravelReportCardSlide(title, kicker, stats, cities, entries, meta) {
    const { cv, ctx, contentTop, contentBottom } = createSlideCanvas({ ...meta, kicker, slideTitle: title });
    if (!entries.length) {
      drawEmptyState(ctx, contentTop, contentBottom, "Nenhuma viagem encontrada neste filtro.");
      return cv;
    }

    // 4 Cards cinzas de KPIs (mesmo design aprovado!)
    const gap = 16;
    const sw = (W - 112 - gap * 3) / 4;
    const sy = contentTop;
    const sh = 124;
    stats.forEach((st, idx) => {
      const sx = 56 + idx * (sw + gap);
      rrect(ctx, sx, sy, sw, sh, 16);
      ctx.fillStyle = "#e2e8f0";
      ctx.fill();

      ctx.textAlign = "center";
      ctx.font = "700 18px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#475569";
      ctx.fillText(st.lbl.toUpperCase(), sx + sw / 2, sy + 42);

      ctx.font = "800 38px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#0f172a";
      ctx.fillText(st.val, sx + sw / 2, sy + 96);
    });
    ctx.textAlign = "left";

    // Tags de cidades (idas + dias)
    let y = sy + sh + 28;
    let cx = 56;
    ctx.font = "600 20px Outfit, Arial, sans-serif";
    cities.slice(0, 10).forEach(ct => {
      const label = `${ct.city} ${ct.trips}× (${ct.days}d)`;
      const tw = ctx.measureText(label).width + 28;
      if (cx + tw > W - 56) { cx = 56; y += 48; }
      rrect(ctx, cx, y, tw, 38, 19);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#1e293b";
      ctx.fillText(label, cx + 14, y + 26);
      cx += tw + 10;
    });
    y += 64;

    // Cards detalhados das viagens (data, local, dias, percentual)
    const availH = contentBottom - y;
    const maxItems = Math.min(entries.length, Math.max(4, Math.floor(availH / 108)));
    const itemH = Math.min(106, Math.floor(availH / maxItems));
    entries.slice(0, maxItems).forEach(e => {
      rrect(ctx, 56, y, W - 112, itemH - 12, 16);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 2;
      ctx.stroke();

      const dt = e.start ? `${fmtShortBR(e.start)}${e.end && e.end !== e.start ? `–${fmtShortBR(e.end)}` : ""}` : "Sem data";
      ctx.font = "700 20px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#2563eb";
      ctx.fillText(dt, 78, y + 36);

      ctx.font = "700 24px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#0f172a";
      ctx.fillText(truncText(ctx, e.combinedTitle || e.card?.name || "Viagem", W - 430), 220, y + 36);

      ctx.font = "500 20px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#64748b";
      ctx.fillText(truncText(ctx, `${e.city || "Sem local"}${e.travelers?.length ? ` · ${e.travelers.join(", ")}` : ""}`, W - 430), 220, y + 68);

      // Pílulas à direita: dias + percentual
      rrect(ctx, W - 210, y + 24, 68, 40, 20);
      ctx.fillStyle = "#eff6ff";
      ctx.fill();
      ctx.textAlign = "center";
      ctx.font = "800 21px Outfit, Arial, sans-serif";
      ctx.fillStyle = "#1d4ed8";
      ctx.fillText(`${e.dur}d`, W - 176, y + 51);

      rrect(ctx, W - 134, y + 24, 64, 40, 20);
      ctx.fillStyle = "#dcfce7";
      ctx.fill();
      ctx.fillStyle = "#166534";
      ctx.fillText(`${e.pctDays ?? 0}%`, W - 102, y + 51);
      ctx.textAlign = "left";

      y += itemH;
    });
    return cv;
  }

  /* ---------- COLETOR DE DADOS FILTRADOS DO MODAL ---------- */
  function readModalFilters() {
    return {
      search: ($("#mexp-search")?.value || "").trim().toLowerCase(),
      type: ($("#mexp-type")?.value || "").trim(),
      assignee: ($("#mexp-assignee")?.value || "").trim(),
      location: ($("#mexp-location")?.value || "").trim().toLowerCase(),
      done: ($("#mexp-done")?.value || "").trim(),
      dateFrom: ($("#mexp-dateFrom")?.value || "").trim(),
      dateTo: ($("#mexp-dateTo")?.value || "").trim()
    };
  }

  function buildFilteredExportDataset() {
    const isPro = document.documentElement.getAttribute("data-mode") === "professional";
    const f = readModalFilters();
    const allCards = (isPro && window.MyPlanPro?.getProSortedActivities)
      ? window.MyPlanPro.getProSortedActivities()
      : [];
    const cols = window.MyPlanPro?.getMergedColumns ? window.MyPlanPro.getMergedColumns() : [];

    const filtered = allCards.filter(c => {
      if (f.search) {
        const hay = `${c.name || ""} ${c.notes || ""} ${c.location || ""} ${c.client || ""}`.toLowerCase();
        if (!hay.includes(f.search)) return false;
      }
      if (f.type && c.type !== f.type) return false;
      if (f.assignee) {
        const list = window.MyPlanPro?.getCardAssigneesList ? window.MyPlanPro.getCardAssigneesList(c) : [];
        if (!list.some(a => a.name.toLowerCase() === f.assignee.toLowerCase())) return false;
      }
      if (f.location && !String(c.location || "").toLowerCase().includes(f.location)) return false;
      if (f.done) {
        const isD = window.MyPlanPro?.isCardDone ? window.MyPlanPro.isCardDone(c, cols) : (Number(c.progress) >= 100);
        if (f.done === "done" && !isD) return false;
        if (f.done === "pending" && isD) return false;
      }
      if (f.dateFrom && (!c.start || (c.end || c.start) < f.dateFrom)) return false;
      if (f.dateTo && (!c.start || c.start > f.dateTo)) return false;
      return true;
    });

    const totals = window.MyPlanPro?.computeProTotals ? window.MyPlanPro.computeProTotals(filtered) : { totalCards: filtered.length, doneCards: 0, avgProgress: 0, overdueCount: 0, dueSoonCount: 0, byColumn: {}, byType: {} };
    const travelRep = window.MyPlanPro?.buildProTravelsAnalytics ? window.MyPlanPro.buildProTravelsAnalytics(filtered) : { projectEntries: [], projectTopCities: [], people: [], destStacked: [], projectTotalTrips: 0, projectTotalDays: 0, projectAvgDays: 0, projectUniqueCitiesCount: 0 };

    const allAssignees = [...new Set(
      filtered.flatMap(c => (window.MyPlanPro?.getCardAssigneesList ? window.MyPlanPro.getCardAssigneesList(c).map(x => x.name) : []))
    )].sort((a, b) => a.localeCompare(b, "pt-BR"));

    const filterSummary = [];
    if (f.search) filterSummary.push(`Busca: "${f.search}"`);
    if (f.type) filterSummary.push(`Tipo: ${f.type}`);
    if (f.assignee) filterSummary.push(`Responsável: ${f.assignee}`);
    if (f.location) filterSummary.push(`Local: ${f.location}`);
    if (f.done === "done") filterSummary.push("Status: Concluídos");
    else if (f.done === "pending") filterSummary.push("Status: Pendentes");
    if (f.dateFrom || f.dateTo) filterSummary.push(`Período: ${f.dateFrom ? fmtBR(f.dateFrom) : "…"} a ${f.dateTo ? fmtBR(f.dateTo) : "…"}`);

    const dated = filtered.filter(c => c.start).sort((a, b) => String(a.start).localeCompare(String(b.start)));
    const periodLabel = dated.length
      ? `${fmtBR(dated[0].start)} a ${fmtBR(dated.reduce((m, c) => ((c.end || c.start) > m ? (c.end || c.start) : m), dated[0].start))}`
      : "";

    const getTypeColor = tp => window.MyPlanPro?.getProTypeInfo?.(tp)?.color || "#2563eb";
    return { cards: filtered, allCards, totals, travelRep, allAssignees, filterSummary, periodLabel, cols, getTypeColor };
  }

  /* ---------- INTERFACE DO MODAL ---------- */
  let lastGeneratedFiles = [];

  function updateModalSummary() {
    const ds = buildFilteredExportDataset();
    const sumEl = $("#mexpLiveSummary");
    if (sumEl) {
      sumEl.innerHTML = `<b>${ds.cards.length}</b> cartão(ões) · <b>${ds.travelRep.projectTotalTrips}</b> viagem(ns) · <b>${ds.travelRep.projectUniqueCitiesCount}</b> destino(s)${ds.filterSummary.length ? ` · <span class="mexp-filter-tag">${esc(ds.filterSummary.join(" · "))}</span>` : ""}`;
    }

    // Atualizar lista dinâmica de responsáveis para o Relatório Individual
    const pplBox = $("#mexpPeopleList");
    if (pplBox) {
      const prevChecked = new Set([...pplBox.querySelectorAll("input[type='checkbox']:checked")].map(x => x.value));
      const hadAny = pplBox.dataset.populated === "1";
      const people = ds.travelRep.people || [];
      if (!people.length) {
        pplBox.innerHTML = `<span class="muted small">Nenhum responsável com viagem neste filtro.</span>`;
      } else {
        pplBox.innerHTML = people.map(p => {
          const chk = hadAny ? prevChecked.has(p.name) : true;
          return `<label class="mexp-person-chip"><input type="checkbox" name="mexpPerson" value="${esc(p.name)}" ${chk ? "checked" : ""}><span>${esc(p.name)} (${p.tripCount}v)</span></label>`;
        }).join("");
        pplBox.dataset.populated = "1";
      }
    }

    // Atualizar lista dinâmica de Cards Personalizados do Explorador BI (v78)
    const customBox = $("#mexpCustomBiList");
    if (customBox) {
      const customCards = window.MyPlanBI?.getCustomCards ? window.MyPlanBI.getCustomCards() : [];
      if (!customCards.length) {
        customBox.hidden = true;
        customBox.innerHTML = "";
      } else {
        const prevChecked = new Set([...customBox.querySelectorAll("input[name='mexpItem']:checked")].map(x => x.value));
        customBox.hidden = false;
        customBox.innerHTML = `<div class="muted small" style="margin:6px 0 4px;font-weight:600">Meus Gráficos (Explorador BI)</div>` +
          customCards.map(cc => {
            const val = `custom::${cc.id}`;
            const chk = prevChecked.has(val) ? "checked" : "";
            return `<label class="mexp-check"><input type="checkbox" name="mexpItem" value="${esc(val)}" ${chk}><span>${esc(cc.title || "Card Personalizado")}</span></label>`;
          }).join("");
      }
    }
  }

  function openMobileExportModal(presetKeys = null) {
    const dlg = $("#mobileExportModal");
    if (!dlg) return;

    // Popular opções de Tipo e Responsável
    const allCards = window.MyPlanPro?.getProSortedActivities ? window.MyPlanPro.getProSortedActivities() : [];
    const types = window.MyPlanPro?.getAllProTypes ? Object.keys(window.MyPlanPro.getAllProTypes()) : [];
    const asgs = [...new Set(allCards.flatMap(c => (window.MyPlanPro?.getCardAssigneesList ? window.MyPlanPro.getCardAssigneesList(c).map(x => x.name) : [])))].sort((a, b) => a.localeCompare(b, "pt-BR"));

    const typeSel = $("#mexp-type");
    if (typeSel) {
      typeSel.innerHTML = `<option value="">Todos os tipos</option>` + types.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join("");
    }
    const asgSel = $("#mexp-assignee");
    if (asgSel) {
      asgSel.innerHTML = `<option value="">Todos os responsáveis</option>` + asgs.map(a => `<option value="${esc(a)}">${esc(a)}</option>`).join("");
    }

    // Herdar filtros ativos do app
    const snap = window.MyPlanPro?.getCurrentFilterSnapshot ? window.MyPlanPro.getCurrentFilterSnapshot() : {};
    if ($("#mexp-search")) $("#mexp-search").value = snap.search || "";
    if ($("#mexp-type")) $("#mexp-type").value = snap.type || "";
    if ($("#mexp-assignee")) $("#mexp-assignee").value = snap.assignee || "";
    if ($("#mexp-done")) $("#mexp-done").value = snap.done || "";
    if ($("#mexp-dateFrom")) $("#mexp-dateFrom").value = snap.dateFrom || "";
    if ($("#mexp-dateTo")) $("#mexp-dateTo").value = snap.dateTo || "";
    if ($("#mexp-location")) $("#mexp-location").value = "";

    // Preset contextual (se veio do Mapa, Timeline ou Dashboard)
    if (Array.isArray(presetKeys) && presetKeys.length) {
      dlg.querySelectorAll("input[name='mexpItem']").forEach(cb => {
        cb.checked = presetKeys.includes(cb.value);
      });
    }

    if ($("#mexpPeopleList")) $("#mexpPeopleList").dataset.populated = "0";
    if ($("#mexpProgressWrap")) $("#mexpProgressWrap").hidden = true;
    if ($("#btnMexpShareNative")) $("#btnMexpShareNative").hidden = true;
    lastGeneratedFiles = [];

    updateModalSummary();
    dlg.showModal();
  }

  async function runMobileExport() {
    const dlg = $("#mobileExportModal");
    if (!dlg) return;
    const selectedItems = [...dlg.querySelectorAll("input[name='mexpItem']:checked")].map(cb => cb.value);
    if (!selectedItems.length) {
      window.MyPlanUtils?.toast?.("Selecione pelo menos 1 item para exportar.");
      return;
    }

    const format = dlg.querySelector("input[name='mexpFormat']:checked")?.value || "png";
    const ds = buildFilteredExportDataset();
    const projectTitle = document.querySelector("#ctxProjectBtn .ctx-project-name")?.textContent?.trim() || "Projeto";
    const slug = safeFileSlug(projectTitle);
    const now = new Date();
    const emittedAt = `${now.toLocaleDateString("pt-BR")} ${now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;

    // Expandir fila de lâminas a renderizar
    const queue = [];
    const selectedPeople = [...dlg.querySelectorAll("input[name='mexpPerson']:checked")].map(x => x.value);

    selectedItems.forEach(key => {
      if (key === "tr-people") {
        const people = (ds.travelRep.people || []).filter(p => !selectedPeople.length || selectedPeople.includes(p.name));
        people.forEach(p => queue.push({ key: "tr-person-one", person: p, fileSuffix: `Viagens_${safeFileSlug(p.name)}` }));
      } else if (key.startsWith("custom::")) {
        const cid = key.slice("custom::".length);
        const customCards = window.MyPlanBI?.getCustomCards ? window.MyPlanBI.getCustomCards() : [];
        const cc = customCards.find(x => x.id === cid);
        if (cc) {
          queue.push({ key, customCard: cc, fileSuffix: `BI_${safeFileSlug(cc.title || cid)}` });
        }
      } else {
        queue.push({ key, fileSuffix: key });
      }
    });

    if (!queue.length) {
      window.MyPlanUtils?.toast?.("Nenhuma lâmina disponível para os itens selecionados.");
      return;
    }

    const progWrap = $("#mexpProgressWrap");
    const progBar = $("#mexpProgressBar");
    const progLbl = $("#mexpProgressLabel");
    const goBtn = $("#btnMexpGenerate");
    if (progWrap) progWrap.hidden = false;
    if (goBtn) goBtn.disabled = true;

    const canvases = [];
    const pngFiles = [];
    const baseMeta = { projectTitle, periodLabel: ds.periodLabel, filterSummary: ds.filterSummary, emittedAt, appName: "My Plan", slideTotal: queue.length };

    try {
      for (let i = 0; i < queue.length; i++) {
        const job = queue[i];
        const pct = Math.round(((i + 0.5) / queue.length) * 100);
        if (progBar) progBar.style.width = `${pct}%`;
        if (progLbl) progLbl.textContent = `Renderizando lâmina ${i + 1} de ${queue.length}…`;
        await new Promise(r => setTimeout(r, 15));

        const meta = { ...baseMeta, slideIndex: i + 1 };
        let cv = null;
        switch (job.key) {
          case "tl-gantt": cv = renderTimelineGanttSlide(ds, meta); break;
          case "tl-timeline": cv = renderTimelineListSlide("Linha do Tempo", "Timeline · Visão Vertical", ds.cards.filter(c => c.start), meta, ds); break;
          case "tl-annual": cv = renderAnnualCalendarSlide(ds, meta); break;
          case "tl-chrono": cv = renderTimelineListSlide("Cronológica por Linha", "Timeline · Ordem Cronológica", ds.cards, meta, ds); break;
          case "tl-by-type": cv = renderByTypeTimelineSlide(ds, meta); break;
          case "map-smart": cv = renderSmartMapSlide(ds, meta); break;
          case "tr-general": {
            const tr = ds.travelRep;
            cv = renderTravelReportCardSlide(
              "Relatório Geral de Viagens",
              "Viagens · Consolidado do Projeto",
              [
                { lbl: "Viagens", val: String(tr.projectTotalTrips) },
                { lbl: "Dias Totais", val: `${tr.projectTotalDays}d` },
                { lbl: "Média", val: `${(tr.projectAvgDays || 0).toFixed(1).replace(".", ",")}d` },
                { lbl: "Destinos", val: String(tr.projectUniqueCitiesCount) }
              ],
              tr.projectTopCities || [],
              tr.projectEntries || [],
              meta
            );
            break;
          }
          case "tr-person-one": {
            const p = job.person;
            const totalD = Math.max(1, p.totalDays);
            const ents = (p.entries || []).map(e => ({ ...e, travelers: e.coTravelers || [], pctDays: Math.round((e.dur / totalD) * 100) }));
            cv = renderTravelReportCardSlide(
              `Viagens — ${p.name}`,
              "Viagens · Relatório Individual",
              [
                { lbl: "Viagens", val: String(p.tripCount) },
                { lbl: "Dias Totais", val: `${p.totalDays}d` },
                { lbl: "Média", val: `${(p.avgDays || 0).toFixed(1).replace(".", ",")}d` },
                { lbl: "Destinos", val: String(p.uniqueCitiesCount) }
              ],
              p.topCities || [],
              ents,
              meta
            );
            break;
          }
          case "tr-top-general": {
            const rows = (ds.travelRep.projectTopCities || [])
              .filter(c => c.city !== "Sem local definido")
              .map(c => ({ label: `${c.city}`, val: c.trips, valText: `${c.trips}× · ${c.days}d (${c.pctDays}%)` }));
            cv = renderHorizontalBarsSlide("Top Destinos — Geral do Projeto", "Viagens · Ranking de Destinos", rows, meta);
            break;
          }
          case "tr-top-people": {
            const rows = (ds.travelRep.destStacked || []).map(d => {
              const who = [...d.byPerson.values()].sort((a, b) => b.trips - a.trips).slice(0, 3).map(x => `${x.name} ${x.trips}×`).join(", ");
              return { label: `${d.city} (${who})`, val: d.trips, valText: `${d.trips}× · ${d.days}d` };
            });
            cv = renderHorizontalBarsSlide("Top Destinos por Responsável", "Viagens · Destinos × Equipe", rows, meta);
            break;
          }
          case "dash-kpis": cv = renderDashKpisSlide(ds, meta); break;
          case "dash-status": cv = renderDashStatusSlide(ds, meta); break;
          case "dash-lists": {
            const rows = Object.values(ds.totals.byColumn || {}).map(c => ({ label: c.title, val: c.count, color: c.color }));
            cv = renderHorizontalBarsSlide("Distribuição por Lista / Status", "Dashboard Executivo", rows, meta);
            break;
          }
          case "dash-types": {
            const rows = Object.values(ds.totals.byType || {}).sort((a, b) => b.count - a.count).map(it => ({ label: it.type, val: it.count, color: ds.getTypeColor(it.type) }));
            cv = renderHorizontalBarsSlide("Distribuição por Tipo de Cartão", "Dashboard Executivo", rows, meta);
            break;
          }
          case "dash-monthly": cv = renderMonthlySlide(ds, meta); break;
          case "dash-assignees": {
            const mapA = new Map();
            ds.cards.forEach(c => {
              const list = window.MyPlanPro?.getCardAssigneesList ? window.MyPlanPro.getCardAssigneesList(c) : [];
              (list.length ? list.map(x => x.name) : ["Sem responsável"]).forEach(n => mapA.set(n, (mapA.get(n) || 0) + 1));
            });
            const rows = [...mapA.entries()].sort((a, b) => b[1] - a[1]).map(([n, v]) => ({ label: `${n}`, val: v }));
            cv = renderHorizontalBarsSlide("Carga por Responsável", "Dashboard Executivo", rows, meta);
            break;
          }
          case "dash-milestones": cv = renderTimelineListSlide("Cronologia de Marcos & Eventos", "Dashboard · Próximos Marcos", ds.cards.filter(c => c.start), meta, ds); break;
          default: {
            if (job.key.startsWith("custom::") && job.customCard) {
              const cc = job.customCard;
              const colMap = new Map((ds.cols || []).map(c => [c.id, c.title]));
              const bucket = new Map();
              const addVal = (k, card) => {
                const keyStr = String(k || "Não informado");
                if (!bucket.has(keyStr)) bucket.set(keyStr, { cards: 0, daysSet: new Set(), cost: 0 });
                const entry = bucket.get(keyStr);
                entry.cards++;
                if (card.start) {
                  const s = window.MyPlanUtils?.computeUniqueDaysSet ? window.MyPlanUtils.computeUniqueDaysSet([card]) : null;
                  if (s) s.forEach(d => entry.daysSet.add(d));
                }
                entry.cost += Number(card.cost || card.budget || 0);
              };
              (ds.cards || []).forEach(c => {
                let keys = [];
                if (cc.dimX === "type") keys = [c.type || "Tarefa"];
                else if (cc.dimX === "column") keys = [colMap.get(c.columnId) || c.columnTitle || "Sem lista"];
                else if (cc.dimX === "assignee") {
                  const al = window.MyPlanPro?.getCardAssigneesList ? window.MyPlanPro.getCardAssigneesList(c) : [];
                  keys = al.length ? al.map(x => x.name) : ["Sem responsável"];
                } else if (cc.dimX === "city") keys = [c.location || c.city || "Sem destino"];
                else if (cc.dimX === "month") keys = [c.start ? String(c.start).slice(0, 7) : "Sem data"];
                else if (cc.dimX === "priority") keys = [c.priority || "media"];
                else if (cc.dimX === "tag") {
                  const tgs = Array.isArray(c.tags) && c.tags.length ? c.tags : ["Sem tag"];
                  keys = tgs;
                } else keys = [c.type || "Tarefa"];
                keys.forEach(k => addVal(k, c));
              });
              const rows = [...bucket.entries()].map(([lbl, e]) => {
                const val = cc.metric === "uniqueDays" ? e.daysSet.size : (cc.metric === "cost" ? Math.round(e.cost) : e.cards);
                const valText = cc.metric === "uniqueDays" ? `${val}d` : (cc.metric === "cost" ? `R$ ${val.toLocaleString("pt-BR")}` : `${val}`);
                return { label: lbl, val, valText };
              }).sort((a, b) => b.val - a.val);
              cv = renderHorizontalBarsSlide(cc.title || "Análise Personalizada", "Explorador BI · Card Salvo", rows, meta);
            }
            break;
          }
        }

        if (cv) {
          canvases.push(cv);
          if (format === "png") {
            const pngBytes = dataUrlToBytes(cv.toDataURL("image/png"));
            const fname = `${String(i + 1).padStart(2, "0")}_${slug}_${job.fileSuffix}.png`;
            pngFiles.push({ name: fname, bytes: pngBytes });
          }
        }
      }

      if (progBar) progBar.style.width = "100%";
      if (progLbl) progLbl.textContent = `${canvases.length} lâmina(s) pronta(s)! Iniciando download…`;

      const triggerDownload = (blob, filename) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      };

      if (format === "pdf") {
        const pdfBlob = buildMobilePdfBlob(canvases);
        const pdfName = `MyPlan_Celular_${slug}.pdf`;
        triggerDownload(pdfBlob, pdfName);
        lastGeneratedFiles = [new File([pdfBlob], pdfName, { type: "application/pdf" })];
      } else if (pngFiles.length >= 4) {
        const zipBlob = buildZipBlob(pngFiles);
        triggerDownload(zipBlob, `MyPlan_Celular_${slug}.zip`);
        lastGeneratedFiles = pngFiles.map(f => new File([f.bytes], f.name, { type: "image/png" }));
      } else {
        for (const f of pngFiles) {
          triggerDownload(new Blob([f.bytes], { type: "image/png" }), f.name);
          await new Promise(r => setTimeout(r, 180));
        }
        lastGeneratedFiles = pngFiles.map(f => new File([f.bytes], f.name, { type: "image/png" }));
      }

      // Habilitar botão de Compartilhamento Nativo (Web Share API) quando suportado
      const shareBtn = $("#btnMexpShareNative");
      if (shareBtn && navigator.canShare && lastGeneratedFiles.length && navigator.canShare({ files: lastGeneratedFiles })) {
        shareBtn.hidden = false;
      }
    } finally {
      if (goBtn) goBtn.disabled = false;
    }
  }

  function bindEvents() {
    const dlg = $("#mobileExportModal");
    if (!dlg || dlg.dataset.bound) return;
    dlg.dataset.bound = "1";

    if ($("#btnMexpClose")) $("#btnMexpClose").onclick = () => dlg.close();
    if ($("#btnMexpCancel")) $("#btnMexpCancel").onclick = () => dlg.close();
    if ($("#btnMexpGenerate")) $("#btnMexpGenerate").onclick = runMobileExport;

    if ($("#btnMexpSelectAll")) {
      $("#btnMexpSelectAll").onclick = () => {
        dlg.querySelectorAll("input[name='mexpItem']").forEach(cb => { cb.checked = true; });
      };
    }
    if ($("#btnMexpSelectNone")) {
      $("#btnMexpSelectNone").onclick = () => {
        dlg.querySelectorAll("input[name='mexpItem']").forEach(cb => { cb.checked = false; });
      };
    }
    if ($("#btnMexpClearFilters")) {
      $("#btnMexpClearFilters").onclick = () => {
        ["#mexp-search", "#mexp-type", "#mexp-assignee", "#mexp-location", "#mexp-done", "#mexp-dateFrom", "#mexp-dateTo"].forEach(s => {
          if ($(s)) $(s).value = "";
        });
        updateModalSummary();
      };
    }

    ["#mexp-search", "#mexp-type", "#mexp-assignee", "#mexp-location", "#mexp-done", "#mexp-dateFrom", "#mexp-dateTo"].forEach(s => {
      const el = $(s);
      if (!el) return;
      el.addEventListener(el.type === "search" ? "input" : "change", updateModalSummary);
    });

    const shareBtn = $("#btnMexpShareNative");
    if (shareBtn) {
      shareBtn.onclick = async () => {
        if (!lastGeneratedFiles.length || !navigator.share) return;
        try {
          await navigator.share({ files: lastGeneratedFiles, title: "My Plan — Exportação para Celular" });
        } catch {}
      };
    }

    // Pontos de acesso globais
    if ($("#btnMenuMobileExport")) $("#btnMenuMobileExport").onclick = () => openMobileExportModal();
    if ($("#btnProDashMobileExport")) $("#btnProDashMobileExport").onclick = () => openMobileExportModal(["dash-kpis", "dash-status", "dash-lists", "dash-types", "dash-monthly"]);
    if ($("#btnProGanttMobileExport")) $("#btnProGanttMobileExport").onclick = () => openMobileExportModal(["tl-gantt", "tl-timeline", "tl-chrono"]);
    if ($("#btnProMapMobileExport")) $("#btnProMapMobileExport").onclick = () => openMobileExportModal(["map-smart", "tr-general", "tr-top-general"]);
  }

  document.addEventListener("DOMContentLoaded", bindEvents);
  window.MyPlanMobileExport = { open: openMobileExportModal, bindEvents };
})();
