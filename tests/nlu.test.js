"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const config = require("../public/js/config.js");
const clock = require("../public/js/clock.js");
const nlu = require("../public/js/nlu.js");
const dialog = require("../public/js/dialog.js");
const corpus = require("./corpus.json");

const agora = clock.interpretarRelogio("2026-12-02T10:00");
const analisar = (frase, etapa) => nlu.analisar(frase, { agora, config, etapa });

function avaliar(item) {
  const resultado = analisar(item.frase, item.etapa);
  const erros = [];
  if (resultado.intencao.nome !== item.intencao) erros.push(`intenção ${resultado.intencao.nome} (esperado ${item.intencao})`);
  for (const [campo, esperado] of Object.entries(item.campos)) {
    let obtido;
    if (campo === "tipo_emergencia") obtido = resultado.intencao.tipo;
    else if (["dia", "periodo", "horario", "depoisDe", "antesDe"].includes(campo)) obtido = resultado.campos.preferencia[campo];
    else obtido = resultado.campos[campo];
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
});

test("corrige erros de digitação só em palavras de 5 letras ou mais", () => {
  assert.equal(nlu.corrigirPalavra("encanadro"), "encanador");
  assert.equal(nlu.corrigirPalavra("torniera"), "torneira");
  assert.equal(nlu.corrigirPalavra("pingano"), "pingando");
  assert.equal(nlu.corrigirPalavra("tomda"), "tomada");
  assert.equal(nlu.corrigirPalavra("cano"), "cano");
  assert.equal(nlu.corrigirPalavra("pia"), "pia");
  assert.equal(nlu.corrigirPalavra("minha"), "minha", "palavra comum não muda");
});

test(`corpus: pelo menos 100 frases e 90% de acerto (${corpus.length} frases)`, () => {
  assert.ok(corpus.length >= 100);
  const falhas = [];
  for (const item of corpus) {
    const erros = avaliar(item);
    if (erros.length) falhas.push(`"${item.frase}" [${item.etapa}]: ${erros.join("; ")}`);
  }
  const acerto = (corpus.length - falhas.length) / corpus.length;
  assert.ok(acerto >= 0.9, `acerto ${(acerto * 100).toFixed(1)}%\n${falhas.join("\n")}`);
  if (falhas.length) console.log(`Falhas toleradas no corpus (${falhas.length}):\n${falhas.join("\n")}`);
});

for (const grupo of ["emergencia", "cancelar", "falso_positivo"]) {
  test(`corpus: 100% de acerto no grupo ${grupo}`, () => {
    const itens = corpus.filter((item) => item.grupo === grupo);
    assert.ok(itens.length >= 8, `${grupo} com poucas frases`);
    const falhas = itens.map((item) => ({ item, erros: avaliar(item) })).filter(({ erros }) => erros.length);
    assert.deepEqual(falhas.map(({ item, erros }) => `${item.frase}: ${erros.join("; ")}`), []);
  });
}

test("emergência: todos os gatilhos disparam", () => {
  const casos = {
    gas: ["cheiro de gás", "vazamento de gás", "o gás está vazando", "botijão vazando"],
    fogo: ["pegando fogo", "saiu fogo da tomada", "chamas no fogão", "fumaça saindo do quadro", "soltou faísca", "estalos com cheiro de queimado"],
    choque: ["levei um choque", "alguém levou choque", "meu pai está ferido", "ela se machucou"],
    agua_energia: ["água perto da tomada", "alagou perto do quadro de luz", "tomada molhada", "pingando água no fio"],
  };
  for (const [tipo, frases] of Object.entries(casos)) {
    for (const frase of frases) assert.equal(nlu.detectarEmergencia(nlu.normalizar(frase)), tipo, frase);
  }
});

test("emergência: falsos positivos não disparam", () => {
  for (const frase of ["chuveiro queimou", "meu chuveiro queimou", "lâmpada queimou", "tomada sem energia", "disjuntor caindo", "o disjuntor desarmou", "a torneira está vazando", "é urgente, tá alagando"]) {
    assert.equal(nlu.detectarEmergencia(nlu.normalizar(frase)), null, frase);
  }
});

test("emergência: nenhum texto orienta mexer em registro, disjuntor ou fiação", () => {
  const textos = [...Object.values(dialog.TEXTOS_EMERGENCIA), dialog.SEGUNDA_EMERGENCIA];
  for (const texto of textos) {
    const normal = nlu.normalizar(texto);
    assert.doesNotMatch(normal, /\b(registro|disjuntor|disjuntores|quadro|chave geral|feche|fechar|abra|abrir|mexa|mexer|desarme|desarmar|conserte|consertar|apague|apagar|tente|desligue a energia|desligar a energia)\b/, texto);
  }
  assert.match(dialog.TEXTOS_EMERGENCIA.gas, /193/);
  assert.match(dialog.TEXTOS_EMERGENCIA.choque, /192/);
});

test("urgência: preferência de horário não é urgência; expressões explícitas são; sinais só sinalizam", () => {
  assert.equal(analisar("hoje à tarde").campos.urgencia, null);
  assert.equal(analisar("preciso pra hoje").campos.urgencia, null);
  assert.equal(analisar("é urgente").campos.urgencia, "urgente");
  assert.equal(analisar("o quanto antes").campos.urgencia, "urgente");
  assert.equal(analisar("assim que puder").campos.urgencia, "urgente");
  assert.equal(analisar("não é urgente").campos.urgencia, "normal");
  const sinal = analisar("a água está escorrendo sem parar");
  assert.equal(sinal.campos.urgencia, null);
  assert.equal(sinal.campos.sinal, true);
});

test("descrição: intenção global, pergunta pura ou texto curto não viram problema", () => {
  assert.equal(nlu.aceitaComoProblema(analisar("Como funciona?", "problema")), false);
  assert.equal(nlu.aceitaComoProblema(analisar("cancela tudo", "problema")), false);
  assert.equal(nlu.aceitaComoProblema(analisar("e agora?", "problema")), false);
  assert.equal(nlu.aceitaComoProblema(analisar("oi", "problema")), false);
  assert.equal(nlu.descreveProblema(analisar("Preciso de um encanador hoje à tarde", "problema")), false);
  assert.equal(nlu.descreveProblema(analisar("está fazendo um barulho estranho", "problema")), true);
  assert.equal(nlu.descreveProblema(analisar("torneira", "problema")), true);
});

test("valor digitado pelo profissional", () => {
  assert.equal(nlu.lerValor("200"), 200);
  assert.equal(nlu.lerValor("R$ 1.500"), 1500);
  assert.equal(nlu.lerValor("180 reais"), 180);
  assert.equal(nlu.lerValor("R$ 200,00"), 200);
  assert.equal(nlu.lerValor("duzentos"), null);
});
