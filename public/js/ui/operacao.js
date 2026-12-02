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
  const PASSO = { prestador: "Prestador revisa o valor", cliente: "Cliente confere a revisão", aceite_prestador: "Prestador responde à proposta", operacao: "ZeTech acompanha", financeiro: "ZeTech confere o pagamento" };
  const SITUACAO_FINANCEIRA = { pendente: "pendente", confirmada: "confirmada", liquidada: "liquidada", falhou: "falhou", expirada: "expirada", cancelada: "cancelada", estornada: "estornada",
    aguardando_liquidacao: "aguarda liquidação", bloqueado: "bloqueado", confirmado: "confirmado", cancelado: "cancelado" };
  const SITUACAO_REVISAO = { contestado: "Contestada", proposta: "Aguarda prestador", recusada: "Proposta encerrada" };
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
    if (item.motivo === "divergencia_valor") return divergenciaValor(item);
    const botoes = [];
    if (item.status === "aberta") botoes.push(botao("Analisar", { acao: "analisar", ocorrenciaId: item.id }));
    if (item.status !== "resolvida") {
      if (item.motivo === "contestacao_avaliacao") {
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

  function divergenciaValor(item) {
    const botoes = [];
    if (item.status !== "resolvida" && item.itens) {
      const base = { ocorrenciaId: item.id, versaoCaso: item.versaoCaso, fechamentoId: item.fechamentoId };
      const rotulo = el("label", "operacao-campo", "Justificativa");
      const justificativa = el("select");
      for (const [value, titulo] of Object.entries(SeuZe.ocorrencias.JUSTIFICATIVAS)) {
        const opcao = el("option", null, titulo);
        opcao.value = value;
        justificativa.appendChild(opcao);
      }
      justificativa.selectedIndex = -1;
      rotulo.appendChild(justificativa);
      botoes.push(rotulo, botao("Registrar manifestação", { ...base, acao: "registrar_manifestacao", campos: { justificativa } }));
      if (item.fase === "operacao" && item.trataPagamento) botoes.push(botao("Encaminhar pagamento", { ...base, acao: "encaminhar_financeiro", campos: { justificativa } }));
      if (item.fase === "financeiro" && item.podeRetomarMediacao) botoes.push(botao("Retomar mediação", { ...base, acao: "retomar_mediacao", campos: { justificativa } }));
      if (!item.fase || item.fase === "operacao") {
        botoes.push(botao("Pedir esclarecimentos", { ...base, acao: "solicitar_esclarecimentos", campos: { justificativa } }),
          botao("Orientar revisão", { ...base, acao: "orientar_revisao", campos: { justificativa } }));
        const proposta = el("details");
        proposta.appendChild(el("summary", null, "Preparar proposta mediada"));
        const campos = { justificativa };
        for (const [rubrica, nome] of Object.entries(SeuZe.financeiro.NOMES_RUBRICAS)) {
          const etiqueta = el("label", "operacao-campo", `${nome} (R$)`);
          const campo = el("input");
          campo.inputMode = "decimal";
          campo.maxLength = 7;
          campo.value = String(item.itens[rubrica] / 100).replace(".", ",");
          etiqueta.appendChild(campo);
          campos[rubrica] = campo;
          proposta.appendChild(etiqueta);
        }
        proposta.appendChild(botao("Enviar proposta ao prestador", { ...base, acao: "propor_mediacao", campos }));
        botoes.push(proposta);
      }
    }
    const rubricas = (linhas) => linhas?.map((l) => `${l.nome} ${SeuZe.financeiro.formatar(l.valor)}`).join(" · ");
    return cartao([
      `${item.protocolo} · ${item.motivoTexto}`, `Pedido ${item.pedidoId} · ${item.cliente} / ${item.profissional}`,
      `Situação: ${STATUS[item.status]}`, item.status !== "resolvida" && `Próximo passo: ${PASSO[item.fase] || PASSO.operacao}`,
      item.execucao, item.acordo && `Combinado: ${item.acordo}${item.itensAcordados ? ` · ${rubricas(item.itensAcordados)}` : ""}`,
      item.valor && `Composição vigente: ${item.valor}`, item.motivoValor && `Motivo: ${item.motivoValor}`, item.descricao,
      `Cobrança: ${SITUACAO_FINANCEIRA[item.pagamento] || "não emitida"} · repasse: ${SITUACAO_FINANCEIRA[item.repasse] || "não emitido"}`,
      item.bloqueios.cobranca && "Cobrança pausada", item.bloqueios.repasse && "Repasse pausado",
      item.atrasado && (item.lembrete ? "Em acompanhamento · lembrete enviado" : "Em acompanhamento · resposta pendente"),
      ...item.revisoes.map((r) => [`Revisão ${r.rev} · ${r.valor} · ${r.autor === "operador" ? "ZeTech" : r.autor === "profissional" ? "Prestador" : "Autoria histórica indisponível"}`, rubricas(r.linhas), r.justificativa, SITUACAO_REVISAO[r.estado],
        r.aceitePro === true && "Aceita pelo prestador", r.aceitePro === false && "Recusada pelo prestador",
        r.novasCondicoesAceitas ? "Novas condições aceitas pelo cliente" : r.aceiteCliente && "Aceita pelo cliente"].filter(Boolean).join(" · ")),
      ...item.historico.map((h) => `${h.acao === "reaberta" ? "Reabertura" : "Acompanhamento da ZeTech"} · ${h.autor}${h.motivo ? ` · ${h.motivo}` : ""}`),
      item.decisao && `Decisão: ${item.decisao}`,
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
      `Pedidos iniciados: ${ind.funil.iniciados}`, `Com oferta: ${pct(ind.funil.oferta)}`, `Reserva: ${pct(ind.funil.reserva)}`, `Realização confirmada: ${pct(ind.funil.realizacao)}`,
      `Comissão reconhecida: ${ind.comissaoReconhecida}`, `Pagamentos recebidos (teste): ${ind.recebido}`, `Devoluções de teste: ${ind.devolvido}`, `Repassado (teste): ${ind.repassado}`,
      `Plano Pro ativo: ${ind.assinaturasAtivas} (mensalidades de teste: ${ind.mensalidades}). MRR indicativo: ${ind.mrr}. Caixa próprio simulado no mês: ${ind.caixaProprio}`,
      `Primeira adesão no mês observado: ${pct(ind.conversaoPro)}. Entre expostos: ${pct(ind.conversaoExpostos)}.`,
    ]) indicadores.appendChild(el("p", "operacao-cartao-linha", linha));
    indicadores.appendChild(el("p", "operacao-nota", ind.funil.parcial ? "Coleta parcial por perda de eventos." : "Pedidos iniciados por participantes humanos no mês, acompanhados até agora. A rodada simula contratação e pagamento."));
    const trilhas = el("details", "operacao-secao");
    trilhas.appendChild(el("summary", "operacao-titulo", "Sinal e saldo dos pedidos"));
    for (const t of estado.trilhas) {
      trilhas.appendChild(cartao([
        `Pedido ${t.pedidoId} · pré-reserva ${t.preReservaId} (${t.estado})`, t.revisao && `Revisão ${t.revisao}`, t.protocolo && `Protocolo ${t.protocolo}`,
        ...t.tentativas.map((c) => `${c.tipo} ${c.id} · ${c.valor} · ${SITUACAO_FINANCEIRA[c.estado] || c.estado}${c.transacaoId ? ` · ${c.transacaoId}` : ""}`),
        ...t.estornos.map((e) => `Devolução ${e.id} · ${e.valor} · ${SITUACAO_FINANCEIRA[e.estado] || e.estado}${e.transacaoId ? ` · ${e.transacaoId}` : ""}`),
        t.aguardaRegularizacao && "Cobrança pausada. O cliente pode solicitar revisão da composição.",
        t.obrigacao && `Valor destinado ao prestador: ${t.obrigacao}`,
        t.repasse && `Repasse ${t.repasse.id} · ${t.repasse.valor} · ${SITUACAO_FINANCEIRA[t.repasse.estado] || t.repasse.estado}`,
      ], []));
    }
    corpo.replaceChildren(
      el("p", "operacao-nota", "Ações da equipe da ZeTech sobre os mesmos pedidos da conversa. Relógio, simulações e restauração ficam em Controles."),
      secao("Cadastros de profissionais", estado.cadastros.map(cadastro), "Nenhum cadastro novo."),
      secao("Ocorrências", estado.casos.map(caso), "Nenhuma ocorrência."),
      ...(estado.trilhas.length ? [trilhas] : []),
      secao("Divergências de pagamento", estado.divergencias.map((item) => cartao([
        `Referência ${item.pedidoId}`, `Tipo: ${({ confirmacao_inesperada: "confirmação diferente do esperado", estorno_pos_repasse: "devolução após repasse", valor_divergente: "valor divergente" })[item.tipo] || "conferência financeira"}`, item.valor ? `Valor recebido: ${item.valor}` : null,
        item.cobrancaId && `Tentativa ${item.cobrancaId}`, item.transacaoId && `Transação ${item.transacaoId}`,
      ], item.devolucao ? [] : [botao(item.transacaoId ? "Solicitar devolução" : "Marcar conciliada", { acao: "conciliar", divergenciaId: item.id })])).concat(estado.repassesFalhos.map((r) => cartao([
        `Pedido ${r.pedidoId} · Falha no repasse`,
      ], [botao("Reenviar repasse", { acao: "reenviar_repasse", repasseId: r.id })]))), "Nada para conciliar."),
      secao("Devoluções em andamento", estado.devolucoes.map((e) => cartao([
        `Referência ${e.objetoId} · devolução ${e.id}`, e.transacaoId && `Transação ${e.transacaoId}`, e.valor,
        e.estado === "falhou" ? "Retorno de falha" : "Aguardando confirmação",
      ], e.estado === "falhou" ? [botao("Reenviar devolução", { acao: "reenviar_estorno", estornoId: e.id })] : [])), "Nenhuma devolução pendente."),
      secao("Recuperações pendentes", estado.recuperacoes.map((r) => cartao([
        `Pedido ${r.pedidoId} · repasse ${r.repasseId}`, `Valor a recuperar: ${r.valor}`,
      ], [])), "Nenhuma recuperação pendente."),
      secao("Pedidos sem resposta no prazo", estado.semResposta.map((item) => cartao([
        `Pedido ${item.pedidoId}: ${item.cliente} para ${item.profissional}`, item.fechamentoId ? `Aguardando aprovação do cliente há ${item.minutos} min` : `Aguardando o profissional há ${item.minutos} min`, item.avisado ? "Lembrete enviado" : null,
      ], item.avisado ? [] : [botao("Avisar o cliente", { acao: "avisar_sem_resposta", pedidoId: item.pedidoId, fechamentoId: item.fechamentoId })])), "Nenhum pedido atrasado."),
      indicadores,
    );
  }

  ui.operacao = { renderizar };
})(globalThis);
