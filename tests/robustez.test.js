"use strict";

/*
 * Robustez (seção 14.3 da v4): teste combinatório de duas necessidades e
 * barreira de erro do store (C2).
 */
const assert = require("node:assert/strict");
const test = require("node:test");
const config = require("../public/js/config.js");
const clock = require("../public/js/clock.js");
const dialog = require("../public/js/dialog.js");
const store = require("../public/js/store.js");

const QUARTA = clock.interpretarRelogio("2026-12-02T10:00");

// 18 objetos do catálogo, com o artigo de cada um.
const OBJETOS = ["a torneira", "a descarga", "o registro", "o chuveiro", "a tomada", "o interruptor", "a luminária", "o ventilador de teto",
  "o suporte de TV", "a prateleira", "a cortina", "o varal", "o disjuntor", "o guarda-roupa", "a porta", "a fechadura", "o cano da pia", "o quadro"];
const VERBOS = ["consertar", "instalar", "trocar", "arrumar"];
const SUFIXOS = [", centro, sexta", " na zona sul amanhã de manhã", ""];

function responder(sessao, entrada, agora) {
  return dialog.responder(sessao, entrada, { agora, config, aleatorio: () => 0.4721 });
}

test("combinatório: duas necessidades com 18 objetos, 4 verbos e 3 sufixos, mais o primeiro toque, sem exceção", () => {
  let combinacoes = 0;
  const semResposta = [];
  for (let i = 0; i < OBJETOS.length; i += 1) {
    for (let j = i + 1; j < OBJETOS.length; j += 1) {
      for (const verbo of VERBOS) {
        for (const sufixo of SUFIXOS) {
          const texto = `preciso ${verbo} ${OBJETOS[i]} e ${OBJETOS[j]}${sufixo}`;
          let agora = QUARTA;
          let sessao = responder(dialog.criarSessao(), { tipo: "sistema", acao: "iniciar" }, agora).sessao;
          let resultado;
          try {
            resultado = responder(sessao, { tipo: "texto", conversa: "cliente", texto }, agora += 60000);
          } catch (erro) {
            assert.fail(`exceção em "${texto}": ${erro.message}`);
          }
          sessao = resultado.sessao;
          const doZe = resultado.saidas.filter((mensagem) => mensagem.autor === "ze");
          if (!doZe.length) semResposta.push(texto);
          const comAcao = [...doZe].reverse().find((mensagem) => mensagem.acoes.length && !["abrir_localizacao", "abrir_flow"].includes(mensagem.acoes[0].comando.tipo));
          if (comAcao) {
            try {
              responder(sessao, { tipo: "acao", mensagemId: comAcao.id, acaoId: comAcao.acoes[0].id }, agora += 60000);
            } catch (erro) {
              assert.fail(`exceção no primeiro toque de "${texto}" (${comAcao.acoes[0].titulo}): ${erro.message}`);
            }
          }
          combinacoes += 1;
        }
      }
    }
  }
  assert.equal(combinacoes, 153 * 4 * 3);
  assert.deepEqual(semResposta, [], "toda mensagem recebe resposta");
});

test("C1: chuveiro e prateleira pergunta a pista antes e segue com os dois pedidos", () => {
  let agora = QUARTA;
  let sessao = responder(dialog.criarSessao(), { tipo: "sistema", acao: "iniciar" }, agora).sessao;
  let resultado = responder(sessao, { tipo: "texto", conversa: "cliente", texto: "preciso consertar o chuveiro e instalar uma prateleira, centro, sexta" }, agora += 60000);
  sessao = resultado.sessao;
  const pista = resultado.saidas.find((mensagem) => mensagem.acoes.some((acao) => acao.titulo === "Sai fria"));
  assert.ok(pista, "pergunta a pista do chuveiro");
  assert.match(pista.texto, /No chuveiro, a água sai fria ou está vazando\?|no chuveiro, a água sai fria ou está vazando\?/i);
  resultado = responder(sessao, { tipo: "texto", conversa: "cliente", texto: "sai fria" }, agora += 60000);
  sessao = resultado.sessao;
  const comeco = resultado.saidas.find((mensagem) => /Começo por qual\?/.test(mensagem.texto));
  assert.ok(comeco, "depois da pista, oferece os dois pedidos");
  assert.deepEqual(comeco.acoes.map((acao) => acao.titulo), ["Chuveiro", "Prateleira"]);
});

test("10.5: na segunda vez seguida sem entender, oferece Ver serviços, exemplo e Falar com a equipe, sem repetir a frase", () => {
  let agora = QUARTA;
  let sessao = responder(dialog.criarSessao(), { tipo: "sistema", acao: "iniciar" }, agora).sessao;
  const textos = [];
  let ultimas = [];
  for (const texto of ["blablabla xyz", "qwerty asdf", "zzz kkk"]) {
    const resultado = responder(sessao, { tipo: "texto", conversa: "cliente", texto }, agora += 60000);
    sessao = resultado.sessao;
    ultimas = resultado.saidas.filter((mensagem) => mensagem.autor === "ze");
    textos.push(ultimas.map((mensagem) => mensagem.texto).join(" "));
  }
  assert.notEqual(textos[1], textos[2], "nunca a mesma frase duas vezes seguidas");
  const recuperacao = ultimas.find((mensagem) => mensagem.acoes.some((acao) => acao.titulo === "Falar com a equipe"));
  assert.ok(recuperacao, "oferece a equipe");
  assert.deepEqual(recuperacao.acoes.map((acao) => acao.titulo), ["Ver serviços", "Falar com a equipe"]);
  assert.match(recuperacao.texto, /por exemplo: torneira pingando no Centro, amanhã à tarde/);
  const equipe = responder(sessao, { tipo: "acao", mensagemId: recuperacao.id, acaoId: recuperacao.acoes[1].id }, agora += 60000);
  assert.match(equipe.saidas.filter((mensagem) => mensagem.autor === "ze").map((mensagem) => mensagem.texto).join("\n"), /^\*Equipe ZeTech\*\n/m);
});

test("C2: barreira de erro mostra a mensagem, responde e preserva a sessão", () => {
  const motorQuebrado = {
    responder(sessao, entrada) {
      if (entrada.tipo === "texto") throw new Error("falha simulada");
      return dialog.responder(sessao, entrada, { agora: QUARTA, config });
    },
    respostaDeFalha: dialog.respostaDeFalha,
  };
  const relogio = { agoraMs: () => QUARTA, estado: () => null };
  const erros = [];
  const original = console.error;
  console.error = (...args) => erros.push(args);
  try {
    const s = store.criarStore({ relogio, config, motor: motorQuebrado });
    const antes = s.sessao();
    const pedidosAntes = JSON.stringify(antes.pedidos);
    const resultado = s.entrada({ tipo: "texto", conversa: "cliente", texto: "minha torneira está pingando" });
    const textos = resultado.saidas.map((mensagem) => `${mensagem.autor}: ${mensagem.texto}`);
    assert.deepEqual(textos, ["cliente: minha torneira está pingando", `ze: ${dialog.FALHA}`]);
    assert.equal(JSON.stringify(s.sessao().pedidos), pedidosAntes, "nenhum pedido criado ou perdido");
    assert.equal(s.sessao().aparelho.perfilCliente, antes.aparelho.perfilCliente);
    assert.equal(erros.length, 1, "o erro vai ao console");
  } finally {
    console.error = original;
  }
});
