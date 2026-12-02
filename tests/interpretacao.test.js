"use strict";

/*
 * Interpretação (seções 7.1 a 7.4 e correções B1 a B5, B8 a B10).
 * Substitui o nlu.test.js da v2: o corpus de desenvolvimento passa a ser
 * avaliado pelo ponto de entrada interpretacao.interpretar, com o esquema validado.
 */
const assert = require("node:assert/strict");
const test = require("node:test");
const config = require("../public/js/config.js");
const clock = require("../public/js/clock.js");
const nlu = require("../public/js/nlu.js");
const interpretacao = require("../public/js/interpretacao.js");
const esquema = require("../public/js/esquema-interpretacao.js");
const corpus = require("./corpus.json");

const agora = clock.interpretarRelogio("2026-12-02T10:00");
const ler = (texto, extra = {}) => interpretacao.interpretar(texto, { agora, config, ...extra });
const NOMES_V2 = { dados: "pedido", preco: "pergunta_valor", mais_barato: "reordenar" };

// Nas etapas com pedido em andamento, o contexto traz um pedido (torneira, Garibaldi, segunda à tarde). V5: cidade real.
const PEDIDO_EM_ANDAMENTO = { categoria: "hidraulica", problemaId: "torneira", regiao: "4308607", urgencia: null, quando: { dia: "2026-12-07", periodo: "tarde" } };
const COM_PEDIDO = ["resumo", "opcoes", "selected", "pending", "accepted", "reserved", "countered", "declined"];

function avaliar(item) {
  const saida = ler(item.frase, { etapa: item.etapa, pedido: COM_PEDIDO.includes(item.etapa) ? PEDIDO_EM_ANDAMENTO : null });
  const pedido = saida.pedidos[0] || { quando: {} };
  const risco = interpretacao.avaliarRisco(item.frase);
  const erros = [];
  const esperada = NOMES_V2[item.intencao] || item.intencao;
  const obtida = risco ? "emergencia" : saida.intencoes[0].tipo;
  if (obtida !== esperada) erros.push(`intenção ${obtida} (esperado ${esperada})`);
  for (const [campo, esperado] of Object.entries(item.campos)) {
    let obtido;
    if (campo === "tipo_emergencia") obtido = risco;
    else if (["dia", "periodo", "horario", "depoisDe", "antesDe"].includes(campo)) obtido = pedido.quando[campo];
    else if (campo === "urgencia") obtido = pedido.urgencia === true ? "urgente" : pedido.urgencia === false ? "normal" : null;
    else if (campo === "ambiguo") obtido = saida.ambiguidades.some((amb) => amb.opcoes.some((id) => id.startsWith(esperado))) ? esperado : null;
    else if (campo === "sinal") obtido = saida.sinal;
    else if (campo === "escolha") obtido = saida.escolha;
    else obtido = pedido[campo];
    const igual = esperado === null ? obtido === null || obtido === undefined : JSON.stringify(obtido) === JSON.stringify(esperado);
    if (!igual) erros.push(`${campo}: ${JSON.stringify(obtido)} (esperado ${JSON.stringify(esperado)})`);
  }
  return erros;
}

test("normaliza acentos, pontuação, letras repetidas e abreviações", () => {
  assert.equal(nlu.normalizar("  É hoje... À TARDE!  "), "e hoje a tarde");
  assert.equal(nlu.normalizar("oiii"), "oi");
  assert.equal(nlu.normalizar("vc pode hj?"), "voce pode hoje");
  assert.equal(nlu.normalizar("tá pingando, blz"), "esta pingando beleza");
  assert.equal(nlu.normalizar("às 16:30"), "as 16h30");
  assert.equal(nlu.normalizar("dia 05/12"), "dia 05_12");
  assert.equal(nlu.normalizar("pingandooo"), "pingando");
  assert.equal(nlu.normalizar("qnd vc pode? tô em casa, td certo, vlw"), "quando voce pode estou em casa tudo certo valeu");
  assert.equal(nlu.normalizar("às quatro e meia"), "as 4 e meia");
  assert.equal(nlu.normalizar("uma torneira"), "uma torneira", "artigo não vira número");
});

test("corrige erros de digitação só contra o léxico: distância 1 até 7 letras, 2 a partir de 8", () => {
  assert.equal(nlu.corrigirPalavra("encanadro"), "encanador");
  assert.equal(nlu.corrigirPalavra("torniera"), "torneira");
  assert.equal(nlu.corrigirPalavra("pingano"), "pingando");
  assert.equal(nlu.corrigirPalavra("tomda"), "tomada");
  assert.equal(nlu.corrigirPalavra("cano"), "cano");
  assert.equal(nlu.corrigirPalavra("minha"), "minha", "palavra comum não muda");
  assert.equal(nlu.corrigirPalavra("pensando"), "pensando", "palavra comum não vira sintoma");
  assert.equal(nlu.corrigirPalavra("tomxyz"), "tomxyz", "longe demais do léxico");
});

test(`corpus: pelo menos 160 frases, 92% de acerto (${corpus.length} frases)`, () => {
  assert.ok(corpus.length >= 160);
  const falhas = [];
  for (const item of corpus) {
    const erros = avaliar(item);
    if (erros.length) falhas.push(`"${item.frase}" [${item.etapa}]: ${erros.join("; ")}`);
  }
  const acerto = (corpus.length - falhas.length) / corpus.length;
  console.log(`Corpus: ${corpus.length - falhas.length}/${corpus.length} = ${(acerto * 100).toFixed(1)}%`);
  if (falhas.length) console.log(`Falhas toleradas no corpus (${falhas.length}):\n${falhas.join("\n")}`);
  assert.ok(acerto >= 0.92, `acerto ${(acerto * 100).toFixed(1)}%\n${falhas.join("\n")}`);
});

for (const grupo of ["emergencia", "cancelar", "falso_positivo", "falso_urgencia", "negociacao"]) {
  test(`corpus: 100% de acerto no grupo ${grupo}`, () => {
    const itens = corpus.filter((item) => item.grupo === grupo);
    assert.ok(itens.length >= 5, `${grupo} com poucas frases`);
    const falhas = itens.map((item) => ({ item, erros: avaliar(item) })).filter(({ erros }) => erros.length);
    assert.deepEqual(falhas.map(({ item, erros }) => `${item.frase}: ${erros.join("; ")}`), []);
  });
}
