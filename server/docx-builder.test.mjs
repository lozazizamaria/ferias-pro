/* ==========================================================================
   My Plan — Teste real de OpenXML do Estúdio de Relatórios (.docx)
   --------------------------------------------------------------------------
   Gera dois documentos (QT F-39 & F-5, e Cartões selecionados), descompacta o
   ZIP com node:zlib e valida programaticamente a estrutura e a formatação.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { buildReportDocx, extractAcronyms, _units } = require("./docx-builder.js");
const Eng = require("../app/qt-planning-engine.js");


/* ---------- Leitor de ZIP independente (prova que o ZIP é válido) ---------- */
function unzip(buf) {
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  assert.ok(eocd >= 0, "EOCD (fim do diretório central) não encontrado — ZIP inválido");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = {};
  for (let i = 0; i < count; i++) {
    assert.equal(buf.readUInt32LE(p), 0x02014b50, "assinatura do diretório central inválida");
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    const lo = buf.readUInt32LE(p + 42);
    assert.equal(buf.readUInt32LE(lo), 0x04034b50, `cabeçalho local inválido em ${name}`);
    const method = buf.readUInt16LE(lo + 8);
    const compSize = buf.readUInt32LE(lo + 18);
    const lNameLen = buf.readUInt16LE(lo + 26);
    const lExtraLen = buf.readUInt16LE(lo + 28);
    const start = lo + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(start, start + compSize);
    out[name] = method === 8 ? zlib.inflateRawSync(raw) : Buffer.from(raw);
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

/* ---------- PNG 2×2 branco válido, gerado aqui (sem recurso externo) ------- */
function tinyPng() {
  const crcTable = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc = b => {
    let c = 0xffffffff;
    for (const byte of b) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const cbuf = Buffer.alloc(4);
    cbuf.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, cbuf]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(2, 0);
  ihdr.writeUInt32BE(2, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const rowBytes = Buffer.concat([
    Buffer.from([0, 255, 255, 255, 255, 255, 255]),
    Buffer.from([0, 255, 255, 255, 255, 255, 255])
  ]);
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(rowBytes)),
    chunk("IEND", Buffer.alloc(0))
  ]);
  return `data:image/png;base64,${png.toString("base64")}`;
}

const PNG = tinyPng();

/* ==========================================================================
   DOCUMENTO 1 — Relatório do QT F-39 & F-5
   ========================================================================== */
const scenario = Eng.createStandardReferenceScenario("Padrão de Referência", { id: "scn_test" });
const sim = Eng.simulateScenario(scenario);
const horizon = sim.years.filter(y => y <= 2036);

const f5Rows = sim.f5Yearly
  .filter(r => horizon.includes(r.year))
  .map(r => [
    String(r.year),
    String(r.activeCount),
    String(r.naturalExits),
    String(r.drainedToF39),
    String(r.suggestedPfos),
    String(r.activeCount - r.qtTarget)
  ]);

const narrative = [
  "Este documento consolida a projeção do Quadro de Tripulantes do F-39 e o impacto decorrente no efetivo de F-5, conforme demonstrado na Figura 1 e na Tabela 1.",
  "A entrada de pilotos oriundos do A-29 ocorre a partir do marco do Biposto, alterando o perfil de postos do QOAv e a necessidade anual de PFO nas UAe de F-5.",
  "O Grupo de Defesa Aérea (GDA) mantém a liderança de TC e MJ em todos os anos do horizonte analisado."
].join(" ");

const acronyms = extractAcronyms(narrative, [{ term: "QTF", meaning: "Quadro de Tripulantes de Fase" }]);

