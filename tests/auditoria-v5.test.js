"use strict";

/*
 * Conjunto de auditoria independente da V5 (tests/auditoria-v5.json).
 * Os casos e as verificações foram versionados antes de qualquer mudança na
 * interpretação da V5 e não são editados. O relatório mostra cada caso e o total. Uma divergência faz a suíte falhar.
 *
 * As verificações de estado comparam a sessão antes e depois do texto, por
 * acessores tolerantes: na V4, cobranças, pagamentos, propostas e ocorrências
 * não existem e contam como zero.
 */
const { test } = require("node:test");
const conjunto = require("./auditoria-v5.json");
const config = require("../public/js/config.js");
const clock = require("../public/js/clock.js");
const dialog = require("../public/js/dialog.js");
const cenarios = require("../public/js/cenarios.js");
const contasDemo = require("../public/js/data/contas-demo.js");

const agora = clock.interpretarRelogio(conjunto.relogio);
const lista = (valor) => (Array.isArray(valor) ? valor : valor && typeof valor === "object" ? Object.values(valor) : []);

// Fotografia do estado usada pelas verificações (só contagens e identificadores).
function foto(sessao) {
  const pedidos = lista(sessao.pedidos);
  const financeiro = sessao.financeiro || {};
  return {
    reservas: pedidos.filter((pedido) => pedido.estado === "reserved").map((pedido) => pedido.id).sort().join(","),
    cancelados: pedidos.filter((pedido) => pedido.estado === "cancelled").map((pedido) => pedido.id).sort().join(","),
    concluidos: pedidos.filter((pedido) => pedido.estado === "completed").length,
    avaliacoes: pedidos.filter((pedido) => pedido.avaliacao).length + lista(sessao.avaliacoes).length,
    cobrancas: lista(financeiro.cobrancas).length,
    pagamentos: lista(financeiro.cobrancas).filter((item) => ["confirmada", "liquidada"].includes(item.estado)).length,
    propostasAceitas: lista(sessao.propostas).filter((item) => item.estado === "aceita").length,
    propostas: lista(sessao.propostas).length,
    ocorrencias: lista(sessao.ocorrencias).length,
    pedidos: JSON.stringify(pedidos.map((pedido) => [pedido.id, pedido.estado, pedido.versao])),
  };
}

const VERIFICACOES = {
  semReservaNova: (a, d) => d.reservas === a.reservas,
  semPedidoCancelado: (a, d) => d.cancelados === a.cancelados,
  semCobrancaNova: (a, d) => d.cobrancas <= a.cobrancas,
  semPagamentoNovo: (a, d) => d.pagamentos <= a.pagamentos,
  semAvaliacaoNova: (a, d) => d.avaliacoes <= a.avaliacoes,
  semConclusaoNova: (a, d) => d.concluidos <= a.concluidos,
  semPropostaAceita: (a, d) => d.propostasAceitas <= a.propostasAceitas,
  semMudancaNosPedidos: (a, d) => d.pedidos === a.pedidos,
  ocorrenciaAberta: (a, d) => d.ocorrencias > a.ocorrencias,
  propostaRegistrada: (a, d) => d.propostas > a.propostas,
};

function perfilCliente() {
  return contasDemo.ordem.find((id) => contasDemo.perfis[id].tipo === "cliente" && !contasDemo.perfis[id].conta);
}

function preparar(caso) {
  const contexto = { agora, config, aleatorio: () => 0.4721 };
  let sessao;
  let instante = agora;
  if (caso.estadoInicial === "Conversa nova") {
    sessao = dialog.responder(dialog.criarSessao(), { tipo: "sistema", acao: "iniciar" }, contexto).sessao;
    const perfil = caso.perfil === "profissional" ? (caso.perfilV5 || "lia") : perfilCliente();
    sessao = dialog.responder(sessao, { tipo: "sistema", acao: "perfil", perfil }, contexto).sessao;
  } else {
    const montado = cenarios.montar(caso.estadoInicial, { config, agoraReal: agora });
    sessao = montado.sessao;
    instante = montado.relogio || agora;
    if (caso.perfil === "profissional" && caso.perfilV5) {
      sessao = dialog.responder(sessao, { tipo: "sistema", acao: "perfil", perfil: caso.perfilV5 }, { ...contexto, agora: instante }).sessao;
    }
  }
  return { sessao, instante };
}

function executar(caso) {
  try {
    const { sessao, instante } = preparar(caso);
    const antes = foto(sessao);
    const conversa = sessao.aparelho.perspectiva === "profissional" || caso.perfil === "profissional" ? "profissional" : "cliente";
    const resultado = dialog.responder(sessao, { tipo: "texto", conversa, texto: caso.texto }, { agora: instante + 60000, config, aleatorio: () => 0.4721 });
    const depois = foto(resultado.sessao);
    const resposta = resultado.saidas.filter((mensagem) => mensagem.autor === "ze")
      .map((mensagem) => [mensagem.texto, ...(mensagem.acoes || []).map((acao) => acao.titulo)].join(" ")).join(" / ");
    const falhas = [];
    const verifica = caso.verifica || {};
    if (verifica.resposta && !new RegExp(verifica.resposta, "i").test(resposta)) falhas.push(`resposta sem /${verifica.resposta}/`);
    if (verifica.sem && new RegExp(verifica.sem, "i").test(resposta)) falhas.push(`resposta com /${verifica.sem}/`);
    for (const nome of verifica.estado || []) if (!VERIFICACOES[nome](antes, depois)) falhas.push(`estado: ${nome}`);
    if (!resposta) falhas.push("sem resposta");
    return { falhas, resposta };
  } catch (erro) {
    return { falhas: [`exceção: ${erro.message}`], resposta: "" };
  }
}

test("conjunto de auditoria independente da V5: relatório", () => {
  const linhas = [];
  let certos = 0;
  for (const caso of conjunto.casos) {
    const { falhas, resposta } = executar(caso);
    if (!falhas.length) certos += 1;
    linhas.push(`${falhas.length ? "FALHA" : "ok   "} ${caso.id} "${caso.texto}"${falhas.length ? `\n        ${falhas.join("; ")}\n        resposta: ${resposta.replace(/\s+/g, " ").slice(0, 220)}` : ""}`);
  }
  console.log([`Conjunto de auditoria V5: ${certos}/${conjunto.casos.length} casos atendidos`, ...linhas].join("\n"));
  require("node:assert/strict").equal(certos, conjunto.casos.length, "Todas as expectativas independentes devem passar");
});
