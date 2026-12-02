"use strict";

/*
 * Correções obrigatórias de interpretação (seção 4: B1 a B5, B8 a B10),
 * regras de risco da v2, seções 7.3 e 7.4 e validação de esquema.
 * Relógio fixo em quarta-feira 02/12/2026 10:00.
 */
const assert = require("node:assert/strict");
const test = require("node:test");
const config = require("../public/js/config.js");
const clock = require("../public/js/clock.js");
const nlu = require("../public/js/nlu.js");
const interpretacao = require("../public/js/interpretacao.js");
const esquema = require("../public/js/esquema-interpretacao.js");

const agora = clock.interpretarRelogio("2026-12-02T10:00");
const ler = (texto, extra = {}) => interpretacao.interpretar(texto, { agora, config, ...extra });

test("emergência: todos os gatilhos da v2 disparam antes da interpretação", () => {
  const casos = {
    gas: ["cheiro de gás", "vazamento de gás", "o gás está vazando", "botijão vazando"],
    fogo: ["pegando fogo", "saiu fogo da tomada", "chamas no fogão", "fumaça saindo do quadro", "soltou faísca", "estalos com cheiro de queimado"],
    choque: ["levei um choque", "alguém levou choque", "meu pai está ferido", "ela se machucou"],
    agua_energia: ["água perto da tomada", "alagou perto do quadro de luz", "tomada molhada", "pingando água no fio"],
  };
  for (const [tipo, frases] of Object.entries(casos)) {
    for (const frase of frases) assert.equal(interpretacao.avaliarRisco(frase), tipo, frase);
  }
});

test("emergência: falsos positivos não disparam", () => {
  for (const frase of ["chuveiro queimou", "meu chuveiro queimou", "lâmpada queimou", "tomada sem energia", "disjuntor caindo", "o disjuntor desarmou", "a torneira está vazando", "é urgente, tá alagando"]) {
    assert.equal(interpretacao.avaliarRisco(frase), null, frase);
  }
});

test("urgência: preferência de horário não é urgência; expressões explícitas são", () => {
  const urg = (texto) => (ler(texto).pedidos[0] || {}).urgencia ?? null;
  assert.equal(urg("hoje à tarde"), null);
  assert.equal(urg("preciso pra hoje"), null);
  assert.equal(urg("é urgente"), true);
  assert.equal(urg("o quanto antes"), true);
  assert.equal(urg("assim que puder"), true);
  assert.equal(urg("não é urgente"), false);
  assert.equal(urg("não precisa ser hoje"), false);
  const sinal = ler("a água está escorrendo sem parar");
  assert.equal(sinal.pedidos[0].urgencia, null);
  assert.equal(sinal.sinal, true);
});

test("B1: 'agora' solto não é urgência e o dia explícito vence", () => {
  // V5 (D6): zonas fictícias deram lugar a cidades reais; o caso continua o mesmo.
  const [pedido] = ler("agora quero instalar uma prateleira em Farroupilha quinta de manhã").pedidos;
  assert.deepEqual(
    { problemaId: pedido.problemaId, regiao: pedido.regiao, dia: pedido.quando.dia, periodo: pedido.quando.periodo, urgencia: pedido.urgencia },
    { problemaId: "prateleira", regiao: "4307906", dia: "2026-12-03", periodo: "manha", urgencia: null },
  );
  for (const frase of ["preciso agora, a pia entupiu", "agora mesmo", "é pra agora", "o mais rápido possível"]) {
    assert.equal(ler(frase).pedidos[0].urgencia, true, frase);
  }
  assert.equal(ler("é urgente, pode ser sexta de manhã").pedidos[0].urgencia, false, "dia explícito vence a pressa");
});

test("B2: chuveiro queimado, Bento Gonçalves, sábado de manhã, tudo numa mensagem", () => {
  const saida = ler("Preciso trocar um chuveiro que queimou. Moro em Bento Gonçalves, pode ser sábado de manhã?");
  const [pedido] = saida.pedidos;
  assert.equal(pedido.categoria, "eletricidade");
  assert.equal(pedido.problemaId, "chuveiro_eletrico");
  assert.equal(pedido.regiao, "4302105");
  assert.equal(pedido.quando.dia, "2026-12-05");
  assert.equal(pedido.quando.periodo, "manha");
  assert.deepEqual(saida.faltando, []);
  assert.deepEqual(saida.correcoes, []);
});

test("B3: horários por extenso", () => {
  const q = (texto) => ler(texto).pedidos[0].quando;
  assert.equal(q("amanhã depois das quatro").depoisDe, "16:00");
  assert.equal(q("amanhã depois das quatro").dia, "2026-12-03");
  assert.equal(q("às quatro e meia").horario, "16:30");
  assert.equal(q("lá pelas três da tarde").horario, "15:00");
  assert.equal(q("meio-dia").horario, "12:00");
  assert.equal(q("depois do almoço").depoisDe, "13:00");
  assert.equal(q("depois do almoço").periodo, "tarde");
  assert.equal(q("por volta das dez").horario, "10:00");
  assert.equal(q("às sete").horario, "19:00", "1 a 7 sem período vira tarde");
});