const doc1 = buildReportDocx({
  title: "Projeção do QT do F-39 e Impacto no F-5",
  meta: {
    orgTop: "Comando de Preparo",
    orgUnit: "Assessoria de Planejamento Operacional",
    docType: "Parecer Técnico",
    docNumber: "001/2026",
    place: "Brasília-DF",
    date: "2026-12-06",
    classification: { mode: "restrito" },
    logoDataUrl: PNG,
    signature: {
      label: "Elaborado por:",
      name: "Oficial Responsável",
      rank: "Maj Av",
      role: "Chefe da Seção de Planejamento",
      imageDataUrl: PNG
    }
  },
  blocks: [
    { kind: "heading", level: 1, text: "Objetivo" },
    { kind: "paragraph", text: narrative },
    { kind: "heading", level: 1, text: "Siglas e Acrônimos" },
    { kind: "acronyms", items: acronyms },
    { kind: "heading", level: 1, text: "Análise" },
    { kind: "heading", level: 2, text: "Premissas e Parâmetros" },
    {
      kind: "table",
      caption: "Premissas logísticas e de carreira adotadas",
      header: ["Premissa", "Valor"],
      rows: [
        ["Permanência padrão no F-39", `${scenario.f39StandardStayYears} anos`],
        ["Permanência padrão no F-5", `${scenario.f5StandardStayYears} anos`],
        ["Ano-base do Biposto", String(scenario.basePfoYear)],
        ["Atraso do Biposto", `${scenario.bipostoDelayYears} ano(s)`],
        ["Atrito considerado", `${scenario.attritionPct}%`]
      ],
      aligns: ["left", "right"],
      widths: [62, 38],
      source: "Motor de planejamento QT F-39 (My Plan)"
    },
    { kind: "heading", level: 2, text: "Impacto no Efetivo de F-5" },
    {
      kind: "table",
      caption: "Resumo anual do efetivo de F-5, saídas, drenagem e PFOs",
      header: ["Ano", "Ativos", "Saídas 5º ano", "Drenados F-39", "PFOs entrando", "Saldo"],
      rows: f5Rows,
      aligns: ["center", "right", "right", "right", "right", "right"],
      source: "Motor de planejamento QT F-39 (My Plan)"
    },
    { kind: "figure", caption: "Pilotos do F-39 por posto e por ano", dataUrl: PNG, source: "Gráfico 1 do módulo QT F-39" },
    { kind: "figure", caption: "Origem dos pilotos: F-5 frente ao A-29", dataUrl: PNG, source: "Gráfico 2 do módulo QT F-39" },
    { kind: "figure", caption: "Impacto no F-5: efetivo, drenagem e PFOs", dataUrl: PNG, source: "Gráfico 3 do módulo QT F-39" },
    { kind: "heading", level: 1, text: "Parecer" },
    {
      kind: "alineas",
      items: [
        "manter o escalonamento de ingressos previsto para o horizonte analisado",
        "antecipar a formação de PFO nas UAe de F-5 nos anos de maior drenagem",
        "reavaliar o plano caso o marco do Biposto sofra novo atraso"
      ]
    },
    { kind: "heading", level: 1, text: "Conclusão" },
    { kind: "paragraph", text: "O plano é exequível nos termos apresentados." }
  ]
});

const z1 = unzip(doc1.buffer);
const xml1 = z1["word/document.xml"].toString("utf8");

test("ZIP válido e partes OpenXML obrigatórias presentes", () => {
  ["[Content_Types].xml", "_rels/.rels", "word/document.xml", "word/_rels/document.xml.rels",
    "word/styles.xml", "word/numbering.xml", "word/settings.xml",
    "word/header1.xml", "word/header2.xml", "word/footer1.xml", "word/footer2.xml"]
    .forEach(part => assert.ok(z1[part], `parte ausente no .docx: ${part}`));
  assert.equal(doc1.buffer.subarray(0, 2).toString("ascii"), "PK", "o arquivo não começa com a assinatura PK");
});

test("Imagens embutidas como PNG nativo em word/media", () => {
  const imgs = Object.keys(z1).filter(n => /^word\/media\/image\d+\.png$/.test(n));
  assert.ok(imgs.length >= 5, `esperado >= 5 imagens (brasão + 3 figuras + rubrica), obtido ${imgs.length}`);
  imgs.forEach(n => {
    assert.equal(z1[n].readUInt32BE(0), 0x89504e47, `${n} não é um PNG válido`);
  });
});

test("Margens 30/30/20/20 mm, cabeçalho 15 mm, rodapé 10 mm e A4", () => {
  const m = xml1.match(/<w:pgMar ([^/]+)\/>/);
  assert.ok(m, "pgMar ausente");
  assert.ok(m[1].includes(`w:top="${_units.MARGIN_TOP_TW}"`), "margem superior != 30 mm");
  assert.ok(m[1].includes(`w:left="${_units.MARGIN_LEFT_TW}"`), "margem esquerda != 30 mm");
  assert.ok(m[1].includes(`w:right="${_units.MARGIN_RIGHT_TW}"`), "margem direita != 20 mm");
  assert.ok(m[1].includes(`w:bottom="${_units.MARGIN_BOTTOM_TW}"`), "margem inferior != 20 mm");
  assert.ok(m[1].includes(`w:header="${_units.HEADER_TW}"`), "cabeçalho != 15 mm");
  assert.ok(m[1].includes(`w:footer="${_units.FOOTER_TW}"`), "rodapé != 10 mm");
  assert.ok(xml1.includes(`<w:pgSz w:w="11906" w:h="16838"`), "página não é A4");
  assert.ok(xml1.includes("<w:titlePg/>"), "differentFirstPage (titlePg) ausente");
});

