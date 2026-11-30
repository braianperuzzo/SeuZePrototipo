"use strict";

/*
 * Reputação verificável (V5). Uma avaliação por pedido, só depois de o
 * cliente reconhecer a realização do serviço; pedido cancelado ou não
 * executado não gera estrela. A nota exibida é (soma da semente + notas) /
 * (contagem da semente + notas), com uma casa e a quantidade ao lado.
 * A semente de cada profissional é documentada em data/profissionais.js
 * (nota simulada × quantidade simulada, arredondada). Nenhuma crítica é
 * excluída automaticamente; contestação abre moderação motivada.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});

  function garantir(sessao) {
    if (!sessao.avaliacoes) sessao.avaliacoes = {};
    return sessao.avaliacoes;
  }

  function doPedido(sessao, pedidoId) {
    return Object.values(sessao.avaliacoes || {}).find((item) => item.pedidoId === pedidoId) || null;
  }

  // elegivel: o pedido teve a realização confirmada pelo cliente e não foi cancelado.
  function registrar(sessao, { pedidoId, profissionalId, clienteId, nota, elegivel, em }) {
    garantir(sessao);
    if (!elegivel) return { ok: false, motivo: "inelegivel" };
    if (!Number.isInteger(nota) || nota < 1 || nota > 5) return { ok: false, motivo: "nota_invalida" };
    const existente = doPedido(sessao, pedidoId);
    if (existente) return { ok: false, motivo: "ja_avaliado", avaliacao: existente };
    const avaliacao = { id: `V${pedidoId}`, pedidoId, profissionalId, clienteId, nota, criadaEm: em, situacao: "publicada", moderacao: [] };
    sessao.avaliacoes[avaliacao.id] = avaliacao;
    return { ok: true, avaliacao };
  }

  function contestar(sessao, { avaliacaoId, autor, em }) {
    const avaliacao = sessao.avaliacoes && sessao.avaliacoes[avaliacaoId];
    if (!avaliacao || avaliacao.situacao !== "publicada") return { ok: false };
    avaliacao.situacao = "em_moderacao";
    avaliacao.moderacao.push({ em, autor, acao: "contestada" });
    return { ok: true, avaliacao };
  }

  function moderar(sessao, { avaliacaoId, autor, fundamento, manter, em }) {
    const avaliacao = sessao.avaliacoes && sessao.avaliacoes[avaliacaoId];
    if (!avaliacao || avaliacao.situacao !== "em_moderacao" || !fundamento) return { ok: false };
    avaliacao.situacao = manter ? "publicada" : "removida";
    avaliacao.moderacao.push({ em, autor, acao: manter ? "mantida" : "removida", fundamento });
    return { ok: true, avaliacao };
  }

  // Semente documentada: soma = arredondar(nota × contagem).
  function semente(profissional) {
    if (!profissional || profissional.avaliacaoSimulada === null || profissional.avaliacaoSimulada === undefined) return { soma: 0, contagem: 0 };
    const contagem = profissional.avaliacoesSimuladas ?? profissional.servicosSimulados ?? 0;
    return { soma: Math.round(profissional.avaliacaoSimulada * contagem), contagem };
  }

  function reputacao(sessao, profissional) {
    const base = semente(profissional);
    const novas = Object.values(sessao.avaliacoes || {}).filter((item) => item.profissionalId === profissional.id && item.situacao !== "removida");
    const soma = base.soma + novas.reduce((total, item) => total + item.nota, 0);
    const contagem = base.contagem + novas.length;
    return { media: contagem ? Math.round((soma / contagem) * 10) / 10 : null, contagem, novas: novas.length };
  }

  const avaliacoes = { garantir, doPedido, registrar, contestar, moderar, semente, reputacao };
  SeuZe.avaliacoes = avaliacoes;
  if (typeof module === "object" && module.exports) module.exports = avaliacoes;
})(globalThis);