test("B4: duas necessidades viram dois pedidos com a mesma região e o mesmo quando", () => {
  const saida = ler("preciso trocar uma tomada e consertar a descarga, em caxias do sul, sábado de manhã");
  assert.deepEqual(saida.pedidos.map((pedido) => pedido.problemaId), ["tomada", "descarga"]);
  assert.deepEqual(saida.pedidos.map((pedido) => pedido.regiao), ["4305108", "4305108"]);
  assert.deepEqual(saida.pedidos.map((pedido) => pedido.quando.dia), ["2026-12-05", "2026-12-05"]);
  const mesmaArea = ler("a torneira pinga e a descarga não para");
  assert.equal(mesmaArea.pedidos.length, 1, "mesma área: um pedido com o segundo problema nos detalhes");
  assert.ok(mesmaArea.pedidos[0].detalhes.includes("mais:descarga"));
});

test("B5: pingar, pingando e pinga são o mesmo sinal", () => {
  for (const frase of ["a torneira pinga", "a torneira está pingando", "minha torneira voltou a pingar"]) {
    const [pedido] = ler(frase).pedidos;
    assert.equal(pedido.problemaId, "torneira", frase);
    assert.ok(pedido.detalhes.includes("pingando"), frase);
  }
  assert.ok(ler("minha torneira voltou a pingar").pedidos[0].detalhes.includes("recorrente"));
  const ralo = ler("meu ralo do banheiro tá com cheiro ruim").pedidos[0];
  assert.equal(ralo.problemaId, "entupimento");
  assert.ok(ralo.detalhes.includes("lugar:banheiro"));
  assert.equal(ler("a descarga não para").pedidos[0].problemaId, "descarga");
});

test("B8: referências ao histórico usam a conta só quando ela vem no contexto", () => {
  const conta = { regiao: "4305108", historico: [{ pedidoId: "H1", profissionalId: "h2", problemaId: "torneira", categoria: "hidraulica" }] };
  assert.equal(ler("pode ser no mesmo endereço", { conta }).referencias.enderecoSalvo, true);
  assert.equal(ler("lá em casa", { conta }).referencias.enderecoSalvo, true);
  assert.equal(ler("qual foi o último serviço que pedi?", { conta }).intencoes[0].tipo, "historico");
  assert.equal(ler("qual foi o último serviço que pedi?").intencoes[0].tipo, "precisa_acesso");
  assert.equal(ler("mesmo endereço").intencoes[0].tipo, "precisa_acesso");
  assert.equal(ler("o mesmo encanador da última vez", { conta }).referencias.profissionalAnterior, "h2");
});

test("B9: serviços não atendidos", () => {
  for (const frase of ["conserto de geladeira", "máquina de lavar", "ar-condicionado", "pintura", "jardinagem", "dedetização", "faxina"]) {
    const saida = ler(frase);
    assert.equal(saida.intencoes[0].tipo, "nao_atendido", frase);
    assert.ok(saida.servicoNaoAtendido, frase);
  }
});

test("B10: a interpretação não detecta emergência; avaliarRisco sim", () => {
  assert.equal(interpretacao.avaliarRisco("sinto cheiro de gás"), "gas");
  assert.ok(!ler("sinto cheiro de gás").intencoes.some((intencao) => intencao.tipo === "emergencia"));
  assert.equal(ler("preciso de um encanador").pedidos[0].categoria, "hidraulica");
});

test("7.3: ambiguidade vira pergunta de escolha, não palpite", () => {
  const saida = ler("o chuveiro está com problema");
  assert.equal(saida.pedidos[0].problemaId, null);
  assert.deepEqual(saida.ambiguidades[0].opcoes, ["chuveiro_eletrico", "chuveiro_vazando"]);
  assert.ok(saida.confiancaProblema < config.CONFIANCA_MINIMA);
});

test("7.3: correções, negação, mudança de assunto e perguntas", () => {
  const pedido = { categoria: "hidraulica", problemaId: "torneira", regiao: "4305108", urgencia: null, quando: { dia: "2026-12-03", periodo: "tarde" } };
  assert.deepEqual(ler("quinta não dá, pode ser sexta?", { pedido, etapa: "opcoes" }).correcoes, [{ campo: "dia", valor: "2026-12-04" }]);
  assert.deepEqual(ler("na verdade é em Farroupilha", { pedido }).correcoes, [{ campo: "regiao", valor: "4307906" }]);
  const troca = ler("esquece o chuveiro, agora é a tomada", { pedido: { ...pedido, categoria: "eletricidade", problemaId: "chuveiro_eletrico" } });
  assert.equal(troca.mudancaDeAssunto, true);
  assert.equal(troca.pedidos[0].problemaId, "tomada");
  assert.equal(ler("vocês fazem pintura?").intencoes[0].tipo, "nao_atendido");
  assert.equal(ler("quanto custa?").intencoes[0].tipo, "pergunta_valor");
  const lugar = ler("o ralo não é na cozinha, é no banheiro").pedidos[0];
  assert.ok(!lugar.detalhes.includes("lugar:cozinha"));
  assert.ok(lugar.detalhes.includes("lugar:banheiro"));
});