test("Times New Roman 12 pt preto justificado com entrelinha 1.15", () => {
  assert.ok(xml1.includes('w:ascii="Times New Roman"'), "fonte Times New Roman ausente no corpo");
  assert.ok(xml1.includes('<w:sz w:val="24"/>'), "corpo não está em 12 pt");
  assert.ok(xml1.includes('<w:color w:val="000000"/>'), "corpo não está em preto");
  assert.ok(xml1.includes('<w:jc w:val="both"/>'), "corpo não está justificado");
  assert.ok(xml1.includes('w:line="276" w:lineRule="auto"'), "entrelinha 1.15 ausente");
  assert.ok(xml1.includes('w:before="240"'), "espaçamento antes de 12 pt ausente");
  assert.ok(xml1.includes(`w:firstLine="${Math.round(2.5 * 567)}"`), "recuo de 1ª linha de 2,5 cm ausente");
  const styles = z1["word/styles.xml"].toString("utf8");
  assert.ok(styles.includes('w:ascii="Times New Roman"'), "styles.xml sem Times New Roman");
});

test("Numeração progressiva real em word/numbering.xml (1 / 1.1 / 1.1.1 e alíneas)", () => {
  const num = z1["word/numbering.xml"].toString("utf8");
  assert.ok(num.includes('<w:lvlText w:val="%1"/>'), "nível 1 ausente");
  assert.ok(num.includes('<w:lvlText w:val="%1.%2"/>'), "nível 2 ausente");
  assert.ok(num.includes('<w:lvlText w:val="%1.%2.%3"/>'), "nível 3 ausente");
  assert.ok(num.includes('<w:numFmt w:val="lowerLetter"/>') && num.includes('<w:lvlText w:val="%1)"/>'),
    "alíneas a) b) c) ausentes");
  assert.ok(num.includes(`w:left="${Math.round(3.1 * 567)}" w:hanging="${Math.round(0.63 * 567)}"`),
    "recuo das alíneas (3,1 cm / hanging 0,63 cm) incorreto");
  assert.ok(xml1.includes('<w:numId w:val="1"/>'), "parágrafos numerados não referenciam numId 1");
  assert.ok(xml1.includes('<w:numId w:val="2"/>'), "alíneas não referenciam numId 2");
});

test("Pontuação normativa das alíneas: ';', '; e' e '.'", () => {
  assert.ok(xml1.includes("maior drenagem; e"), "penúltima alínea sem '; e'");
  assert.ok(xml1.includes("horizonte analisado;"), "alínea intermediária sem ';'");
  assert.ok(xml1.includes("novo atraso."), "última alínea sem ponto final");
});

test("Bloco de siglas com dot leader e ordem alfabética", () => {
  assert.ok(xml1.includes('w:val="right" w:leader="dot"'), "tabulação de líder pontilhado ausente");
  const terms = acronyms.map(a => a.term);
  const sorted = [...terms].sort((a, b) => a.localeCompare(b, "pt-BR"));
  assert.deepEqual(terms, sorted, "siglas não estão em ordem alfabética");
  assert.ok(terms.includes("GDA"), "sigla GDA presente no texto não foi extraída");
  assert.ok(terms.includes("PFO"), "sigla PFO presente no texto não foi extraída");
  assert.ok(!terms.includes("OBJETIVO"), "palavra comum foi tratada como sigla");
});

test("Tabelas nativas <w:tbl> com <w:tblHeader/>, cantSplit e zebra", () => {
  const tables = xml1.match(/<w:tbl>/g) || [];
  assert.ok(tables.length >= 2, `esperado >= 2 tabelas nativas, obtido ${tables.length}`);
  assert.ok(xml1.includes("<w:tblHeader/>"), "cabeçalho de tabela não repete na quebra de página");
  assert.ok(xml1.includes("<w:cantSplit/>"), "linhas de tabela podem quebrar entre páginas");
  assert.ok(xml1.includes('w:fill="E8EEF5"'), "preenchimento do cabeçalho da tabela ausente");
  assert.ok(xml1.includes('w:fill="FAFAFA"'), "zebra sutil ausente");
  assert.ok(xml1.includes('w:color="CBD5E1"'), "bordas finas ausentes");
  assert.equal(doc1.tables, 2, "contagem de tabelas divergente");
});

