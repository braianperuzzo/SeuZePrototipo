"use strict";

/*
 * Repositório de pedidos (seções 6.8 e 6.9). Fonte única para cliente e
 * profissional: as duas conversas leem o mesmo registro. Funções puras sobre
 * a lista de pedidos; as transições continuam em model.js.
 *
 * Toda consulta recebe a conta e filtra: cada conta só vê pedidos em que é
 * o cliente ou o profissional.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const financeiro = dep("financeiro", "./negocio/financeiro.js");
  const model = dep("model", "./model.js");
  const clock = dep("clock", "./clock.js");

  const OCUPAM_VAGA = Object.freeze(["pending", "accepted", "reserved"]);

  function daConta(pedidos, conta) {
    if (!conta) return [];
    if (conta.tipo === "cliente") return pedidos.filter((pedido) => pedido.clienteId === conta.id);
    const id = conta.profissional && conta.profissional.id;
    return id ? pedidos.filter((pedido) => pedido.profissionalId === id) : [];
  }

  function emAberto(pedidos, conta) {
    return daConta(pedidos, conta).filter((pedido) => !model.FINAIS.includes(pedido.estado) && pedido.estado !== "draft");
  }

  // Concluídos (uma vez cada) e cancelados depois de enviados, do mais recente ao mais antigo.
  function historico(pedidos, conta) {
    return daConta(pedidos, conta)
      .filter((pedido) => pedido.estado === "completed" || (pedido.estado === "cancelled" && pedido.vaga))
      .sort((a, b) => (b.atualizadoEm || 0) - (a.atualizadoEm || 0));
  }

  function porChave(pedidos, chave) {
    return chave ? pedidos.find((pedido) => pedido.chave === chave) || null : null;
  }

  // Vagas ocupadas por outros pedidos (e por ocupações simuladas), para a agenda não oferecer duas vezes.
  function ocupadas(pedidos, extras = [], excetoPedidoId = null) {
    const lista = [...extras];
    for (const pedido of pedidos) {
      if (pedido.id === excetoPedidoId) continue;
      if (pedido.reservaAnterior?.vaga) lista.push(pedido.reservaAnterior.vaga);
      if (OCUPAM_VAGA.includes(pedido.estado) && pedido.vaga) lista.push(pedido.vaga);
      if (pedido.estado === "countered") {
        if (pedido.vaga) lista.push(pedido.vaga);
        if (pedido.vagaProposta) lista.push(pedido.vagaProposta);
      }
    }
    return lista;
  }

  function concluidoEm(pedido) {
    return pedido.eventos.find((item) => item.tipo === "completed")?.em ?? null;
  }

  // O histórico migrado sem registro financeiro fica fora dos ganhos.

  function ganhosDoMes(pedidos, profissionalId, agora, config, fin) {
    const mes = clock.chaveDia(agora).slice(0, 7);
    const extrato = fin && financeiro.extrato(fin, { profissionalId, base: "conclusao" });
    const porPedido = new Map((extrato?.linhas || []).map((l) => [l.pedidoId, l]));
    const itens = pedidos
      .filter((pedido) => pedido.profissionalId === profissionalId && pedido.estado === "completed" && !pedido.historicoV4)
      .filter((pedido) => !fin || porPedido.has(pedido.id) || !financeiro.fechamentoVigente(fin, pedido.id))
      .map((pedido) => {
        const linha = porPedido.get(pedido.id);
        const valores = linha ? { valorFinal: linha.bruto / 100, comissao: linha.comissao / 100, liquido: linha.liquido / 100 }
          : model.calcularValores(pedido, config);
        return { pedido, em: concluidoEm(pedido), valores, repassado: linha?.valorRepassado ?? null };
      })
      .filter(({ em }) => em !== null && clock.chaveDia(em).slice(0, 7) === mes)
      .sort((a, b) => a.em - b.em);
    const somar = (campo) => Math.round(itens.reduce((total, item) => total + Math.round((item.valores[campo] || 0) * 100), 0)) / 100;
    return { itens, total: somar("valorFinal"), comissao: somar("comissao"), liquido: somar("liquido") };
  }

  // Uma busca revista conserva o contexto necessário para reconstruir as ofertas anteriores.
  function paraArmazenar(pedido) {
    const { preferencia, ...resto } = pedido;
    return { ...resto, quando: { ...preferencia } };
  }

  function guardavel(pedido) {
    return pedido.estado !== "draft" || Boolean(pedido.ofertasAnteriores?.length);
  }

  function deArmazenamento(dados) {
    const { quando, ...resto } = dados;
    return model.criarPedido(dados.id, { ...resto, preferencia: { ...(quando || {}) } });
  }

  const pedidos = { OCUPAM_VAGA, daConta, emAberto, historico, porChave, ocupadas, concluidoEm, ganhosDoMes, paraArmazenar, guardavel, deArmazenamento };
  SeuZe.pedidos = pedidos;
  if (typeof module === "object" && module.exports) module.exports = pedidos;
})(globalThis);
