"use strict";

/*
 * Tela da Operação ZeTech (V5). Mostra as filas e os indicadores que vêm de
 * dialog.estadoOperacao e devolve cada ação como uma entrada "operacao" para
 * o diálogo; nenhuma regra fica aqui. Texto só por textContent.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  const ui = SeuZe.ui || (SeuZe.ui = {});

  function el(tag, classe, texto) {
    const elemento = document.createElement(tag);
    if (classe) elemento.className = classe;
    if (texto !== undefined && texto !== null) elemento.textContent = texto;
    return elemento;
  }

  const SITUACOES = { em_analise: "Em análise", pendencia: "Com pendência", aprovado: "Aprovado", rejeitado: "Não aprovado", suspenso: "Suspenso", inativo: "Inativo" };
  const STATUS = { aberta: "Aberta", em_analise: "Em análise", aguardando_parte: "Aguardando uma das partes", aguardando_provedor: "Aguardando o provedor", resolvida: "Resolvida" };
  const pct = (razao) => (razao && razao.valor !== null ? `${Math.round(razao.valor * 1000) / 10}% (${razao.numerador}/${razao.denominador})` : "sem dados");

  let aoAgir = null;

  function botao(rotulo, acao) {
    const item = el("button", "operacao-botao", rotulo);
    item.type = "button";
    item.addEventListener("click", () => aoAgir && aoAgir(acao, item));
    return item;
  }

  function secao(titulo, itens, vazio) {
    const caixa = el("section", "operacao-secao");
    caixa.appendChild(el("h3", "operacao-titulo", titulo));
    if (!itens.length) caixa.appendChild(el("p", "operacao-vazio", vazio));
    for (const item of itens) caixa.appendChild(item);
    return caixa;
  }

  function cartao(linhas, botoes) {
    const caixa = el("article", "operacao-cartao");
    linhas.filter(Boolean).forEach((linha, indice) => caixa.appendChild(el("p", indice === 0 ? "operacao-cartao-titulo" : "operacao-cartao-linha", linha)));
    if (botoes.length) {
      const grupo = el("div", "operacao-acoes");
      botoes.forEach((item) => grupo.appendChild(item));
      caixa.appendChild(grupo);
    }
    return caixa;
  }

  function cadastro(item) {
    const botoes = [];
    if (["em_analise", "pendencia"].includes(item.situacao)) {
      botoes.push(botao("Habilitar", { acao: "habilitar", contaId: item.contaId }));
      if (item.situacao === "em_analise") botoes.push(botao("Pedir ajuste", { acao: "pendencia", contaId: item.contaId }));
      botoes.push(botao("Não aprovar", { acao: "rejeitar", contaId: item.contaId }));
    }
    if (item.situacao === "aprovado") botoes.push(botao("Suspender", { acao: "suspender", contaId: item.contaId }));
    if (item.situacao === "suspenso") botoes.push(botao("Reativar", { acao: "reativar", contaId: item.contaId }));
    return cartao([
      item.nome, `Situação: ${SITUACOES[item.situacao] || item.situacao}`, `Áreas: ${item.areas.join(", ") || "nenhuma"}`,
      item.especialidades.length ? `Especialidades: ${item.especialidades.join(", ")}` : null,
      `Cidades: ${item.cidades.join(", ") || "nenhuma"}`, item.valorBase ? `Valor de referência: R$ ${item.valorBase}` : null,
      `Disponibilidade: ${item.dias.join(", ")} · ${item.periodos.join(", ")}`,
    ], botoes);
  }

  function caso(item) {
    const botoes = [];
    if (item.status === "aberta") botoes.push(botao("Analisar", { acao: "analisar", ocorrenciaId: item.id }));
    if (item.status !== "resolvida") {
      if (item.motivo === "divergencia_valor") {
        botoes.push(botao("Manter valor", { acao: "decidir", ocorrenciaId: item.id, decisao: "valor_mantido" }));
        // Valor corrigido da mão de obra, combinado pela equipe com as partes.
        const rotulo = el("label", "operacao-campo", "Mão de obra corrigida (R$)");
        const campo = el("input");
        campo.type = "text";
        campo.inputMode = "decimal";
        campo.maxLength = 7;
        campo.value = item.maoDeObra ? String(item.maoDeObra).replace(".", ",") : "";
        rotulo.appendChild(campo);
        botoes.push(rotulo);
        botoes.push(botao("Corrigir valor", { acao: "decidir", ocorrenciaId: item.id, decisao: "valor_corrigido", campo }));
      } else if (item.motivo === "contestacao_avaliacao") {
        botoes.push(botao("Manter avaliação", { acao: "decidir", ocorrenciaId: item.id, decisao: "nota_confirmada" }));
        botoes.push(botao("Retirar por pedido incorreto", { acao: "decidir", ocorrenciaId: item.id, decisao: "nota_pedido_incorreto" }));
      } else if (item.motivo === "devolucao" && !item.devolucaoDecidida) {
        botoes.push(botao("Aprovar devolução", { acao: "decidir", ocorrenciaId: item.id, decisao: "estorno_integral" }));
      } else {
        botoes.push(botao("Contato feito", { acao: "decidir", ocorrenciaId: item.id, decisao: "contato_realizado" }));
      }
      if (item.motivo !== "contestacao_avaliacao" && !item.devolucaoDecidida) botoes.push(botao("Sem procedência", { acao: "decidir", ocorrenciaId: item.id, decisao: "sem_procedencia" }));
    }
    const bloqueio = item.bloqueios && (item.bloqueios.cobranca || item.bloqueios.repasse) && item.status !== "resolvida" ? "Pagamento pausado" : null;
    return cartao([
      `${item.protocolo} · ${item.motivoTexto}`, `Situação: ${STATUS[item.status] || item.status}`,
      item.cliente || item.profissional ? `Pedido ${item.pedidoId}: ${item.cliente || ""} com ${item.profissional || ""}` : null,
      item.valor ? `Valor informado: ${item.valor}` : null, bloqueio, item.decisao ? `Decisão: ${item.decisao}` : null,
    ], botoes);
  }

  /*
   * opcoes: { estado, aoAgir(acao, origem) }.
   */
  function renderizar(opcoes) {
    aoAgir = opcoes.aoAgir;
    const tela = document.getElementById("tela-operacao");
    const corpo = tela.querySelector(".operacao-corpo");
    const estado = opcoes.estado;
    const ind = estado.indicadores;
    const indicadores = el("section", "operacao-secao operacao-indicadores");
    indicadores.appendChild(el("h3", "operacao-titulo", `Indicadores de ${ind.mes}`));
    for (const linha of [
      `Pedidos iniciados: ${ind.funil.iniciados}`, `Com oferta: ${pct(ind.funil.oferta)}`, `Reserva: ${pct(ind.funil.reserva)}`, `Conclusão com valor aprovado: ${pct(ind.funil.conclusao)}`,
      `Comissão reconhecida: ${ind.comissaoReconhecida}`, `Pagamentos recebidos (teste): ${ind.recebido}`, `Devoluções de teste: ${ind.devolvido}`, `Repassado (teste): ${ind.repassado}`,
      `Plano Pro ativo: ${ind.assinaturasAtivas} (mensalidades de teste: ${ind.mensalidades})`,
    ]) indicadores.appendChild(el("p", "operacao-cartao-linha", linha));
    indicadores.appendChild(el("p", "operacao-nota", "Funil de participantes humanos. Os dados de preparação e as ações automáticas ficam fora."));
    corpo.replaceChildren(
      el("p", "operacao-nota", "Ações da equipe da ZeTech sobre os mesmos pedidos da conversa. Relógio, simulações e restauração ficam em Controles."),
      secao("Cadastros de profissionais", estado.cadastros.map(cadastro), "Nenhum cadastro novo."),
      secao("Ocorrências", estado.casos.map(caso), "Nenhuma ocorrência."),
      secao("Divergências de pagamento", estado.divergencias.map((item) => cartao([
        `Pedido ${item.pedidoId}`, `Tipo: ${({ confirmacao_inesperada: "confirmação diferente do esperado", estorno_pos_repasse: "devolução após repasse", valor_divergente: "valor divergente" })[item.tipo] || "conferência financeira"}`, item.valor ? `Valor recebido: ${item.valor}` : null,
      ], [botao("Marcar conciliada", { acao: "conciliar", divergenciaId: item.id })])).concat(estado.repassesFalhos.map((r) => cartao([
        `Pedido ${r.pedidoId} · Falha no repasse`,
      ], [botao("Reenviar repasse", { acao: "reenviar_repasse", repasseId: r.id })]))), "Nada para conciliar."),
      secao("Pedidos sem resposta no prazo", estado.semResposta.map((item) => cartao([
        `Pedido ${item.pedidoId}: ${item.cliente} para ${item.profissional}`, item.fechamentoId ? `Aguardando aprovação do cliente há ${item.minutos} min` : `Aguardando o profissional há ${item.minutos} min`, item.avisado ? "Lembrete enviado" : null,
      ], item.avisado ? [] : [botao("Avisar o cliente", { acao: "avisar_sem_resposta", pedidoId: item.pedidoId, fechamentoId: item.fechamentoId })])), "Nenhum pedido atrasado."),
      indicadores,
    );
  }

  ui.operacao = { renderizar };
})(globalThis);