test("Figuras numeradas Figura 1/2/3 com legenda, fonte e keepNext", () => {
  assert.ok(xml1.includes("Figura 1 – "), "Figura 1 não numerada");
  assert.ok(xml1.includes("Figura 2 – "), "Figura 2 não numerada");
  assert.ok(xml1.includes("Figura 3 – "), "Figura 3 não numerada");
  assert.ok(xml1.includes("Tabela 1 – "), "Tabela 1 não numerada");
  assert.ok(xml1.includes("Tabela 2 – "), "Tabela 2 não numerada");
  assert.ok(xml1.includes("<w:keepNext/>"), "keepNext ausente (figura/legenda podem se separar)");
  assert.ok(xml1.includes("Fonte: Gráfico 3 do módulo QT F-39"), "linha de fonte da figura ausente");
  assert.equal(doc1.figures, 3, "contagem de figuras divergente");
  /* Imagem ajustada a no máximo 16 cm de largura útil, proporção preservada */
  const ext = xml1.match(/<wp:extent cx="(\d+)" cy="(\d+)"\/>/g) || [];
  assert.ok(ext.length >= 5, "extents de imagem ausentes");
  ext.forEach(e => {
    const [, cx] = e.match(/cx="(\d+)"/);
    assert.ok(Number(cx) <= 16 * 360000, "imagem excede 16 cm de largura útil");
  });
});

test("Cabeçalho/rodapé: 1ª página sem número, páginas 2+ com PAGE/NUMPAGES", () => {
  const f1 = z1["word/footer1.xml"].toString("utf8");
  const f2 = z1["word/footer2.xml"].toString("utf8");
  assert.ok(!f1.includes("PAGE"), "a 1ª página não deve numerar");
  assert.ok(f2.includes("> PAGE <") || f2.includes("PAGE"), "campo PAGE ausente nas páginas 2+");
  assert.ok(f2.includes("NUMPAGES"), "campo NUMPAGES ausente nas páginas 2+");
  assert.ok(xml1.includes('w:type="first"') && xml1.includes('w:type="default"'),
    "referências de cabeçalho/rodapé de primeira página e padrão ausentes");
});

test("Faixa de sigilo em vermelho #FF0000 no cabeçalho e no rodapé", () => {
  const h2 = z1["word/header2.xml"].toString("utf8");
  assert.ok(h2.includes('<w:color w:val="FF0000"/>'), "faixa de sigilo não está em vermelho");
  assert.ok(h2.includes("ACESSO RESTRITO"), "linha 1 da faixa ausente");
  assert.ok(h2.includes("7.845/2012"), "linha 2 da faixa (decreto) ausente");
  assert.ok(h2.includes('<w:sz w:val="24"/>'), "linha 1 da faixa não está em 12 pt");
  assert.ok(h2.includes('<w:sz w:val="20"/>'), "linha 2 da faixa não está em 10 pt");
});

test("Abertura institucional: brasão, órgão em negrito, setor sublinhado, right tab 16 cm", () => {
  assert.ok(xml1.includes("COMANDO DE PREPARO"), "órgão superior em maiúsculas ausente");
  assert.ok(xml1.includes("ASSESSORIA DE PLANEJAMENTO OPERACIONAL"), "setor em maiúsculas ausente");
  assert.ok(xml1.includes('<w:u w:val="single"/>'), "setor não está sublinhado");
  assert.ok(xml1.includes(`<w:tab w:val="right" w:pos="${_units.CONTENT_W_TW}"/>`),
    "right tab na margem direita (~16 cm) ausente");
  assert.ok(xml1.includes("Brasília-DF, 06 de dezembro de 2026"), "linha de local e data ausente");
  assert.ok(xml1.includes("Parecer Técnico Nº 001/2026"), "linha de identificação do documento ausente");
});

test("Bloco de assinatura com linha, nome em maiúsculas e cargo", () => {
  assert.ok(xml1.includes("Elaborado por:"), "rótulo do bloco de assinatura ausente");
  assert.ok(xml1.includes("__________________________________________"), "linha de assinatura ausente");
  assert.ok(xml1.includes("OFICIAL RESPONSÁVEL Maj Av"), "nome em maiúsculas + posto ausentes");
  assert.ok(xml1.includes("Chefe da Seção de Planejamento"), "cargo/função ausente");
  assert.ok(xml1.includes("<w:keepLines/>"), "bloco de assinatura pode se separar entre páginas");
});

