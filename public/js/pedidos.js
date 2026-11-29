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
      if (OCUPAM_VAGA.includes(pedido.estado) && pedido.vaga) lista.push({ profissionalId: pedido.vaga.profissionalId, inicio: pedido.vaga.inicio });
      if (pedido.estado === "countered" && pedido.vagaProposta) lista.push({ profissionalId: pedido.vagaProposta.profissionalId, inicio: pedido.vagaProposta.inicio });
    }
    return lista;
  }

  // Ganhos do mês pelo cálculo único (calcularValores).
  function ganhosDoMes(pedidos, profissionalId, agora, config) {
    const mes = clock.chaveDia(agora).slice(0, 7);
    const itens = pedidos
      .filter((pedido) => pedido.profissionalId === profissionalId && pedido.estado === "completed"
        && clock.chaveDia(pedido.atualizadoEm || agora).slice(0, 7) === mes)
      .sort((a, b) => (a.atualizadoEm || 0) - (b.atualizadoEm || 0))
      .map((pedido) => ({ pedido, valores: model.calcularValores(pedido, config) }));
    const somar = (campo) => Math.round(itens.reduce((total, item) => total + Math.round((item.valores[campo] || 0) * 100), 0)) / 100;
    return { itens, total: somar("valorFinal"), comissao: somar("comissao"), liquido: somar("liquido") };
  }

  // Forma guardada: só dados estruturados; rascunhos sem escolha não são guardados.
  function paraArmazenar(pedido) {
    const { preferencia, ...resto } = pedido;
    return { ...resto, quando: { ...preferencia } };
  }

  function guardavel(pedido) {
    return pedido.estado !== "draft";
  }

  function deArmazenamento(dados) {
    const { quando, ...resto } = dados;
    return model.criarPedido(dados.id, { ...resto, preferencia: { ...(quando || {}) } });
  }

  const pedidos = { OCUPAM_VAGA, daConta, emAberto, historico, porChave, ocupadas, ganhosDoMes, paraArmazenar, guardavel, deArmazenamento };
  SeuZe.pedidos = pedidos;
  if (typeof module === "object" && module.exports) module.exports = pedidos;
})(globalThis);
