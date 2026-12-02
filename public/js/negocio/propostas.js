"use strict";

/*
 * Negociação bilateral (V5, "Contratação e negociação bilateral"). Cada
 * proposta é imutável e identificada (id, revisão, parentId), com autor,
 * destinatário, valor de mão de obra em centavos, vaga (início e fim) e
 * validade. Estados: enviada → aceita | recusada | expirada | substituida |
 * retirada. Uma revisão ativa por negociação; só o destinatário aceita ou
 * contrapõe; aceitar uma proposta já substituída nunca confirma a anterior.
 * Até MAX_REVISOES revisões depois da oferta inicial (D7).
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  const financeiro = SeuZe.financeiro || (typeof require === "function" ? require("./financeiro.js") : undefined);

  const MAX_REVISOES = 3;

  function garantir(sessao) {
    if (!sessao.propostas) sessao.propostas = {};
    if (!sessao.propostasSeq) sessao.propostasSeq = 0;
    return sessao;
  }

  function doPedido(sessao, pedidoId) {
    return Object.values(sessao.propostas || {}).filter((item) => item.pedidoId === pedidoId).sort((a, b) => a.rev - b.rev);
  }

  function vigente(sessao, pedidoId) {
    return doPedido(sessao, pedidoId).find((item) => item.estado === "enviada") || null;
  }

  function aceita(sessao, pedidoId) {
    const lista = doPedido(sessao, pedidoId).filter((item) => item.estado === "aceita");
    return lista[lista.length - 1] || null;
  }

  function revisoesUsadas(sessao, pedidoId) {
    return doPedido(sessao, pedidoId).filter((item) => item.rev > 0).length;
  }

  /*
   * Envia uma proposta. revisaoBase: a revisão que o autor estava vendo; se
   * outra já a substituiu (envio concorrente), a nova é recusada e o autor revisa.
   */
  function enviar(sessao, { pedidoId, autorPapel, autorId, destinatarioId, maoDeObra, vaga, em, validadeMs, revisaoBase = null, origem = "participante", inicial = false, finalidade = "condicoes", termos = null }) {
    garantir(sessao);
    if (!autorId || !destinatarioId || autorId === destinatarioId || !["cliente", "profissional"].includes(autorPapel)) return { ok: false, motivo: "sem_permissao" };
    if (finalidade === "condicoes" && financeiro.preReservaConfirmada(sessao.financeiro || {}, pedidoId)) return { ok: false, motivo: "sinal_confirmado" };
    if (!Number.isSafeInteger(maoDeObra) || maoDeObra <= 0) return { ok: false, motivo: "valor_invalido" };
    let composicao;
    try {
      composicao = financeiro.comporOrcamento(maoDeObra, termos?.itens, vaga);
    } catch {
      return { ok: false, motivo: "valor_invalido" };
    }
    const atual = vigente(sessao, pedidoId);
    if ((atual?.rev ?? null) !== revisaoBase) return { ok: false, motivo: "revisao_antiga", vigente: atual };
    if (atual && em >= atual.validaAte) return { ok: false, motivo: "expirada", vigente: atual };
    if (atual && (atual.destinatarioId !== autorId || atual.autorId !== destinatarioId)) return { ok: false, motivo: "sem_permissao" };
    const lista = doPedido(sessao, pedidoId);
    const ultima = lista[lista.length - 1] || null;
    if (ultima && revisoesUsadas(sessao, pedidoId) >= MAX_REVISOES) return { ok: false, motivo: "limite_revisoes", vigente: atual };
    sessao.propostasSeq += 1;
    const proposta = {
      id: `N${String(sessao.propostasSeq).padStart(4, "0")}`, pedidoId, rev: ultima ? ultima.rev + 1 : (inicial ? 0 : 1), parentId: ultima ? ultima.id : null,
      finalidade, termos: termos ? { ...termos, itens: { ...termos.itens } } : null, composicao,
      autorPapel, autorId, destinatarioId, maoDeObra, vaga: vaga ? { ...vaga } : null, criadaEm: em, validaAte: em + validadeMs, estado: "enviada", origem, respondidaEm: null,
    };
    if (atual) {
      atual.estado = "substituida";
      atual.respondidaEm = em;
    }
    sessao.propostas[proposta.id] = proposta;
    return { ok: true, proposta, substituida: atual };
  }

  // Só o destinatário responde, e só à revisão vigente e dentro da validade.
  function responder(sessao, { propostaId, contaId, aceitar, em }) {
    const proposta = sessao.propostas && sessao.propostas[propostaId];
    if (!proposta) return { ok: false, motivo: "inexistente" };
    if (proposta.destinatarioId !== contaId) return { ok: false, motivo: "sem_permissao" };
    if (proposta.finalidade === "condicoes" && financeiro.preReservaConfirmada(sessao.financeiro || {}, proposta.pedidoId)) return { ok: false, motivo: "sinal_confirmado" };
    if (proposta.estado === "enviada" && em >= proposta.validaAte) {
      expirarProposta(proposta, em);
      return { ok: false, motivo: "expirada", proposta };
    }
    if (proposta.estado !== "enviada") return { ok: false, motivo: proposta.estado, proposta };
    if (vigente(sessao, proposta.pedidoId)?.id !== proposta.id || typeof aceitar !== "boolean") return { ok: false, motivo: "revisao_antiga", proposta };
    proposta.estado = aceitar ? "aceita" : "recusada";
    proposta.respondidaEm = em;
    return { ok: true, proposta };
  }

  function retirar(sessao, { propostaId, contaId, em }) {
    const proposta = sessao.propostas && sessao.propostas[propostaId];
    if (!proposta || proposta.autorId !== contaId || proposta.estado !== "enviada") return { ok: false };
    proposta.estado = "retirada";
    proposta.respondidaEm = em;
    return { ok: true, proposta };
  }

  function expirarProposta(proposta, em) {
    proposta.estado = "expirada";
    proposta.respondidaEm = em;
  }

  function expirar(sessao, em) {
    const vencidas = [];
    for (const proposta of Object.values(sessao.propostas || {})) {
      if (proposta.estado === "enviada" && em >= proposta.validaAte) {
        expirarProposta(proposta, em);
        vencidas.push(proposta);
      }
    }
    return vencidas;
  }

  // Encerra a negociação (pedido cancelado ou trocado): a revisão vigente é retirada.
  function encerrar(sessao, pedidoId, em) {
    const atual = vigente(sessao, pedidoId);
    if (atual) {
      atual.estado = "retirada";
      atual.respondidaEm = em;
    }
    return atual;
  }

  const propostas = { MAX_REVISOES, garantir, doPedido, vigente, aceita, revisoesUsadas, enviar, responder, retirar, expirar, expirarProposta, encerrar };
  SeuZe.propostas = propostas;
  if (typeof module === "object" && module.exports) module.exports = propostas;
})(globalThis);