test("Tabela resumo anual do F-5 sem nomes de pilotos", () => {
  scenario.f5Roster.forEach(p => {
    assert.ok(!xml1.includes(p.fullName), `nome completo vazou no resumo anual: ${p.fullName}`);
  });
});

/* --------------------------------------------------------------------------
   Zero texto residual do documento-modelo usado apenas como referência de
   forma: nenhum trecho do parecer de terceiros pode aparecer no gerador nem
   no .docx gerado.
   -------------------------------------------------------------------------- */
test("Zero texto residual do documento-modelo no .docx gerado", () => {
  const forbidden = [
    "LINK-BR2", "Link-BR2", "SEGUNDA AVALIAÇÃO DE REQUISITOS",
    "PARECER 052", "PARECER Nº 052", "052/", "SISTEMA LINK"
  ];
  const everything = Object.keys(z1)
    .filter(n => n.endsWith(".xml"))
    .map(n => z1[n].toString("utf8"))
    .join("\n");
  forbidden.forEach(frag => {
    assert.ok(!everything.includes(frag), `texto residual do modelo encontrado no .docx: "${frag}"`);
  });
  const builderSrc = require("node:fs").readFileSync(new URL("./docx-builder.js", import.meta.url), "utf8");
  forbidden.forEach(frag => {
    assert.ok(!builderSrc.includes(frag), `texto do modelo embutido no gerador: "${frag}"`);
  });
});

/* ==========================================================================
   DOCUMENTO 2 — Relatório de cartões/atividades selecionados
   ========================================================================== */
const doc2 = buildReportDocx({
  title: "Relatório de Atividades Selecionadas",
  meta: {
    orgTop: "Gerência de Projetos",
    orgUnit: "Setor de Acompanhamento",
    docType: "Relatório",
    docNumber: "014/2026",
    place: "São Paulo-SP",
    date: "2026-12-06",
    classification: { mode: "ostensivo" },
    signature: { name: "Responsável do Projeto", rank: "Gerente", role: "Coordenação" }
  },
  blocks: [
    { kind: "heading", level: 1, text: "Objetivo" },
    { kind: "paragraph", text: "Apresentar a situação das atividades selecionadas no período." },
    { kind: "heading", level: 1, text: "Análise" },
    {
      kind: "table",
      caption: "Atividades selecionadas e situação",
      header: ["Atividade", "Responsável", "Prazo", "Situação"],
      rows: [
        ["Levantamento de requisitos", "Equipe A", "2026-02-10", "Concluída"],
        ["Especificação técnica", "Equipe B", "2026-03-22", "Em andamento"],
        ["Homologação", "Equipe C", "2026-05-05", "Pendente"]
      ],
      aligns: ["left", "left", "center", "center"],
      source: "Painel de atividades do projeto"
    },
    { kind: "pageBreak" },
    { kind: "heading", level: 1, text: "Conclusão" },
    { kind: "paragraph", text: "As atividades seguem conforme o cronograma pactuado." }
  ]
});

const z2 = unzip(doc2.buffer);
const xml2 = z2["word/document.xml"].toString("utf8");

test("Documento de cartões: ZIP válido, tabela nativa e sem faixa de sigilo", () => {
  assert.ok(z2["word/document.xml"], "document.xml ausente no 2º documento");
  assert.ok(xml2.includes("<w:tbl>"), "tabela nativa ausente no 2º documento");
  assert.ok(xml2.includes("<w:tblHeader/>"), "tblHeader ausente no 2º documento");
  assert.ok(xml2.includes('<w:br w:type="page"/>'), "quebra de página explícita ausente");
  const h2 = z2["word/header2.xml"].toString("utf8");
  assert.ok(!h2.includes("FF0000"), "documento Ostensivo não deve ter faixa vermelha");
  assert.equal(doc2.figures, 0, "documento de cartões não deveria ter figuras");
  assert.equal(doc2.tables, 1, "documento de cartões deveria ter 1 tabela");
});

test("XML bem formado (sem tags desbalanceadas óbvias) nos dois documentos", () => {
  [xml1, xml2].forEach((xml, i) => {
    const open = (xml.match(/<w:p>/g) || []).length;
    const close = (xml.match(/<\/w:p>/g) || []).length;
    assert.equal(open, close, `parágrafos desbalanceados no documento ${i + 1}`);
    const to = (xml.match(/<w:tbl>/g) || []).length;
    const tc = (xml.match(/<\/w:tbl>/g) || []).length;
    assert.equal(to, tc, `tabelas desbalanceadas no documento ${i + 1}`);
    assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'),
      `declaração XML ausente no documento ${i + 1}`);
  });
});
