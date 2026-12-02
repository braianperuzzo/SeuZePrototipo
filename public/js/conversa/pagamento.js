"use strict";

/*
 * Fechamento bilateral e pagamento de teste na conversa (V5, D1 e D2).
 *
 * 1. O profissional informa o término e a composição (mão de obra e, se
 *    houver, materiais discriminados). O pedido continua reservado.
 * 2. O cliente aprova ("Está certo") ou contesta ("Tem algo errado"). Nunca
 *    por silêncio e nunca pelo motor em nome do usuário ativo.
 * 3. Aprovado: o pedido conclui, a comissão é reconhecida (15% da mão de
 *    obra; materiais fora da base) e nasce uma cobrança de teste.
 * 4. O cliente abre a folha de pagamento e toca em "Pagar no teste". A
 *    conversa só pede ao provedor simulado; quem confirma é o evento do
 *    provedor (entrada "provedor"), idempotente pelo id.
 * 5. Confirmação, liquidação e repasse avisam cada lado com textos próprios.
 *
 * Nenhum dinheiro é movimentado: código "DEMO SEM VALOR", QR inerte, recibo
 * "SEM VALOR FINANCEIRO", sem banco, CNPJ ou identificador bancário.
 *
 * O módulo recebe do diálogo um kit de funções de conversa (ze, proMsg...);
 * as regras ficam no domínio (negocio/financeiro.js, ocorrencias.js).
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const financeiro = dep("financeiro", "../negocio/financeiro.js");
  const agenda = dep("agenda", "../agenda.js");
  const clock = dep("clock", "../clock.js");
  const ocorrencias = dep("ocorrencias", "../negocio/ocorrencias.js");
  const eventos = dep("eventos", "../negocio/eventos.js");
  const contasDemo = dep("contasDemo", "../data/contas-demo.js");
  const propostas = dep("propostas", "../negocio/propostas.js");

  const MINUTO = 60 * 1000;
  const formatar = (centavos) => financeiro.formatar(centavos);

  // Código copiável: só texto, incapaz de ser um payload Pix.
  function codigoDemo(cobranca) {
    return `DEMO SEM VALOR ${eventos.pseudonimo(cobranca.id, cobranca.objetoId).slice(1, 9).toUpperCase()}-${cobranca.id}`;
  }

  function recibo(cobranca) {
    return `RC-${cobranca.transacaoId || cobranca.id}`;
  }

  function linhas(composicao) {
    return financeiro.linhasComposicao(composicao).map((linha) => `${linha.nome}: ${formatar(Math.abs(linha.valor))}${linha.valor < 0 ? " de desconto" : ""}`);
  }

  function casosParaLembrar(sessao, agora, config) {
    const prazo = config.PRAZOS.RESPOSTA_PEDIDO_MIN * MINUTO;
    return ocorrencias.lista(sessao).filter((caso) => caso.status !== "resolvida" && ["prestador", "cliente", "aceite_prestador"].includes(caso.proximoPasso)
      && agora - caso.atualizadaEm >= prazo && !caso.lembretes?.includes(`${caso.proximoPasso}:${caso.revisaoId}`));
  }

  /*
   * Dados da folha de pagamento (puros, para a interface). Devolve null se a
   * cobrança não existir ou não for do cliente informado.
   */
  function dadosPagamento(sessao, cobrancaId, clienteId) {
    const fin = sessao.financeiro;
    const cobranca = fin && fin.cobrancas[cobrancaId];
    if (!cobranca || !clienteId || cobranca.pagadorId !== clienteId) return null;
    const fechamento = cobranca.fechamentoId ? fin.fechamentos[cobranca.fechamentoId] : null;
    const pedido = (sessao.pedidos || []).find((item) => item.id === cobranca.objetoId) || null;
    const vigente = pedido && financeiro.fechamentoVigente(fin, pedido.id);
    const preReserva = cobranca.finalidade === "sinal" && Object.values(fin.preReservas || {}).find((h) => h.obrigacaoId === cobranca.obrigacaoId);
    const emAnalise = cobranca.finalidade !== "assinatura" && Boolean(financeiro.impedimentoCobranca(fin, cobranca.objetoId) || cobranca.invalidadaEm != null
      || (cobranca.finalidade === "servico" && vigente?.id !== cobranca.fechamentoId));
    const composicao = fechamento?.composicao || preReserva?.composicao;
    const sinalConfirmado = pedido && financeiro.preReservaConfirmada(fin, pedido.id);
    return {
      cobrancaId: cobranca.id, finalidade: cobranca.finalidade, estado: cobranca.estado, solicitadaEm: cobranca.solicitadaEm, valor: cobranca.valor, valorTexto: formatar(cobranca.valor),
      linhas: composicao ? linhas(composicao) : [], codigo: codigoDemo(cobranca), venceEm: cobranca.venceEm, meio: cobranca.meio,
      totalAcordado: preReserva && formatar(composicao.total), cicloId: cobranca.finalidade === "assinatura" ? cobranca.objetoId : null,
      saldo: cobranca.finalidade === "servico" && Boolean(sinalConfirmado), totalFinal: fechamento && formatar(fechamento.composicao.total),
      recibo: ["confirmada", "liquidada"].includes(cobranca.estado) ? recibo(cobranca) : null, confirmadaEm: cobranca.confirmadaEm,
      pedidoId: pedido ? pedido.id : null, profissionalId: pedido ? pedido.profissionalId : null, tentativa: cobranca.tentativa, emAnalise,
      preReservaEncerrada: Boolean(preReserva && ["cancelada", "expirada"].includes(preReserva.estado)),
    };
  }

  function criar(kit) {
    const { ze, zeBotoes, zeLista, proMsg, proBotoes, emitir, salvar, pessoa, pedidoPorId, naConversaDe, oNome, capitalizar, vinculoPedido, fluxo,
      nomeClienteDoPedido, model, motorFlows, confirmarReserva, contextoAgenda, abrirContestacao, respostaDeFlow } = kit;

    const fin = (ctx) => financeiro.garantir(ctx.s);

    // Nomes para as mensagens de quem precisa agir ("A Joana", "à Joana", "Bruno").
    function nomesDoPedido(ctx, pedido) {
      const item = pessoa(ctx, pedido.profissionalId);
      const oPro = item ? oNome(item) : "o profissional";
      const feminino = oPro.startsWith("a ");
      return { oPro, Pro: capitalizar(oPro), aoPro: `${feminino ? "à" : "ao"} ${oPro.slice(2)}`, peloPro: `${feminino ? "pela" : "pelo"} ${oPro.slice(2)}`,
        Cliente: capitalizar(nomeClienteDoPedido(ctx, pedido)) };
    }

    // Realização confirmada com composição fora do acordo, sem revisão solicitada nem pagamento registrado.
    function aguardaSolicitacaoRevisao(ctx, pedido) {
      const f = financeiro.fechamentoVigente(fin(ctx), pedido.id);
      return Boolean(f?.estado === "aprovado" && financeiro.condicoesPendentes(f) && !ocorrencias.financeiraDoPedido(ctx.s, pedido.id)
        && !financeiro.pagamentoRegistrado(fin(ctx), pedido.id));
    }

    // Ocorrência aberta por essa solicitação (e não por discordância antes da confirmação). Só orienta a apresentação.
    function pedidoDeRegularizacao(ctx, caso) {
      const contestada = caso?.motivo === "divergencia_valor" && fin(ctx).fechamentos[caso.contestadaId];
      return Boolean(contestada && contestada.aprovadoEm != null && financeiro.condicoesPendentes(contestada));
    }

    function registrar(ctx, tipo, pedido, extra = {}) {
      eventos.registrar(ctx.s, {
        ...extra,
        tipo, pedidoId: pedido ? pedido.id : null, papel: extra.papel || null, origem: extra.origem || (ctx.simulado ? "automacao" : "participante"), categoria: pedido ? pedido.categoria : null,
        municipioId: pedido ? pedido.regiao : null, de: extra.de || null, para: extra.para || null, emReal: ctx.agoraReal, emDemo: ctx.agora,
        valor: Number.isInteger(extra.valor) ? extra.valor : null, metodo: extra.metodo || null,
        revisaoId: extra.revisaoId || null, protocolo: extra.protocolo || null,
      });
    }

    function referencias(cobranca, extra = {}) {
      return { obrigacaoId: cobranca.obrigacaoId, cobrancaId: cobranca.id, transacaoId: cobranca.transacaoId,
        revisaoId: cobranca.fechamentoId, finalidade: cobranca.finalidade === "servico" ? "saldo" : cobranca.finalidade,
        metodo: cobranca.meio, para: cobranca.estado, ...extra };
    }

    const POLITICA_PENDENTE = "A composição inclui valores fora das condições acordadas. O valor ficou registrado e nenhuma cobrança foi criada.";

    const pedir = (ctx, pedidoAoProvedor) => ctx.provedor.push(pedidoAoProvedor);

    function solicitarDevolucoes(ctx, pedido, dados) {
      const estornos = financeiro.devolverExcesso(fin(ctx), { pedidoId: pedido.id, em: ctx.agora, ...dados });
      for (const e of estornos) {
        registrar(ctx, "estorno_solicitado", pedido, referencias(fin(ctx).cobrancas[e.cobrancaId], { origem: "automacao", valor: e.valor,
          ajusteId: e.ajusteId, revisaoId: dados.fechamentoId, estornoId: e.id, motivo: e.motivo, para: e.estado }));
        pedir(ctx, { tipo: "estornar", estornoId: e.id });
      }
      if (estornos.length) {
        const valor = estornos.reduce((total, e) => total + e.valor, 0);
        naConversaDe(ctx, pedido, () => ze(ctx, `Devolução de ${formatar(valor)} solicitada. Aguarda confirmação.`));
        proMsg(ctx, pedido.profissionalId, `Devolução de ${formatar(valor)} solicitada para o pedido ${pedido.id}.`);
      }
      return estornos;
    }

    function processarAcerto(ctx, pedido, resultado) {
      const { comissao, repasse } = resultado;
      if (comissao) registrar(ctx, comissao.tipo, pedido, { origem: "automacao", valor: comissao.valor, revisaoId: comissao.fechamentoId,
        lancamentoId: comissao.id, cobrancaId: comissao.cobrancaId, reverteId: comissao.reverteId, finalidade: "saldo" });
      if (repasse?.liberavelEm != null && repasse.valor > 0) {
        const f = financeiro.fechamentoVigente(fin(ctx), pedido.id);
        if (f?.composicao.total > 0 && f.quitacaoEm == null) {
          f.quitacaoEm = ctx.agora;
          registrar(ctx, "quitacao", pedido, { origem: "automacao", chave: pedido.id, valor: f.composicao.total, revisaoId: f.id, repasseId: repasse.id });
        }
      }
      if (repasse?.estado === "pendente") {
        if (repasse.solicitadoEm == null) {
          repasse.solicitadoEm = ctx.agora;
          registrar(ctx, "repasse_solicitado", pedido, { origem: "automacao", valor: repasse.valor, repasseId: repasse.id, finalidade: "saldo" });
        }
        pedir(ctx, { tipo: "repasse", repasseId: repasse.id, valor: repasse.valor });
      }
    }

    function emitirSinal(ctx, pedido, h) {
      const obrigacao = fin(ctx).obrigacoes[h.obrigacaoId];
      const { cobranca, existente } = financeiro.criarCobranca(fin(ctx), { finalidade: "sinal", objetoId: pedido.id, valor: obrigacao.valor,
        pagadorId: h.pagadorId, recebedorId: h.profissionalId, em: ctx.agora,
        venceEm: Math.min(h.venceEm, ctx.agora + ctx.config.PRAZOS.COBRANCA_MIN * MINUTO) });
      if (cobranca && !existente) registrar(ctx, "cobranca_criada", pedido, referencias(cobranca, { origem: "automacao", valor: cobranca.valor,
        revisaoId: h.propostaId, holdId: h.id }));
      return cobranca;
    }

    function resumoSinal(h, valor) {
      return `Total acordado: ${formatar(h.composicao.total)} · sinal: ${formatar(valor)} · saldo previsto: ${formatar(h.composicao.total - valor)}.`;
    }

    function mostrarSinal(ctx, pedido, h, cobranca) {
      const horario = agenda.descreverVaga(h.vaga, ctx.agora);
      const texto = h.estado === "confirmada"
        ? `Sinal confirmado · ${formatar(cobranca.valor)} · recibo de teste ${recibo(cobranca)}.`
        : `Pré-reserva para ${horario} até ${clock.hora(h.venceEm)}. O pagamento do sinal garante o horário e será descontado do valor final.\n${linhas(h.composicao).join(" · ")}\n${resumoSinal(h, cobranca.valor)}`;
      const acoes = [{ titulo: h.estado === "confirmada" ? "Ver recibo do sinal" : "Ver pagamento", comando: { tipo: "abrir_pagamento", cobrancaId: cobranca.id } }];
      if (h.estado === "vigente") acoes.push({ titulo: "Negociar valor", comando: { tipo: "negociar_valor", pedidoId: pedido.id } },
        { titulo: "Cancelar", comando: { tipo: "cancelar" } });
      zeBotoes(ctx, texto, acoes, vinculoPedido(pedido, h.estado === "vigente" ? [pedido.estado] : ["reserved", "completed"]), { cobrancaId: cobranca.id });
    }

    function iniciarSinal(ctx, pedido, vaga) {
      const anterior = financeiro.preReservaDoPedido(fin(ctx), pedido.id);
      const proposta = ctx.s.propostas?.[pedido.acordoId];
      const composicao = proposta?.composicao || financeiro.comporOrcamento(Math.round((pedido.estimativa || 0) * 100), proposta?.termos?.itens, vaga);
      const novoPedido = anterior?.estado === "vigente" ? pedido : model.criarPedido(pedido.id, { ...pedido, versao: pedido.versao + 1 });
      const resultado = financeiro.preReservar(fin(ctx), { pedidoId: pedido.id, propostaId: proposta?.id, composicao,
        vaga, pagadorId: pedido.clienteId, profissionalId: pedido.profissionalId, versaoPedido: novoPedido.versao, em: ctx.agora,
        venceEm: Math.min(vaga.inicio, ctx.agora + ctx.config.PRAZOS.PRE_RESERVA_MIN * MINUTO) });
      if (!resultado.ok) {
        ze(ctx, "Esse horário ou valor não permite uma pré-reserva. Confira as condições ou peça ajuda à ZeTech.");
        return;
      }
      const h = resultado.preReserva;
      if (!resultado.existente) {
        salvar(ctx, novoPedido, "cliente");
        const detalhes = { vaga: h.vaga, classeData: h.vaga.classeData, holdId: h.id, obrigacaoId: h.obrigacaoId, finalidade: "sinal", revisaoId: h.propostaId, para: h.estado };
        registrar(ctx, "pre_reserva_criada", novoPedido, { papel: "cliente", ...detalhes });
        registrar(ctx, "obrigacao_criada", novoPedido, { origem: "automacao", valor: fin(ctx).obrigacoes[h.obrigacaoId].valor, ...detalhes });
        if (h.vaga.acrescimoData) registrar(ctx, "acrescimo_data_aceito", novoPedido, { papel: "cliente", valor: h.vaga.acrescimoData, classeData: h.vaga.classeData, ...detalhes });
        proMsg(ctx, pedido.profissionalId, `O pedido ${pedido.id} tem uma pré-reserva. Aguardando o sinal até ${clock.hora(h.venceEm)}.`);
      }
      const cobranca = emitirSinal(ctx, novoPedido, h);
      if (cobranca) mostrarSinal(ctx, novoPedido, h, cobranca);
      else ze(ctx, "A pré-reserva está aguardando a conferência do pagamento.");
    }

    function expirarSinais(ctx) {
      for (const h of Object.values(ctx.s.financeiro?.preReservas || {})) {
        if (h.estado !== "vigente") continue;
        const pedido = pedidoPorId(ctx, h.pedidoId);
        // Sessões anteriores podiam conter uma oferta aberta junto ao sinal antigo.
        if (pedido && propostas.vigente(ctx.s, pedido.id)?.finalidade === "condicoes") {
          salvar(ctx, model.criarPedido(pedido.id, { ...pedido, versao: pedido.versao + 1 }));
          continue;
        }
        if (ctx.agora < h.venceEm) continue;
        financeiro.encerrarPreReserva(fin(ctx), h.pedidoId, "expirada", ctx.agora);
        if (!pedido || pedido.versao !== h.versaoPedido) continue;
        const cancelado = salvar(ctx, model.cancelar(pedido));
        registrar(ctx, "pre_reserva_expirada", cancelado, { origem: "automacao", revisaoId: h.propostaId, holdId: h.id,
          obrigacaoId: h.obrigacaoId, finalidade: "sinal", para: h.estado, motivo: "prazo" });
        naConversaDe(ctx, pedido, () => ze(ctx, "O prazo do sinal terminou e o horário foi liberado. Você pode consultar outra vaga."));
        proMsg(ctx, pedido.profissionalId, `A pré-reserva do pedido ${pedido.id} venceu. O horário foi liberado.`);
      }
    }

    function retomarSinal(ctx, pedido) {
      const h = financeiro.preReservaDoPedido(fin(ctx), pedido.id);
      if (h?.estado !== "vigente") return false;
      const anterior = financeiro.cobrancaVigente(fin(ctx), pedido.id, "sinal");
      const cobranca = anterior?.obrigacaoId === h.obrigacaoId ? anterior : emitirSinal(ctx, pedido, h);
      if (cobranca?.obrigacaoId === h.obrigacaoId) mostrarSinal(ctx, pedido, h, cobranca);
      else ze(ctx, "A pré-reserva está aguardando a conferência do pagamento.");
      return true;
    }

    function declarar(ctx, pedido, { maoDeObra, materiais = 0 }, origem = "participante") {
      if (!model.valorValido(maoDeObra) || !Number.isFinite(materiais) || materiais < 0 || materiais > 2000) return false;
      const item = pessoa(ctx, pedido.profissionalId);
      const acordo = ctx.s.propostas?.[pedido.acordoId];
      const reserva = financeiro.preReservaConfirmada(fin(ctx), pedido.id);
      const termos = { ...acordo?.termos?.itens, materiais: Math.round(materiais * 100) };
      let itens;
      try {
        itens = financeiro.comporOrcamento(Math.round(maoDeObra * 100), termos, pedido.vaga).itens;
      } catch {
        proMsg(ctx, pedido.profissionalId, "O desconto supera o valor do serviço. Confira a composição.");
        return false;
      }
      const resultado = financeiro.declararFechamento(fin(ctx), {
        pedidoId: pedido.id, profissionalId: pedido.profissionalId, clienteId: pedido.clienteId,
        itens, autorId: contaPrestador(pedido), acordoId: acordo?.id, propostaAceita: acordo,
        acordado: acordo ? (acordo.composicao || financeiro.comporOrcamento(acordo.maoDeObra, acordo.termos?.itens, acordo.vaga)).total
          : reserva?.composicao.total ?? (Number.isFinite(pedido.estimativa) ? Math.round(pedido.estimativa * 100) : null), em: ctx.agora,
      });
      if (!resultado.ok) {
        proMsg(ctx, item.id, "Esse atendimento já está fechado.");
        return false;
      }
      const fechamento = resultado.fechamento;
      const c = fechamento.composicao;
      propostas.encerrar(ctx.s, pedido.id, ctx.agora);
      ctx.s.aguardandoValor = null;
      registrar(ctx, "conclusao_fisica", pedido, { papel: "profissional", origem, valor: c.total, revisaoId: fechamento.id });
      const cliente = nomeClienteDoPedido(ctx, pedido);
      const pendente = financeiro.condicoesPendentes(fechamento);
      const resumo = pendente ? POLITICA_PENDENTE : `Comissão de ${formatar(c.comissao)}. Repasse previsto: ${formatar(c.liquido)} após a liquidação.`;
      proMsg(ctx, item.id, `Enviei para ${cliente} conferir: ${linhas(c).join(", ")}. Total: ${formatar(c.total)}. ${resumo}`);
      naConversaDe(ctx, pedido, () => {
        ctx.s.atualId = pedido.id;
        mostrarFechamento(ctx, pedido, fechamento);
      });
      return true;
    }

    function mostrarFechamento(ctx, pedido, fechamento) {
      const { Pro } = nomesDoPedido(ctx, pedido);
      const c = fechamento.composicao;
      const pendente = financeiro.condicoesPendentes(fechamento);
      const caso = ocorrencias.financeiraDoPedido(ctx.s, pedido.id);
      const anterior = fin(ctx).fechamentos[fechamento.anteriorId];
      const acordo = ctx.s.propostas?.[fechamento.acordoId || pedido.acordoId];
      const ajustes = pendente && fechamento.composicaoAcordada ? linhas(fechamento.composicaoAcordada).join(" · ")
        : acordo?.termos?.itens && linhas(financeiro.compor({ ...acordo.termos.itens, maoDeObra: acordo.maoDeObra })).join(" · ");
      const diferenca = fechamento.acordado == null ? "" : `Diferença do combinado: ${formatar(c.total - fechamento.acordado)}`;
      // Na revisão, o combinado original vem primeiro e a diferença acompanha o total revisado.
      const resumoAcordo = fechamento.acordado == null ? "" : `${caso ? "Combinado original" : "Combinado"}: ${formatar(fechamento.acordado)}${ajustes ? ` (${ajustes})` : ""}\n${caso ? "" : `${diferenca}\n`}`;
      const alterados = anterior && financeiro.RUBRICAS.filter((r) => anterior.composicao.itens[r] !== c.itens[r])
        .map((r) => `${financeiro.NOMES_RUBRICAS[r]}: ${formatar(anterior.composicao.itens[r])} → ${formatar(c.itens[r])}`).join(" · ");
      const justificativa = `Justificativa: ${ocorrencias.JUSTIFICATIVAS[fechamento.justificativa]}\n`;
      const previa = !anterior ? "" : alterados
        ? `Antes: ${formatar(anterior.composicao.total)} · diferença da revisão: ${formatar(c.total - anterior.composicao.total)}\n${alterados}\n${justificativa}`
        : `${fechamento.autor === "profissional" ? `${Pro} manteve os mesmos itens e valores` : "Mesmos itens e valores"}.\n${justificativa}`;
      const dados = { pedidoId: pedido.id, fechamentoId: fechamento.id, ocorrenciaId: caso?.id, versaoCaso: caso?.versao };
      const titulo = !caso ? `${Pro} informou que terminou o serviço ✅`
        : fechamento.autor === "operador" ? `Proposta de revisão da ZeTech, já aceita ${nomesDoPedido(ctx, pedido).peloPro}`
          : pedidoDeRegularizacao(ctx, caso) ? `${Pro} respondeu à sua solicitação de revisão` : `${Pro} enviou a revisão do valor`;
      const sinal = financeiro.preReservaConfirmada(fin(ctx), pedido.id);
      const adiantamento = sinal ? `\nSinal confirmado: ${formatar(fin(ctx).cobrancas[sinal.cobrancaId].valor)}.` : "";
      // Fora das condições acordadas, o toque confirma só a realização; o valor espera a revisão.
      const regularizar = pendente && !caso && pedido.estado === "reserved";
      const pergunta = caso || regularizar ? "" : ` Está certo?${pedido.estado === "reserved" ? " Ao aprovar, você também confirma que o serviço foi realizado." : ""}`;
      const novoAceite = Boolean(caso && financeiro.podeAceitarNovasCondicoes(fin(ctx), fechamento));
      let aviso = "";
      if (novoAceite) {
        const { saldo } = financeiro.saldoDoPedido(fin(ctx), pedido.id, c.total);
        aviso = `\nSaldo a pagar após o aceite: ${formatar(saldo)}.\nAo tocar em Aceitar condições, você aceita esta revisão pelo total de ${formatar(c.total)} e o saldo fica disponível para pagamento. Se não concordar, toque em Continuo sem concordar.`;
      } else if (regularizar) {
        aviso = "\nO valor apresentado ficou fora do combinado e precisa de revisão antes do pagamento. Confirmar a realização registra que o serviço foi feito. O aceite dos novos valores acontece depois da revisão.";
      } else if (pendente) {
        aviso = caso ? " A cobrança continua pausada. Peça ajuda à ZeTech para prosseguir." : ` ${POLITICA_PENDENTE} O pagamento depende de uma revisão com o prestador.`;
      }
      const aprovacao = { titulo: novoAceite ? "Aceitar condições" : caso ? "Aprovar valor revisado" : regularizar ? "Confirmar realização" : "Está certo",
        comando: { tipo: "aprovar_valor", ...dados, aceitarNovasCondicoes: novoAceite } };
      const composicao = `${caso ? "Composição revisada:\n" : ""}${linhas(c).join("\n")}\nTotal: ${formatar(c.total)}.${caso && diferenca ? `\n${diferenca}.` : ""}`;
      const referencia = caso ? `\nRevisão ${fechamento.rev} · protocolo ${caso.protocolo}` : "";
      zeBotoes(ctx, `${titulo}\n${resumoAcordo}${previa}${composicao}${adiantamento}${aviso}${pergunta}${referencia}`, [
        ...(!caso || !pendente || novoAceite ? [aprovacao] : []),
        { titulo: caso ? "Continuo sem concordar" : "Tem algo errado", comando: { tipo: caso ? "ajuda_valor" : "contestar_valor", ...dados } },
        { titulo: caso ? "Pedir ajuda" : "Serviço incompleto", comando: { tipo: caso ? "ajuda_valor" : "servico_incompleto", ...dados, ajuda: true } },
      ], vinculoPedido(pedido, ["reserved", "completed"]), { fechamentoId: fechamento.id });
    }

    /*
     * Realização confirmada, composição à espera de revisão. O cartão já é o
     * formulário: "Solicitar revisão" abre a tela de envio, e só "Enviar
     * solicitação" registra o pedido. Fechar sem enviar mantém o cartão ativo.
     */
    function solicitarRevisao(ctx, pedido, fechamento) {
      const { aoPro } = nomesDoPedido(ctx, pedido);
      const h = financeiro.preReservaConfirmada(fin(ctx), pedido.id);
      const sinal = h && fin(ctx).cobrancas[h.cobrancaId];
      const combinado = fechamento.acordado != null ? ` (combinado: ${formatar(fechamento.acordado)})` : "";
      const texto = `Realização confirmada ✅\nO valor de ${formatar(fechamento.composicao.total)} ficou fora do combinado${combinado} e precisa de revisão antes do pagamento. Nenhuma cobrança do saldo foi criada.`
        + `${sinal ? ` O sinal de ${formatar(sinal.valor)} continua registrado no recibo ${recibo(sinal)}.` : ""}`
        + `\nToque em Solicitar revisão para pedir ${aoPro} que corrija ou justifique os valores. Nada é enviado antes de Enviar solicitação.`;
      abrirContestacao(ctx, "cliente", pedido, { tipo: "contestar_valor", pedidoId: pedido.id, fechamentoId: fechamento.id }, null, texto);
    }

    function retomar(ctx, pedido) {
      const { fechamento } = financeiro.situacaoDoPedido(fin(ctx), pedido.id);
      const sinal = financeiro.preReservaConfirmada(fin(ctx), pedido.id);
      let cobranca = financeiro.cobrancaVigente(fin(ctx), pedido.id, "servico");
      const caso = ocorrencias.financeiraDoPedido(ctx.s, pedido.id);
      const incompleto = servicoEmAnalise(ctx, pedido);
      if (incompleto) {
        ze(ctx, `Serviço incompleto · ${incompleto.protocolo}. A equipe da ZeTech está acompanhando.`);
        return true;
      }
      if (!fechamento) {
        if (sinal && pedido.estado === "reserved") mostrarSinal(ctx, pedido, sinal, fin(ctx).cobrancas[sinal.cobrancaId]);
        return false;
      }
      if (caso && (caso.proximoPasso !== "cliente" || fechamento.estado !== "declarado")) {
        mostrarCasoCliente(ctx, pedido, caso);
        return true;
      }
      if (fechamento.estado === "declarado") {
        mostrarFechamento(ctx, pedido, fechamento);
        return true;
      }
      if (fechamento.estado === "contestado") {
        ze(ctx, frasePagamento(ctx, pedido));
        return true;
      }
      if (fechamento.estado === "aprovado" && financeiro.condicoesPendentes(fechamento) && !financeiro.pagamentoRegistrado(fin(ctx), pedido.id)) {
        solicitarRevisao(ctx, pedido, fechamento);
        return true;
      }
      if (sinal && fechamento.estado === "aprovado") {
        exibirAcerto(ctx, pedido, fechamento);
        if (fechamento.quitacaoEm != null) pedirAvaliacao(ctx, pedido, pessoa(ctx, pedido.profissionalId));
        return true;
      }
      if (fechamento.estado === "aprovado" && cobranca?.fechamentoId !== fechamento.id && !financeiro.pagamentoRegistrado(fin(ctx), pedido.id)) {
        cobranca = emitirCobranca(ctx, pedido, fechamento);
        if (!cobranca) {
          ze(ctx, "Valor aprovado. A tentativa anterior de pagamento ainda está em análise.");
          return true;
        }
      }
      if (cobranca) {
        const texto = frasePagamento(ctx, pedido) || "A cobrança não foi confirmada. Você pode conferir e tentar de novo.";
        mostrarCobranca(ctx, pedido, cobranca, texto);
        if (["confirmada", "liquidada"].includes(cobranca.estado)) pedirAvaliacao(ctx, pedido, pessoa(ctx, pedido.profissionalId));
        return true;
      }
      return false;
    }

    // Cliente aprova a revisão. Conclui o pedido, reconhece a comissão e cria a cobrança de teste.
    function aprovar(ctx, pedido, comando, clienteId) {
      const { fechamentoId } = comando;
      const caso = ocorrencias.financeiraDoPedido(ctx.s, pedido.id);
      if (!atualPara(ctx, pedido, comando) || (!caso && financeiro.impedimentoCobranca(fin(ctx), pedido.id) === "em_analise")) {
        ze(ctx, "Esse valor foi atualizado. Confira a mensagem mais recente.");
        return;
      }
      const quantidadeLancamentos = fin(ctx).lancamentos.length;
      const resultado = financeiro.aprovarFechamento(fin(ctx), { fechamentoId, clienteId, em: ctx.agora, aceiteComercial: true,
        aceitarNovasCondicoes: Boolean(caso && comando.aceitarNovasCondicoes === true) });
      if (!resultado.ok) {
        if (resultado.motivo === "politica_pendente") {
          retomar(ctx, pedido);
          return;
        }
        ze(ctx, resultado.motivo === "contestado" ? "Esse valor está em análise com a equipe da ZeTech." : "Esse valor não está mais aberto para aprovação.");
        return;
      }
      if (resultado.repetido) {
        ze(ctx, frasePagamento(ctx, pedido) || "Você já aprovou esse valor.");
        return;
      }
      const c = resultado.fechamento.composicao;
      const sinal = financeiro.preReservaConfirmada(fin(ctx), pedido.id);
      let atual = pedido;
      const detalhe = { revisaoId: fechamentoId, protocolo: caso?.protocolo };
      if (pedido.estado === "reserved") {
        const concluido = model.concluir(pedido, c.itens.maoDeObra / 100, { composicaoAprovada: Boolean(sinal) });
        atual = salvar(ctx, model.comEvento(concluido, "valor_aprovado", ctx.agora, "cliente"), "cliente");
        registrar(ctx, "realizacao_confirmada", atual, { papel: "cliente", ...detalhe });
      }
      registrar(ctx, "valor_aprovado", atual, { papel: "cliente", valor: c.total, ...detalhe });
      const paga = financeiro.pagamentoRegistrado(fin(ctx), pedido.id);
      if (caso) {
        const composicaoPaga = paga && fin(ctx).fechamentos[paga.fechamentoId]?.composicao;
        if (!sinal && paga && (!composicaoPaga || financeiro.RUBRICAS.some((r) => composicaoPaga.itens[r] !== c.itens[r]))) {
          mudarCaso(ctx, atual, caso, "financeiro", "cliente", clienteId, "aceite_com_analise_financeira", fechamentoId);
          ze(ctx, `Aceite registrado · ${caso.protocolo}. O pagamento já registrado segue em análise com a equipe.`);
          return;
        }
        ocorrencias.transicionar(ctx.s, { ocorrenciaId: caso.id, status: "resolvida", autor: "cliente", autorId: clienteId,
          em: ctx.agora, decisao: "valor_aceito", acao: "valor_aceito", revisaoId: fechamentoId });
        caso.versao = (caso.versao || 0) + 1;
        sincronizarBloqueios(ctx, pedido);
        registrar(ctx, "ocorrencia_resolvida", atual, { papel: "cliente", ...detalhe });
      }
      for (const l of fin(ctx).lancamentos.slice(quantidadeLancamentos)) {
        registrar(ctx, l.tipo, atual, { origem: "automacao", valor: l.valor, lancamentoId: l.id, reverteId: l.reverteId, repasseId: l.repasseId, finalidade: "saldo", ...detalhe });
      }
      const aceitas = resultado.fechamento.aceitouNovasCondicoes === true;
      const { Cliente } = nomesDoPedido(ctx, atual);
      if (caso) ze(ctx, aceitas ? `Condições da revisão aceitas ✅ O total de ${formatar(c.total)} passa a valer para este serviço. Protocolo ${caso.protocolo}.`
        : `Você aprovou a revisão · ${caso.protocolo}.`);
      if (sinal && !resultado.politicaBloqueada) {
        solicitarDevolucoes(ctx, atual, { fechamentoId, autor: clienteId });
        processarAcerto(ctx, atual, financeiro.liberarAcerto(fin(ctx), atual.id, ctx.agora));
        exibirAcerto(ctx, atual, resultado.fechamento);
        proMsg(ctx, atual.profissionalId, `${aceitas ? `${Cliente} aceitou as condições da revisão de ${formatar(c.total)}.` : `Composição de ${formatar(c.total)} aprovada.`} ${resumoAcerto(ctx, atual, resultado.fechamento)} Repasse previsto: ${formatar(c.liquido)}.`);
        return;
      }
      if (resultado.politicaBloqueada && !paga) {
        solicitarRevisao(ctx, atual, resultado.fechamento);
        proMsg(ctx, atual.profissionalId, `${Cliente} confirmou a realização do serviço. A composição de ${formatar(c.total)} ficou fora do combinado e depende de revisão antes da cobrança do saldo.`
          + ` ${Cliente} ainda precisa enviar a solicitação de revisão. Quando ela chegar, você recebe as opções para responder.`);
        return;
      }
      if (paga) {
        ze(ctx, frasePagamento(ctx, atual));
        proMsg(ctx, atual.profissionalId, `O cliente aprovou a composição de ${formatar(c.total)}.${caso ? ` Protocolo ${caso.protocolo}.` : ""}`);
        return;
      }
      const cobranca = emitirCobranca(ctx, atual, resultado.fechamento);
      if (!cobranca) {
        ze(ctx, "Valor aprovado. A tentativa de pagamento anterior ainda precisa ser conferida antes de disponibilizar outro Pix.");
        return;
      }
      mostrarCobranca(ctx, atual, cobranca, `Combinado! O pagamento é pelo Seu Zé, por Pix: ${formatar(cobranca.valor)}.`);
      const item = pessoa(ctx, atual.profissionalId);
      proMsg(ctx, item.id, `${capitalizar(nomeClienteDoPedido(ctx, atual))} aprovou ${formatar(c.total)}. Agora falta o pagamento.`);
    }

    function resumoAcerto(ctx, pedido, fechamento) {
      const apuracao = financeiro.saldoDoPedido(fin(ctx), pedido.id, fechamento.composicao.total);
      return `Total final: ${formatar(fechamento.composicao.total)} · recebido líquido: ${formatar(apuracao.recebido)} · saldo: ${formatar(apuracao.saldo)}.`;
    }

    function exibirAcerto(ctx, pedido, fechamento) {
      const h = financeiro.preReservaConfirmada(fin(ctx), pedido.id);
      const sinal = fin(ctx).cobrancas[h.cobrancaId];
      const apuracao = financeiro.saldoDoPedido(fin(ctx), pedido.id, fechamento.composicao.total);
      const texto = `${resumoAcerto(ctx, pedido, fechamento)} Sinal de ${formatar(sinal.valor)} registrado no recibo ${recibo(sinal)}.`;
      if (apuracao.saldo > 0) {
        const cobranca = emitirCobranca(ctx, pedido, fechamento);
        if (cobranca) mostrarCobranca(ctx, pedido, cobranca, `${texto} Escolha Pix ou cartão à vista para pagar o saldo.`);
        else ze(ctx, `${texto} A cobrança anterior está em análise.`);
        return;
      }
      const ultima = apuracao.recebimentos.at(-1);
      const extra = apuracao.excesso ? " A devolução aguarda confirmação." : "";
      if (ultima && ultima.id !== sinal.id) mostrarCobranca(ctx, pedido, ultima, `${texto}${extra}`);
      else ze(ctx, `${texto}${extra}`);
    }

    function emitirCobranca(ctx, pedido, fechamento) {
      const total = fechamento.composicao.total;
      const valor = financeiro.preReservaConfirmada(fin(ctx), pedido.id) ? financeiro.saldoDoPedido(fin(ctx), pedido.id, total).saldo : total;
      if (valor <= 0) return null;
      const anteriores = financeiro.cobrancasDe(fin(ctx), pedido.id);
      const { cobranca, existente } = financeiro.criarCobranca(fin(ctx), {
        finalidade: "servico", objetoId: pedido.id, valor, pagadorId: pedido.clienteId, recebedorId: pedido.profissionalId,
        fechamentoId: fechamento.id, em: ctx.agora, venceEm: ctx.agora + ctx.config.PRAZOS.COBRANCA_MIN * MINUTO,
      });
      if (cobranca && !existente) {
        const detalhe = referencias(cobranca, { origem: "automacao", valor: cobranca.valor });
        if (!anteriores.some((c) => c.obrigacaoId === cobranca.obrigacaoId)) registrar(ctx, "obrigacao_criada", pedido, detalhe);
        registrar(ctx, "cobranca_criada", pedido, detalhe);
      }
      return cobranca;
    }

    function mostrarCobranca(ctx, pedido, cobranca, texto) {
      const fechamento = financeiro.fechamentoVigente(fin(ctx), pedido.id);
      const acoes = [{ titulo: "Ver pagamento", comando: { tipo: "abrir_pagamento", cobrancaId: cobranca.id } }];
      if (fechamento?.estado === "aprovado" && !ocorrencias.financeiraDoPedido(ctx.s, pedido.id)) {
        acoes.push({ titulo: "Contestar valor", comando: { tipo: "contestar_valor", fechamentoId: fechamento.id, pedidoId: pedido.id } });
      }
      emitir(ctx, {
        tipo: "botoes", texto,
        acoes,
        vinculo: { pedidoId: pedido.id, versao: pedido.versao, estadosValidos: ["completed"], cobrancaId: cobranca.id },
        cobrancaId: cobranca.id,
      });
    }

    const contaPrestador = (pedido) => contasDemo.contaIdDe(contasDemo.perfilDoProfissional(pedido.profissionalId));
    const vinculo = (pedido) => vinculoPedido(pedido, ["reserved", "completed"]);
    const dadosCaso = (pedido, caso) => ({ pedidoId: pedido.id, ocorrenciaId: caso.id, versaoCaso: caso.versao, fechamentoId: caso.revisaoId });
    const servicoEmAnalise = (ctx, pedido) => ocorrencias.lista(ctx.s).find((o) => o.pedidoId === pedido.id && o.motivo === "servico_incompleto" && o.status !== "resolvida");
    const proximos = { prestador: "o prestador revisar", cliente: "o cliente conferir a revisão", aceite_prestador: "o prestador responder à proposta", operacao: "a equipe da ZeTech acompanhar", financeiro: "a equipe da ZeTech conferir o pagamento" };

    function sincronizarBloqueios(ctx, pedido) {
      const casos = ocorrencias.lista(ctx.s).filter((o) => o.pedidoId === pedido.id && o.status !== "resolvida");
      const financeiros = casos.filter((o) => ["divergencia_valor", "servico_incompleto"].includes(o.motivo));
      const paga = financeiro.pagamentoRegistrado(fin(ctx), pedido.id);
      const repasse = financeiro.repasseDoPedido(fin(ctx), pedido.id);
      const controlavel = Boolean(repasse && !["confirmado", "cancelado"].includes(repasse.estado));
      for (const caso of financeiros) caso.bloqueios = { cobranca: !paga, repasse: controlavel };
      financeiro.bloquearCobranca(fin(ctx), pedido.id, financeiros.some((o) => o.bloqueios.cobranca), ctx.agora);
      const estornoAberto = Object.values(fin(ctx).estornos).some((e) => fin(ctx).cobrancas[e.cobrancaId]?.objetoId === pedido.id && ["em_analise", "aprovado"].includes(e.estado));
      const motivo = estornoAberto ? "devolucao" : casos.find((o) => o.bloqueios.repasse)?.motivo;
      if (controlavel && (motivo || ["divergencia_valor", "servico_incompleto", "devolucao"].includes(repasse.motivoBloqueio))) {
        financeiro.bloquearRepasse(fin(ctx), pedido.id, Boolean(motivo), motivo);
        if (!motivo && repasse.estado === "pendente") pedir(ctx, { tipo: "repasse", repasseId: repasse.id, valor: repasse.valor });
      }
    }

    function mudarCaso(ctx, pedido, caso, passo, papel, autorId, acao, revisaoId = caso.revisaoId, fundamento = null) {
      caso.versao = (caso.versao || 0) + 1;
      caso.revisaoId = revisaoId;
      ocorrencias.transicionar(ctx.s, { ocorrenciaId: caso.id, status: ["operacao", "financeiro"].includes(passo) ? "em_analise" : "aguardando_parte",
        autor: papel, autorId, em: ctx.agora, proximoPasso: passo, acao, revisaoId, fundamento });
      const valor = ["valor_revisado", "valor_justificado", "mediacao_proposta"].includes(acao) ? fin(ctx).fechamentos[revisaoId]?.composicao.total : null;
      registrar(ctx, acao, pedido, { papel, origem: papel === "operador" ? "operador" : "participante", revisaoId, protocolo: caso.protocolo, valor });
    }

    function atualPara(ctx, pedido, comando) {
      const f = ctx.s.financeiro && financeiro.fechamentoVigente(ctx.s.financeiro, pedido.id);
      const caso = ocorrencias.financeiraDoPedido(ctx.s, pedido.id);
      if (comando.ocorrenciaId) {
        if (caso?.id !== comando.ocorrenciaId || (caso.versao ?? 0) !== (comando.versaoCaso ?? 0)
            || (caso.revisaoId || f?.id) !== comando.fechamentoId) return false;
      } else if (!f || f.id !== comando.fechamentoId || caso) return false;
      switch (comando.tipo) {
        case "aprovar_valor": return f?.estado === "declarado" && (!caso || caso.proximoPasso === "cliente") && !servicoEmAnalise(ctx, pedido);
        case "contestar_valor": return ["declarado", "aprovado"].includes(f?.estado);
        case "servico_incompleto": return f?.estado === "declarado" && !servicoEmAnalise(ctx, pedido);
        case "pro_revisar_valor": return caso?.proximoPasso === "prestador";
        case "pro_responder_mediacao": return caso?.proximoPasso === "aceite_prestador";
        case "ajuda_valor":
        case "pro_ajuda_valor": return Boolean(caso && !["operacao", "financeiro"].includes(caso.proximoPasso));
        default: return false;
      }
    }

    function fraseCaso(ctx, pedido, caso, papel = "cliente") {
      const paga = financeiro.pagamentoRegistrado(fin(ctx), pedido.id);
      const cobranca = financeiro.cobrancaVigente(fin(ctx), pedido.id);
      const h = financeiro.preReservaConfirmada(fin(ctx), pedido.id);
      const sinal = h && fin(ctx).cobrancas[h.cobrancaId];
      if (papel === "cliente" && caso.proximoPasso === "prestador" && !paga && pedidoDeRegularizacao(ctx, caso)) {
        const { aoPro, oPro } = nomesDoPedido(ctx, pedido);
        return `Solicitação de revisão enviada ${aoPro} ✅\nAgora ${oPro} precisa corrigir ou justificar os valores. Depois você poderá conferir a resposta e decidir.`
          + ` A cobrança do saldo fica pausada até lá.${sinal ? ` O sinal de ${formatar(sinal.valor)} continua confirmado no recibo ${recibo(sinal)}.` : ""}\nProtocolo ${caso.protocolo} · pedido ${pedido.id}.`;
      }
      const pagamento = paga?.estado === "estornada" ? "A devolução já registrada continua no histórico."
        : paga ? `O pagamento de ${formatar(paga.valor)} está confirmado. Recibo de teste ${recibo(paga)}.`
        : cobranca?.solicitadaEm != null && cobranca.estado === "pendente" ? "O Pix anterior já foi solicitado. A tentativa será conferida e novas cobranças ficam pausadas."
        : "A cobrança desse valor fica pausada.";
      return `Protocolo ${caso.protocolo} · pedido ${pedido.id}. Aguardando ${proximos[caso.proximoPasso] || proximos.operacao}. ${pagamento}${sinal ? ` Sinal de ${formatar(sinal.valor)} confirmado no recibo ${recibo(sinal)}.` : ""}`;
    }

    function mostrarCasoCliente(ctx, pedido, caso) {
      const texto = fraseCaso(ctx, pedido, caso);
      if (["prestador", "aceite_prestador"].includes(caso.proximoPasso)) {
        zeBotoes(ctx, texto, [{ titulo: "Pedir ajuda", comando: { tipo: "ajuda_valor", ...dadosCaso(pedido, caso), ajuda: true } }], vinculo(pedido));
      } else ze(ctx, texto);
    }

    function retomarPrestador(ctx, pedido) {
      const h = financeiro.preReservaDoPedido(fin(ctx), pedido.id);
      if (h?.estado === "vigente") {
        proMsg(ctx, pedido.profissionalId, `Pré-reserva até ${clock.hora(h.venceEm)} · aguardando sinal. ${resumoSinal(h, fin(ctx).obrigacoes[h.obrigacaoId].valor)}`);
        return true;
      }
      const caso = ocorrencias.financeiraDoPedido(ctx.s, pedido.id);
      const atual = financeiro.fechamentoVigente(fin(ctx), pedido.id);
      if (!caso) {
        const incompleto = servicoEmAnalise(ctx, pedido);
        if (incompleto) {
          proMsg(ctx, pedido.profissionalId, `O cliente informou que o serviço do pedido ${pedido.id} está incompleto. A ZeTech acompanha pelo protocolo ${incompleto.protocolo}.`);
          return true;
        }
        if (atual?.estado === "aprovado" && financeiro.condicoesPendentes(atual)) {
          const { Cliente } = nomesDoPedido(ctx, pedido);
          proMsg(ctx, pedido.profissionalId, `${Cliente} confirmou a realização do serviço. A composição de ${formatar(atual.composicao.total)} aguarda revisão antes da cobrança do saldo.`
            + ` ${Cliente} ainda precisa enviar a solicitação de revisão. Quando ela chegar, você recebe as opções para responder.`);
          return true;
        }
        if (atual?.aceitouNovasCondicoes && atual.estado === "aprovado") {
          const repasse = financeiro.repasseDoPedido(fin(ctx), pedido.id);
          proMsg(ctx, pedido.profissionalId, `Novas condições aceitas. ${resumoAcerto(ctx, pedido, atual)} Repasse ${repasse?.estado === "confirmado" ? "confirmado" : "previsto"}: ${formatar(atual.composicao.liquido)}.`);
          return true;
        }
        if (atual?.estado !== "declarado") return false;
        proMsg(ctx, pedido.profissionalId, `O pedido ${pedido.id} aguarda o cliente conferir ${formatar(atual.composicao.total)}.`);
        return true;
      }
      const dados = dadosCaso(pedido, caso);
      const f = fin(ctx).fechamentos[caso.revisaoId] || atual;
      const contestada = fin(ctx).fechamentos[caso.contestadaId] || atual;
      const combinado = atual?.acordado;
      const linhasAcordo = ctx.s.propostas?.[atual?.acordoId || pedido.acordoId];
      const acordo = linhasAcordo && linhas(financeiro.compor({ ...linhasAcordo.termos?.itens, maoDeObra: linhasAcordo.maoDeObra })).join(" · ");
      const regularizacao = pedidoDeRegularizacao(ctx, caso);
      const { Cliente } = nomesDoPedido(ctx, pedido);
      const solicitacao = regularizacao && caso.proximoPasso === "prestador" && `${Cliente} confirmou a realização e solicitou a revisão do valor.`;
      const resumo = [solicitacao, fraseCaso(ctx, pedido, caso, "profissional"), combinado != null && `Combinado: ${formatar(combinado)}${acordo ? ` (${acordo})` : ""}`,
        contestada && `${regularizacao ? "Apresentado" : "Contestado"}: ${formatar(contestada.composicao.total)} · ${linhas(contestada.composicao).join(" · ")}`,
        contestada && combinado != null && `Diferença: ${formatar(contestada.composicao.total - combinado)}`,
        caso.motivoValor && `Motivo: ${ocorrencias.MOTIVOS_VALOR[caso.motivoValor]}`].filter(Boolean).join("\n");
      if (caso.proximoPasso === "prestador") {
        const total = contestada ? formatar(contestada.composicao.total) : "o valor apresentado";
        const opcoes = `Corrigir valor: você ajusta os itens. Justificar valor: você mantém ${total} e explica o motivo. Nas duas opções, você confere antes de enviar a ${Cliente}.`;
        proBotoes(ctx, pedido.profissionalId, `${resumo}\n${opcoes}`, [
          { titulo: "Corrigir valor", comando: { tipo: "pro_revisar_valor", ...dados } },
          { titulo: "Justificar valor", comando: { tipo: "pro_revisar_valor", ...dados, manter: true } },
          { titulo: "Pedir ajuda à ZeTech", comando: { tipo: "pro_ajuda_valor", ...dados } },
        ], vinculo(pedido));
      } else if (caso.proximoPasso === "aceite_prestador" && f?.estado === "proposta") {
        proBotoes(ctx, pedido.profissionalId, `${resumo}\nProposta da ZeTech: ${formatar(f.composicao.total)} · ${linhas(f.composicao).join(" · ")}\n${ocorrencias.JUSTIFICATIVAS[f.justificativa]}`, [
          { titulo: "Aceitar proposta da ZeTech", comando: { tipo: "pro_responder_mediacao", ...dados, aceitar: true } },
          { titulo: "Recusar proposta da ZeTech", comando: { tipo: "pro_responder_mediacao", ...dados, aceitar: false } },
        ], vinculo(pedido));
      } else proMsg(ctx, pedido.profissionalId, resumo);
      return true;
    }

    function contestar(ctx, pedido, comando, clienteId, motivo, descricao) {
      if (pedido.clienteId !== clienteId || !Object.hasOwn(ocorrencias.MOTIVOS_VALOR, motivo) || !atualPara(ctx, pedido, comando)) return false;
      const { fechamentoId } = comando;
      const solicitacao = aguardaSolicitacaoRevisao(ctx, pedido);
      if (!financeiro.contestarFechamento(fin(ctx), { fechamentoId, clienteId, em: ctx.agora, motivo }).ok) return false;
      const { ocorrencia: caso } = ocorrencias.abrir(ctx.s, { pedidoId: pedido.id, autorId: clienteId, autorPapel: "cliente", partes: [contaPrestador(pedido)],
        motivo: "divergencia_valor", acaoEsperada: "revisar_valor", em: ctx.agora });
      Object.assign(caso, { contestadaId: fechamentoId, revisaoId: fechamentoId, motivoValor: motivo, proximoPasso: "prestador", versao: 1 });
      Object.assign(caso.historico[0], { revisaoId: fechamentoId, fundamento: motivo });
      if (descricao) caso.descricaoTemporaria = descricao;
      sincronizarBloqueios(ctx, pedido);
      const detalhe = { papel: "cliente", revisaoId: fechamentoId, protocolo: caso.protocolo };
      registrar(ctx, "valor_contestado", pedido, detalhe);
      registrar(ctx, "ocorrencia_aberta", pedido, detalhe);
      if (solicitacao) respostaDeFlow(ctx, "cliente", "Solicitação de revisão enviada ✓", ocorrencias.MOTIVOS_VALOR[motivo]);
      mostrarCasoCliente(ctx, pedido, caso);
      retomarPrestador(ctx, pedido);
      return true;
    }

    function servicoIncompleto(ctx, pedido, comando, clienteId) {
      if (pedido.clienteId !== clienteId || !atualPara(ctx, pedido, comando)) return;
      const { ocorrencia: caso } = ocorrencias.abrir(ctx.s, { pedidoId: pedido.id, autorId: clienteId, autorPapel: "cliente", partes: [contaPrestador(pedido)],
        motivo: "servico_incompleto", acaoEsperada: "contato", em: ctx.agora });
      sincronizarBloqueios(ctx, pedido);
      registrar(ctx, "ocorrencia_aberta", pedido, { papel: "cliente", revisaoId: comando.fechamentoId, protocolo: caso.protocolo });
      ze(ctx, `Registrei serviço incompleto · ${caso.protocolo}. A equipe da ZeTech vai ajudar. A cobrança fica pausada.`);
      proMsg(ctx, pedido.profissionalId, `O cliente informou que o serviço do pedido ${pedido.id} está incompleto. A equipe acompanha pelo protocolo ${caso.protocolo}.`);
    }

    function reapresentar(ctx, pedido, caso, f, papel, autorId, acao) {
      mudarCaso(ctx, pedido, caso, "cliente", papel, autorId, acao, f.id);
      naConversaDe(ctx, pedido, () => mostrarFechamento(ctx, pedido, f));
      const { Cliente } = nomesDoPedido(ctx, pedido);
      proMsg(ctx, pedido.profissionalId, `Revisão enviada para ${Cliente} ✅ Agora ${Cliente} confere a composição de ${formatar(f.composicao.total)} e decide.`
        + ` A cobrança do saldo segue pausada até o aceite. Revisão ${f.rev} · protocolo ${caso.protocolo}.`);
    }

    function revisar(ctx, pedido, comando, autorId, itens, justificativa) {
      if (autorId !== contaPrestador(pedido) || !atualPara(ctx, pedido, comando) || !Object.hasOwn(ocorrencias.JUSTIFICATIVAS, justificativa)) return false;
      const caso = ctx.s.ocorrencias[comando.ocorrenciaId];
      const atual = fin(ctx).fechamentos[comando.fechamentoId];
      const resultado = financeiro.revisarFechamento(fin(ctx), { fechamentoId: atual.id, profissionalId: pedido.profissionalId, autorId,
        itens: comando.manter ? atual.composicao.itens : itens, justificativa, em: ctx.agora });
      if (!resultado.ok) return false;
      reapresentar(ctx, pedido, caso, resultado.fechamento, "profissional", autorId, comando.manter ? "valor_justificado" : "valor_revisado");
      return true;
    }

    function encaminhar(ctx, pedido, comando, papel, autorId) {
      if (autorId !== (papel === "cliente" ? pedido.clienteId : contaPrestador(pedido)) || !atualPara(ctx, pedido, comando)) return false;
      const caso = ctx.s.ocorrencias[comando.ocorrenciaId];
      const f = financeiro.fechamentoVigente(fin(ctx), pedido.id);
      if (f?.estado === "declarado") financeiro.contestarFechamento(fin(ctx), { fechamentoId: f.id, clienteId: f.clienteId, em: ctx.agora, motivo: "divergencia_persistente" });
      const proposta = fin(ctx).fechamentos[caso.revisaoId];
      if (proposta?.estado === "proposta") proposta.estado = "recusada";
      mudarCaso(ctx, pedido, caso, "operacao", papel, autorId, comando.ajuda || papel === "profissional" ? "ajuda_solicitada" : "divergencia_persistente", f?.id);
      naConversaDe(ctx, pedido, () => mostrarCasoCliente(ctx, pedido, caso));
      retomarPrestador(ctx, pedido);
      return true;
    }

    function mediar(ctx, pedido, caso, entrada) {
      const f = financeiro.fechamentoVigente(fin(ctx), pedido.id);
      if (!f || caso.status === "resolvida" || (caso.versao ?? 0) !== entrada.versaoCaso || f.id !== entrada.fechamentoId) return false;
      const fundamento = entrada.justificativa;
      if (!Object.hasOwn(ocorrencias.JUSTIFICATIVAS, fundamento)) return false;
      if (entrada.acao === "registrar_manifestacao") {
        const passo = caso.proximoPasso || "operacao";
        mudarCaso(ctx, pedido, caso, passo, "operador", "operador", "manifestacao_operacao", caso.revisaoId || f.id, fundamento);
        naConversaDe(ctx, pedido, () => {
          ze(ctx, `Equipe ZeTech · ${caso.protocolo}. ${ocorrencias.JUSTIFICATIVAS[fundamento]}.`);
          retomar(ctx, pedido);
        });
        proMsg(ctx, pedido.profissionalId, `Equipe ZeTech · ${caso.protocolo}. ${ocorrencias.JUSTIFICATIVAS[fundamento]}.`);
        retomarPrestador(ctx, pedido);
        return true;
      }
      if (entrada.acao === "encaminhar_financeiro") {
        const { cobranca } = financeiro.situacaoDoPedido(fin(ctx), pedido.id);
        if (caso.proximoPasso !== "operacao" || (!cobranca?.solicitadaEm && !financeiro.pagamentoRegistrado(fin(ctx), pedido.id))) return false;
        mudarCaso(ctx, pedido, caso, "financeiro", "operador", "operador", "encaminhar_financeiro", f.id, fundamento);
        naConversaDe(ctx, pedido, () => mostrarCasoCliente(ctx, pedido, caso));
        retomarPrestador(ctx, pedido);
        return true;
      }
      if (entrada.acao === "retomar_mediacao" && caso.proximoPasso === "financeiro" && f.estado === "contestado") {
        mudarCaso(ctx, pedido, caso, "operacao", "operador", "operador", "retomar_mediacao", f.id, fundamento);
        naConversaDe(ctx, pedido, () => mostrarCasoCliente(ctx, pedido, caso));
        retomarPrestador(ctx, pedido);
        return true;
      }
      if (![null, undefined, "operacao"].includes(caso.proximoPasso)) return false;
      if (["orientar_revisao", "solicitar_esclarecimentos"].includes(entrada.acao)) {
        const passo = "prestador";
        mudarCaso(ctx, pedido, caso, passo, "operador", "operador", entrada.acao, f.id, fundamento);
        proMsg(ctx, pedido.profissionalId, `A ZeTech pediu que você ${entrada.acao === "orientar_revisao" ? "confira a composição" : "esclareça os itens da composição"} · ${caso.protocolo}.`);
        naConversaDe(ctx, pedido, () => mostrarCasoCliente(ctx, pedido, caso));
        retomarPrestador(ctx, pedido);
        return true;
      }
      if (entrada.acao !== "propor_mediacao") return false;
      const revisao = motorFlows.comporRevisao(entrada, f.composicao, false);
      if (!revisao.ok) return false;
      const { fechamento } = financeiro.revisarFechamento(fin(ctx), { fechamentoId: f.id, itens: revisao.composicao.itens, justificativa: fundamento, em: ctx.agora, mediada: true, autorId: "operador" });
      if (!fechamento) return false;
      mudarCaso(ctx, pedido, caso, "aceite_prestador", "operador", "operador", "mediacao_proposta", fechamento.id, fundamento);
      naConversaDe(ctx, pedido, () => mostrarCasoCliente(ctx, pedido, caso));
      retomarPrestador(ctx, pedido);
      return true;
    }

    function responderMediacao(ctx, pedido, comando, autorId) {
      if (autorId !== contaPrestador(pedido) || !atualPara(ctx, pedido, comando)) return false;
      const caso = ctx.s.ocorrencias[comando.ocorrenciaId];
      const resultado = financeiro.responderPropostaMediada(fin(ctx), { fechamentoId: comando.fechamentoId, profissionalId: pedido.profissionalId,
        autorId, aceitar: comando.aceitar === true, em: ctx.agora });
      if (!resultado.ok) return false;
      if (comando.aceitar) reapresentar(ctx, pedido, caso, resultado.fechamento, "profissional", autorId, "mediacao_aceita_prestador");
      else {
        mudarCaso(ctx, pedido, caso, "operacao", "profissional", autorId, "mediacao_recusada_prestador", resultado.fechamento.anteriorId);
        naConversaDe(ctx, pedido, () => mostrarCasoCliente(ctx, pedido, caso));
        retomarPrestador(ctx, pedido);
      }
      return true;
    }

    function reabrirCaso(ctx, pedido, caso, autor, autorId, motivo) {
      if (!caso.partes.includes(autorId) || !ocorrencias.reabrir(ctx.s, { ocorrenciaId: caso.id, autor, autorId, motivo, em: ctx.agora }).ok) return false;
      if (pedido && caso.motivo === "divergencia_valor") {
        const f = financeiro.fechamentoVigente(fin(ctx), pedido.id);
        caso.versao = (caso.versao || 0) + 1;
        caso.proximoPasso = "operacao";
        caso.revisaoId = f?.id;
        if (f && ["declarado", "aprovado"].includes(f.estado)) financeiro.contestarFechamento(fin(ctx), { fechamentoId: f.id, clienteId: pedido.clienteId, em: ctx.agora, motivo });
      }
      if (pedido && ["divergencia_valor", "servico_incompleto"].includes(caso.motivo)) sincronizarBloqueios(ctx, pedido);
      if (pedido && caso.motivo === "divergencia_valor") {
        naConversaDe(ctx, pedido, () => mostrarCasoCliente(ctx, pedido, caso));
        retomarPrestador(ctx, pedido);
      }
      registrar(ctx, "ocorrencia_reaberta", pedido, { papel: autor, revisaoId: caso.revisaoId, protocolo: caso.protocolo });
      return true;
    }

    function lembretes(ctx) {
      for (const caso of casosParaLembrar(ctx.s, ctx.agora, ctx.config)) {
        const etapa = `${caso.proximoPasso}:${caso.revisaoId}`;
        caso.lembretes ||= [];
        const pedido = pedidoPorId(ctx, caso.pedidoId);
        if (!pedido) continue;
        caso.lembretes.push(etapa);
        if (caso.proximoPasso === "cliente") naConversaDe(ctx, pedido, () => {
          ze(ctx, `Lembrete · ${caso.protocolo}. Confira a revisão ou peça ajuda à ZeTech.`);
          retomar(ctx, pedido);
        });
        else {
          proMsg(ctx, pedido.profissionalId, `Lembrete · ${caso.protocolo}. Responda ao pedido de revisão. A ZeTech pode ajudar.`);
          retomarPrestador(ctx, pedido);
        }
        registrar(ctx, "lembrete_fechamento", pedido, { origem: "automacao", revisaoId: caso.revisaoId, protocolo: caso.protocolo });
      }
    }

    /*
     * "Pagar no teste" na folha. Só registra o pedido ao provedor simulado;
     * quem confirma é o evento do provedor. Código vencido gera outra tentativa.
     */
    function pagar(ctx, cobrancaId, meio) {
      const cobranca = fin(ctx).cobrancas[cobrancaId];
      const pedido = cobranca && pedidoPorId(ctx, cobranca.objetoId);
      if (!cobranca || !pedido) return;
      if (["confirmada", "liquidada"].includes(cobranca.estado)) {
        ze(ctx, `Esse pagamento já foi confirmado. Recibo de teste ${recibo(cobranca)}.`);
        return;
      }
      const resultado = financeiro.solicitarPagamento(fin(ctx), { cobrancaId, pagadorId: pedido.clienteId, em: ctx.agora, meio });
      if (!resultado.ok && resultado.motivo === "em_analise") {
        ze(ctx, frasePagamento(ctx, pedido) || "Esse Pix está em análise.");
        return;
      }
      if (!resultado.ok && ["expirada", "falhou", "cancelada"].includes(resultado.motivo)) {
        if (cobranca.finalidade === "sinal") {
          const h = financeiro.preReservaDoPedido(fin(ctx), pedido.id);
          const nova = h?.estado === "vigente" && emitirSinal(ctx, pedido, h);
          if (nova) mostrarSinal(ctx, pedido, h, nova);
          return;
        }
        const f = financeiro.fechamentoVigente(fin(ctx), pedido.id);
        if (f?.id === cobranca.fechamentoId) {
          const nova = emitirCobranca(ctx, pedido, f);
          if (nova) mostrarCobranca(ctx, pedido, nova, `Esse código ${resultado.motivo === "expirada" ? "venceu" : "não vale mais"}. Gerei outro, com o mesmo valor: ${formatar(nova.valor)}.`);
        }
        return;
      }
      if (!resultado.ok) return;
      if (resultado.repetido) {
        ze(ctx, "Já pedi a confirmação desse pagamento. Te aviso assim que chegar.");
        return;
      }
      ze(ctx, "Pagamento enviado. Te aviso assim que confirmar.");
      registrar(ctx, "pagamento_solicitado", pedido, referencias(cobranca, { papel: "cliente", valor: cobranca.valor }));
      pedir(ctx, { tipo: "pagamento", cobrancaId: cobranca.id, valor: cobranca.valor });
    }

    // Evento do provedor simulado: aplica no domínio e avisa cada lado.
    function eventoProvedor(ctx, evento) {
      const validarCiclo = (c) => {
        const assinatura = ctx.s.assinaturas?.lista[c.objetoId];
        return assinatura?.estado === "aguardando_pagamento" && assinatura.cobrancaId === c.id && assinatura.valor === c.valor
          && contasDemo.contaIdDe(contasDemo.perfilDoProfissional(assinatura.profissionalId)) === c.pagadorId;
      };
      const indiceLancamentos = fin(ctx).lancamentos.length;
      const resultado = financeiro.eventoProvedor(fin(ctx), evento, { validarCiclo, confirmarPreReserva: (h) => {
        const pedido = pedidoPorId(ctx, h.pedidoId);
        if (!pedido || !["accepted", "countered"].includes(pedido.estado) || pedido.versao !== h.versaoPedido
            || pedido.clienteId !== h.pagadorId || pedido.profissionalId !== h.profissionalId || (pedido.acordoId || null) !== h.propostaId) return false;
        const vaga = pedido.estado === "countered" ? pedido.vagaProposta : pedido.vaga;
        // A antecedência mínima foi cumprida na abertura. Releia a agenda e os conflitos atuais.
        return vaga?.inicio === h.vaga.inicio && !propostas.vigente(ctx.s, pedido.id)
          && agenda.vagaLivre(h.vaga, contextoAgenda(ctx, { excetoPedidoId: pedido.id, agora: h.criadaEm }), pedido);
      } });
      const lancamentos = fin(ctx).lancamentos.slice(indiceLancamentos);
      for (const efeito of resultado.efeitos || []) {
        const cobranca = efeito.cobranca;
        const pedido = cobranca ? pedidoPorId(ctx, cobranca.objetoId) : (efeito.repasse ? pedidoPorId(ctx, efeito.repasse.pedidoId) : null);
        if (!pedido) continue;
        const item = pessoa(ctx, pedido.profissionalId);
        const detalhe = cobranca ? referencias(cobranca, { origem: "provedor", provedorId: evento.id, valor: cobranca.valor }) : { origem: "provedor", provedorId: evento.id };
        const tipoLancamento = { sinal_confirmado: "sinal_recebido", pagamento_confirmado: "pagamento_recebido",
          repasse_confirmado: "repasse", devolucao_confirmada: "estorno_pagamento", estornado: "estorno_pagamento",
          estorno_pos_repasse: "estorno_pagamento" }[efeito.tipo];
        const lancamento = lancamentos.find((l) => l.tipo === tipoLancamento);
        if (lancamento) Object.assign(detalhe, { lancamentoId: lancamento.id, reverteId: lancamento.reverteId });
        if (efeito.estorno) Object.assign(detalhe, { estornoId: efeito.estorno.id, ajusteId: efeito.estorno.ajusteId });
        switch (efeito.tipo) {
          case "sinal_confirmado": {
            const h = efeito.preReserva;
            const reservado = pedido.estado === "countered" ? model.aceitarProposta(pedido) : model.confirmar(pedido);
            const atual = salvar(ctx, reservado, "provedor");
            registrar(ctx, "sinal_confirmado", atual, { ...detalhe, revisaoId: h.propostaId, holdId: h.id });
            naConversaDe(ctx, atual, () => {
              ctx.s.atualId = atual.id;
              confirmarReserva(ctx, atual, { cobrancaId: cobranca.id,
                texto: `Sinal confirmado · recibo de teste ${recibo(cobranca)}. Você já pagou ${formatar(cobranca.valor)} de sinal. Saldo previsto: ${formatar(h.composicao.total - cobranca.valor)}.` });
            });
            proMsg(ctx, atual.profissionalId, `Sinal confirmado. ${resumoSinal(h, cobranca.valor)}`);
            pedir(ctx, { tipo: "liquidar", cobrancaId: cobranca.id });
            break;
          }
          case "pagamento_confirmado": {
            sincronizarBloqueios(ctx, pedido);
            registrar(ctx, "pagamento_confirmado", pedido, detalhe);
            const total = fin(ctx).fechamentos[cobranca.fechamentoId]?.composicao.total;
            if (total > 0 && financeiro.saldoDoPedido(fin(ctx), pedido.id, total).recebido === total) {
              fin(ctx).fechamentos[cobranca.fechamentoId].quitacaoEm = ctx.agora;
              registrar(ctx, "quitacao", pedido, { ...detalhe, chave: pedido.id, valor: total, lancamentoId: null });
            }
            const fechamento = fin(ctx).fechamentos[cobranca.fechamentoId];
            naConversaDe(ctx, pedido, () => {
              ctx.s.atualId = pedido.id;
              ze(ctx, `Pagamento confirmado ✅\nRecibo de teste ${recibo(cobranca)} · ${formatar(cobranca.valor)} · SEM VALOR FINANCEIRO`);
              if (!ocorrencias.financeiraDoPedido(ctx.s, pedido.id)) pedirAvaliacao(ctx, pedido, item);
            });
            if (item) proMsg(ctx, item.id, `Pagamento de ${nomeClienteDoPedido(ctx, pedido)} confirmado. Repasse de ${formatar(fechamento ? fechamento.composicao.liquido : cobranca.valor)} previsto após a liquidação.`);
            pedir(ctx, { tipo: "liquidar", cobrancaId: cobranca.id });
            break;
          }
          case "liquidado": {
            registrar(ctx, "liquidacao", pedido, detalhe);
            processarAcerto(ctx, pedido, efeito);
            break;
          }
          case "devolucao_confirmada":
            registrar(ctx, "estorno", pedido, { ...detalhe, valor: efeito.estorno.valor, estornoId: efeito.estorno.id, transacaoId: efeito.estorno.transacaoId, motivo: efeito.estorno.motivo });
            naConversaDe(ctx, pedido, () => ze(ctx, `Devolução confirmada: ${formatar(efeito.estorno.valor)}.`));
            proMsg(ctx, pedido.profissionalId, `Devolução de ${formatar(efeito.estorno.valor)} confirmada no pedido ${pedido.id}.`);
            processarAcerto(ctx, pedido, efeito);
            break;
          case "estorno_falhou":
            registrar(ctx, "estorno_falhou", pedido, { ...detalhe, valor: efeito.estorno.valor, estornoId: efeito.estorno.id });
            naConversaDe(ctx, pedido, () => ze(ctx, "A devolução ainda não foi confirmada. A ZeTech pode conferir a pendência."));
            break;
          case "repasse_confirmado":
            registrar(ctx, "repasse", pedido, { ...detalhe, valor: efeito.repasse.valor, repasseId: efeito.repasse.id, finalidade: "saldo" });
            if (item) proMsg(ctx, item.id, `Repasse de ${formatar(efeito.repasse.valor)} confirmado ✅ Comprovante de teste RP-${efeito.repasse.id}, sem movimentação de dinheiro.`);
            break;
          case "repasse_falhou":
            registrar(ctx, "repasse_falhou", pedido, { ...detalhe, valor: efeito.repasse.valor, repasseId: efeito.repasse.id, finalidade: "saldo" });
            if (item) proMsg(ctx, item.id, "O repasse falhou. A equipe pode conferir e reenviar pela Operação.");
            break;
          case "pagamento_falhou":
            registrar(ctx, "pagamento_falhou", pedido, detalhe);
            naConversaDe(ctx, pedido, () => {
              ze(ctx, "O pagamento não foi confirmado. Nada foi cobrado.");
              if (cobranca.finalidade === "sinal") retomarSinal(ctx, pedido);
              else mostrarCobranca(ctx, pedido, cobranca, "Quer tentar de novo? O valor é o mesmo.");
            });
            break;
          case "estornado":
          case "estorno_pos_repasse":
            registrar(ctx, "estorno", pedido, { ...detalhe, valor: efeito.estorno.valor });
            naConversaDe(ctx, pedido, () => ze(ctx, `Devolução confirmada: ${formatar(efeito.estorno.valor)}.`));
            proMsg(ctx, pedido.profissionalId, efeito.tipo === "estornado" ? "O pagamento foi estornado e o repasse deste pedido foi cancelado." : "A devolução está com a equipe. O repasse já feito continua registrado.");
            break;
          case "divergencia":
            // Confirmação inesperada, atrasada ou de valor diferente: vai para a conciliação da equipe, sem duplicar recebimento.
            registrar(ctx, "divergencia_financeira", pedido, { ...detalhe, motivo: efeito.divergencia.tipo, transacaoId: efeito.divergencia.transacaoId, valor: efeito.divergencia.valor });
            break;
          default:
            break;
        }
      }
      for (const l of lancamentos.filter((item) => item.tipo.startsWith("reversao_"))) {
        registrar(ctx, l.tipo, pedidoPorId(ctx, l.pedidoId), { origem: "provedor", valor: l.valor, provedorId: evento.id,
          lancamentoId: l.id, reverteId: l.reverteId, cobrancaId: l.cobrancaId, estornoId: evento.estornoId });
      }
      return resultado;
    }

    function pedirAvaliacao(ctx, pedido, item) {
      if (pedido.avaliacao !== null && pedido.avaliacao !== undefined) return;
      fluxo(ctx, pedido).avaliando = true;
      zeLista(ctx, `Se quiser, avalie o atendimento ${item ? kit.daONome(item) : ""}. É opcional.`.replace("  ", " "), "Avaliar", [{
        titulo: "Sua nota",
        linhas: [5, 4, 3, 2, 1].map((nota) => ({ titulo: `${nota} ${kit.NOMES_NOTA[nota]}`, descricao: "⭐".repeat(nota), comando: { tipo: "avaliar", nota } })),
      }], vinculoPedido(pedido, ["completed"]));
    }

    // Situação do pagamento de um pedido, em uma frase (para "já paguei?" e para a retomada).
    function frasePagamento(ctx, pedido) {
      const situacao = financeiro.situacaoDoPedido(fin(ctx), pedido.id);
      const caso = ocorrencias.financeiraDoPedido(ctx.s, pedido.id);
      if (caso) return fraseCaso(ctx, pedido, caso);
      if (financeiro.impedimentoCobranca(fin(ctx), pedido.id)) return "O pagamento deste pedido está em análise com a equipe da ZeTech.";
      if (situacao.fechamento?.estado === "contestado") return "O valor deste atendimento está em análise.";
      if (["aprovado", "declarado"].includes(situacao.fechamento?.estado)
          && financeiro.condicoesPendentes(situacao.fechamento)) return POLITICA_PENDENTE;
      if (situacao.fechamento && situacao.fechamento.estado === "declarado") return `Antes do pagamento, confira o valor de ${formatar(situacao.fechamento.composicao.total)}. O recibo fica disponível após a confirmação.`;
      const cobranca = situacao.cobranca;
      if (!cobranca) return null;
      if (cobranca.estado === "pendente") return cobranca.solicitadaEm ? "Seu pagamento está aguardando a confirmação." : `O pagamento de ${formatar(cobranca.valor)} está pendente.`;
      if (["confirmada", "liquidada"].includes(cobranca.estado)) return `Pagamento confirmado. Recibo de teste ${recibo(cobranca)} · ${formatar(cobranca.valor)}.`;
      if (cobranca.estado === "expirada") return "O código de pagamento venceu. Posso gerar outro.";
      if (cobranca.estado === "estornada") return "Esse pagamento foi estornado.";
      return null;
    }

    return { declarar, aprovar, contestar, servicoIncompleto, atualPara, aguardaSolicitacaoRevisao, revisar, encaminhar, mediar, responderMediacao, reabrirCaso,
      sincronizarBloqueios, lembretes, pagar, eventoProvedor, frasePagamento, mostrarCobranca, retomar, retomarPrestador, mostrarCasoCliente,
      iniciarSinal, expirarSinais, retomarSinal, solicitarDevolucoes };
  }

  const pagamento = { criar, dadosPagamento, codigoDemo, recibo, casosParaLembrar };
  SeuZe.conversaPagamento = pagamento;
  if (typeof module === "object" && module.exports) module.exports = pagamento;
})(globalThis);