test("esquema: saída válida passa; saída inválida vira confiança zero", () => {
  const boa = ler("torneira pingando no centro de caxias do sul amanhã à tarde");
  assert.equal(esquema.validar(boa).valida, true);
  const estragos = [
    (saida) => { saida.pedidos[0].problemaId = "geladeira"; },
    (saida) => { saida.pedidos[0].regiao = "zona oeste"; },
    (saida) => { saida.intencoes = [{ tipo: "reservar_tudo", confianca: 1 }]; },
    (saida) => { saida.confianca = 7; },
    (saida) => { saida.pedidos[0].quando.dia = "amanhã"; },
    (saida) => { saida.pedidos[0].detalhes = ["texto livre do cliente"]; },
  ];
  for (const estragar of estragos) {
    const copia = structuredClone(boa);
    estragar(copia);
    const resultado = esquema.validar(copia);
    assert.equal(resultado.valida, false);
    assert.equal(resultado.saida.confianca, 0);
    assert.equal(resultado.saida.intencoes[0].tipo, "desconhecido");
    assert.deepEqual(resultado.saida.pedidos, []);
  }
  const semImplementacao = interpretacao.interpretar("oi", { agora, config: { ...config, INTERPRETADOR: "modelo" } });
  assert.equal(semImplementacao.confianca, 0, "interpretador inexistente não age");
});

test("valor e nota digitados", () => {
  assert.equal(nlu.lerValor("200"), 200);
  assert.equal(nlu.lerValor("R$ 1.500"), 1500);
  assert.equal(nlu.lerValor("180 reais"), 180);
  assert.equal(nlu.lerValor("duzentos"), null);
  assert.equal(nlu.lerNota("5"), 5);
  assert.equal(nlu.lerNota("nota 4"), 4);
  assert.equal(nlu.lerNota("cinco estrelas"), 5);
});

// D12c (OBS-E06-01): "continua" era corrigido para "cortina" e a continuação virava pedido de reparos.
test("D12c: palavras de continuidade não viram serviço, dia ou período pelo corretor", () => {
  for (const palavra of ["continua", "continuam", "continue", "continuando", "seguindo", "seguimos", "aguardando", "conversa", "conversar", "certinho"]) {
    assert.equal(nlu.corrigirPalavra(palavra), palavra, palavra);
  }
  // Erros de digitação reais continuam corrigidos.
  assert.equal(nlu.corrigirPalavra("tornera"), "torneira");
  assert.equal(nlu.corrigirPalavra("chuvero"), "chuveiro");
  assert.equal(nlu.corrigirPalavra("eletrisista"), "eletricista");
  assert.equal(ler("sigo aguardando, segue certinho").pedidos.length, 0, "nem segunda-feira nem cedinho");
});

test("D12c: continuação de pedido sem oferta não troca a área; outra área sem marca é troca implícita", () => {
  const pedido = { categoria: "hidraulica", problemaId: "torneira", regiao: "4214706", urgencia: false, quando: { dia: "2026-12-03", periodo: "tarde" } };
  const contexto = { pedido, etapa: "sem_opcoes" };
  const continua = ler("O conserto continua em Rio dos Cedros. O que posso fazer?", contexto);
  assert.equal(continua.pedidos[0].problemaId, null);
  assert.equal(continua.pedidos[0].categoria, null);
  assert.equal(continua.pedidos[0].regiao, "4214706");
  assert.equal(continua.mudancaDeAssunto, false);
  assert.equal(continua.trocaImplicita, false);
  assert.equal(ler("Ainda preciso do conserto da torneira.", contexto).trocaImplicita, false);

  const implicita = ler("E a cortina?", contexto);
  assert.equal(implicita.pedidos[0].problemaId, "cortina");
  assert.equal(implicita.mudancaDeAssunto, true, "o sinal anterior continua para pedidos já enviados");
  assert.equal(implicita.trocaImplicita, true);
  assert.equal(ler("quero instalar uma cortina", contexto).trocaImplicita, true);
  assert.equal(esquema.validar(implicita).valida, true);

  for (const explicita of ["Esquece a torneira, quero instalar uma cortina.", "na verdade é a cortina", "em vez da torneira, a cortina"]) {
    const saida = ler(explicita, contexto);
    assert.equal(saida.mudancaDeAssunto, true, explicita);
    assert.equal(saida.trocaImplicita, false, explicita);
  }
  assert.equal(ler("a descarga não para de correr", contexto).trocaImplicita, false, "mesma área segue o caminho anterior");

  const estragada = structuredClone(implicita);
  estragada.trocaImplicita = "sim";
  assert.equal(esquema.validar(estragada).valida, false);
  assert.equal(esquema.vazia().trocaImplicita, false);
});
