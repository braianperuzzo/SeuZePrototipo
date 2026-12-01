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
    return `RC-${cobranca.id}`;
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
    const emAnalise = cobranca.finalidade === "servico" && Boolean(financeiro.impedimentoCobranca(fin, cobranca.objetoId) || cobranca.invalidadaEm != null || vigente?.id !== cobranca.fechamentoId);
    return {
      cobrancaId: cobranca.id, finalidade: cobranca.finalidade, estado: cobranca.estado, solicitadaEm: cobranca.solicitadaEm, valor: cobranca.valor, valorTexto: formatar(cobranca.valor),
      linhas: fechamento ? linhas(fechamento.composicao) : [], codigo: codigoDemo(cobranca), venceEm: cobranca.venceEm,
      recibo: ["confirmada", "liquidada"].includes(cobranca.estado) ? recibo(cobranca) : null, confirmadaEm: cobranca.confirmadaEm,
      pedidoId: pedido ? pedido.id : null, profissionalId: pedido ? pedido.profissionalId : null, tentativa: cobranca.tentativa, emAnalise,
    };
  }

  function criar(kit) {
    const { ze, zeBotoes, zeLista, proMsg, proBotoes, emitir, salvar, pessoa, pedidoPorId, naConversaDe, oNome, capitalizar, vinculoPedido, fluxo, nomeClienteDoPedido, model, motorFlows } = kit;

    const fin = (ctx) => financeiro.garantir(ctx.s);

    function registrar(ctx, tipo, pedido, extra = {}) {
      eventos.registrar(ctx.s, {
        tipo, pedidoId: pedido ? pedido.id : null, papel: extra.papel || null, origem: extra.origem || "participante", categoria: pedido ? pedido.categoria : null,
        municipioId: pedido ? pedido.regiao : null, de: extra.de || null, para: extra.para || null, emReal: ctx.agoraReal, emDemo: ctx.agora,
        valor: Number.isInteger(extra.valor) ? extra.valor : null, metodo: extra.metodo || null,
        revisaoId: extra.revisaoId || null, protocolo: extra.protocolo || null,
      });
    }

    const POLITICA_PENDENTE = "A política para valores além da mão de obra ainda está pendente. O valor ficou registrado e nenhuma cobrança de teste foi criada.";

    const pedir = (ctx, pedidoAoProvedor) => ctx.provedor.push(pedidoAoProvedor);

    function declarar(ctx, pedido, { maoDeObra, materiais = 0 }, origem = "participante") {
      if (!model.valorValido(maoDeObra) || !Number.isFinite(materiais) || materiais < 0 || materiais > 2000) return false;
      const item = pessoa(ctx, pedido.profissionalId);
      const acordo = ctx.s.propostas?.[pedido.acordoId];
      const itens = { ...(acordo?.termos?.itens || {}), maoDeObra: Math.round(maoDeObra * 100), materiais: Math.round(materiais * 100) };
      if (itens.desconto > itens.maoDeObra) {
        proMsg(ctx, pedido.profissionalId, "O desconto supera a mão de obra informada. Confira a composição.");
        return false;
      }
      const resultado = financeiro.declararFechamento(fin(ctx), {
        pedidoId: pedido.id, profissionalId: pedido.profissionalId, clienteId: pedido.clienteId,
        itens, autorId: contaPrestador(pedido), acordoId: acordo?.id,
        acordado: acordo ? financeiro.compor({ ...acordo.termos?.itens, maoDeObra: acordo.maoDeObra }).total
          : Number.isFinite(pedido.estimativa) ? Math.round(pedido.estimativa * 100) : null, em: ctx.agora,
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
      const pendente = financeiro.politicaPendente(c);
      const resumo = pendente ? POLITICA_PENDENTE : `Comissão de ${formatar(c.comissao)}. Repasse previsto: ${formatar(c.liquido)} após a liquidação.`;
      proMsg(ctx, item.id, `Enviei para ${cliente} conferir: ${linhas(c).join(", ")}. Total: ${formatar(c.total)}. ${resumo}`);
      naConversaDe(ctx, pedido, () => {
        ctx.s.atualId = pedido.id;
        mostrarFechamento(ctx, pedido, fechamento);
      });
      return true;
    }

    function mostrarFechamento(ctx, pedido, fechamento) {
      const item = pessoa(ctx, pedido.profissionalId);
      const c = fechamento.composicao;
      const pendente = financeiro.politicaPendente(c);
      const caso = ocorrencias.financeiraDoPedido(ctx.s, pedido.id);
      const anterior = fin(ctx).fechamentos[fechamento.anteriorId];
      const acordo = ctx.s.propostas?.[fechamento.acordoId || pedido.acordoId];
      const ajustes = acordo?.termos?.itens && linhas(financeiro.compor({ ...acordo.termos.itens, maoDeObra: acordo.maoDeObra })).join(" · ");
      const resumoAcordo = fechamento.acordado == null ? "" : `Combinado: ${formatar(fechamento.acordado)}${ajustes ? ` (${ajustes})` : ""}\nDiferença do combinado: ${formatar(c.total - fechamento.acordado)}\n`;
      const alterados = anterior && financeiro.RUBRICAS.filter((r) => anterior.composicao.itens[r] !== c.itens[r])
        .map((r) => `${financeiro.NOMES_RUBRICAS[r]}: ${formatar(anterior.composicao.itens[r])} → ${formatar(c.itens[r])}`).join(" · ");
      const previa = anterior ? `Antes: ${formatar(anterior.composicao.total)} · diferença da revisão: ${formatar(c.total - anterior.composicao.total)}\n${alterados || "Mesmos itens e valores"}\nJustificativa: ${ocorrencias.JUSTIFICATIVAS[fechamento.justificativa]}\n` : "";
      const dados = { pedidoId: pedido.id, fechamentoId: fechamento.id, ocorrenciaId: caso?.id, versaoCaso: caso?.versao };
      const titulo = caso ? `Revisão ${fechamento.rev} · ${caso.protocolo}` : `${item ? capitalizar(oNome(item)) : "O profissional"} informou que terminou o serviço ✅`;
      const confirmarServico = pedido.estado === "reserved" ? " Ao aprovar, você também confirma que o serviço foi realizado." : "";
      zeBotoes(ctx, `${titulo}\n${resumoAcordo}${previa}${linhas(c).join("\n")}\nTotal: ${formatar(c.total)}.${pendente ? ` ${POLITICA_PENDENTE}` : ""}${!caso ? " Está certo?" : ""}${confirmarServico}`, [
        { titulo: caso ? "Aprovar valor revisado" : "Está certo", comando: { tipo: "aprovar_valor", ...dados } },
        { titulo: caso ? "Continuo sem concordar" : "Tem algo errado", comando: { tipo: caso ? "ajuda_valor" : "contestar_valor", ...dados } },
        { titulo: caso ? "Pedir ajuda" : "Serviço incompleto", comando: { tipo: caso ? "ajuda_valor" : "servico_incompleto", ...dados, ajuda: true } },
      ], vinculoPedido(pedido, ["reserved", "completed"]), { fechamentoId: fechamento.id });
    }

    function retomar(ctx, pedido) {
      const { fechamento } = financeiro.situacaoDoPedido(fin(ctx), pedido.id);
      let cobranca = financeiro.cobrancaVigente(fin(ctx), pedido.id);
      const caso = ocorrencias.financeiraDoPedido(ctx.s, pedido.id);
      const incompleto = servicoEmAnalise(ctx, pedido);
      if (incompleto) {
        ze(ctx, `Serviço incompleto · ${incompleto.protocolo}. A equipe da ZeTech está acompanhando.`);
        return true;
      }
      if (!fechamento) return false;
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
      if (fechamento.estado === "aprovado" && financeiro.politicaPendente(fechamento.composicao) && !financeiro.pagamentoRegistrado(fin(ctx), pedido.id)) {
        ze(ctx, POLITICA_PENDENTE);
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
        const texto = frasePagamento(ctx, pedido) || "A cobrança de teste não foi confirmada. Você pode conferir e tentar de novo.";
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
      const resultado = financeiro.aprovarFechamento(fin(ctx), { fechamentoId, clienteId, em: ctx.agora, aceiteComercial: true });
      if (!resultado.ok) {
        if (resultado.motivo === "politica_pendente") {
          ze(ctx, POLITICA_PENDENTE);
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
      let atual = pedido;
      const detalhe = { revisaoId: fechamentoId, protocolo: caso?.protocolo };
      if (pedido.estado === "reserved") {
        const concluido = model.concluir(pedido, c.itens.maoDeObra / 100);
        atual = salvar(ctx, model.comEvento(concluido, "valor_aprovado", ctx.agora, "cliente"), "cliente");
        registrar(ctx, "realizacao_confirmada", atual, { papel: "cliente", ...detalhe });
      }
      registrar(ctx, "valor_aprovado", atual, { papel: "cliente", valor: c.total, ...detalhe });
      const paga = financeiro.pagamentoRegistrado(fin(ctx), pedido.id);
      if (caso) {
        const composicaoPaga = paga && fin(ctx).fechamentos[paga.fechamentoId]?.composicao;
        if (paga && (!composicaoPaga || financeiro.RUBRICAS.some((r) => composicaoPaga.itens[r] !== c.itens[r]))) {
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
      if (resultado.comissaoReconhecida) registrar(ctx, "comissao_reconhecida", atual, { origem: "automacao", valor: c.comissao, ...detalhe });
      if (caso) ze(ctx, `Você aprovou a revisão · ${caso.protocolo}.`);
      if (paga || resultado.politicaBloqueada) {
        ze(ctx, paga ? frasePagamento(ctx, atual) : POLITICA_PENDENTE);
        proMsg(ctx, atual.profissionalId, `O cliente aprovou a composição de ${formatar(c.total)}.${caso ? ` Protocolo ${caso.protocolo}.` : ""}`);
        return;
      }
      const cobranca = emitirCobranca(ctx, atual, resultado.fechamento);
      if (!cobranca) {
        ze(ctx, "Valor aprovado. A tentativa de pagamento anterior ainda precisa ser conferida antes de disponibilizar outro Pix.");
        return;
      }
      mostrarCobranca(ctx, atual, cobranca, `Combinado! O pagamento é pelo Seu Zé, por Pix de teste: ${formatar(cobranca.valor)}.`);
      const item = pessoa(ctx, atual.profissionalId);
      proMsg(ctx, item.id, `${capitalizar(nomeClienteDoPedido(ctx, atual))} aprovou ${formatar(c.total)}. Agora falta o pagamento.`);
    }

    function emitirCobranca(ctx, pedido, fechamento) {
      const { cobranca, existente } = financeiro.criarCobranca(fin(ctx), {
        finalidade: "servico", objetoId: pedido.id, valor: fechamento.composicao.total, pagadorId: pedido.clienteId, recebedorId: pedido.profissionalId,
        fechamentoId: fechamento.id, em: ctx.agora, venceEm: ctx.agora + ctx.config.PRAZOS.COBRANCA_MIN * MINUTO,
      });
      if (cobranca && !existente) registrar(ctx, "cobranca_criada", pedido, { origem: "automacao", valor: cobranca.valor, revisaoId: fechamento.id });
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

    function fraseCaso(ctx, pedido, caso) {
      const paga = financeiro.pagamentoRegistrado(fin(ctx), pedido.id);
      const cobranca = financeiro.cobrancaVigente(fin(ctx), pedido.id);
      const pagamento = paga?.estado === "estornada" ? "A devolução já registrada continua no histórico."
        : paga ? `O pagamento de ${formatar(paga.valor)} está confirmado. Recibo de teste ${recibo(paga)}.`
        : cobranca?.solicitadaEm != null && cobranca.estado === "pendente" ? "O Pix anterior já foi solicitado. A tentativa será conferida e novas cobranças ficam pausadas."
        : "A cobrança desse valor fica pausada.";
      return `Protocolo ${caso.protocolo} · pedido ${pedido.id}. Aguardando ${proximos[caso.proximoPasso] || proximos.operacao}. ${pagamento}`;
    }

    function mostrarCasoCliente(ctx, pedido, caso) {
      const texto = fraseCaso(ctx, pedido, caso);
      if (["prestador", "aceite_prestador"].includes(caso.proximoPasso)) {
        zeBotoes(ctx, texto, [{ titulo: "Pedir ajuda", comando: { tipo: "ajuda_valor", ...dadosCaso(pedido, caso), ajuda: true } }], vinculo(pedido));
      } else ze(ctx, texto);
    }

    function retomarPrestador(ctx, pedido) {
      const caso = ocorrencias.financeiraDoPedido(ctx.s, pedido.id);
      const atual = financeiro.fechamentoVigente(fin(ctx), pedido.id);
      if (!caso) {
        const incompleto = servicoEmAnalise(ctx, pedido);
        if (incompleto) {
          proMsg(ctx, pedido.profissionalId, `O cliente informou que o serviço do pedido ${pedido.id} está incompleto. A ZeTech acompanha pelo protocolo ${incompleto.protocolo}.`);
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
      const resumo = [fraseCaso(ctx, pedido, caso), combinado != null && `Combinado: ${formatar(combinado)}${acordo ? ` (${acordo})` : ""}`,
        contestada && `Contestado: ${formatar(contestada.composicao.total)} · ${linhas(contestada.composicao).join(" · ")}`,
        contestada && combinado != null && `Diferença: ${formatar(contestada.composicao.total - combinado)}`,
        caso.motivoValor && `Motivo: ${ocorrencias.MOTIVOS_VALOR[caso.motivoValor]}`].filter(Boolean).join("\n");
      if (caso.proximoPasso === "prestador") {
        proBotoes(ctx, pedido.profissionalId, resumo, [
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
      proMsg(ctx, pedido.profissionalId, `A revisão ${f.rev} foi enviada ao cliente. Protocolo ${caso.protocolo}.`);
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
    function pagar(ctx, cobrancaId) {
      const cobranca = fin(ctx).cobrancas[cobrancaId];
      const pedido = cobranca && pedidoPorId(ctx, cobranca.objetoId);
      if (!cobranca || !pedido) return;
      if (["confirmada", "liquidada"].includes(cobranca.estado)) {
        ze(ctx, `Esse pagamento já foi confirmado. Recibo de teste ${recibo(cobranca)}.`);
        return;
      }
      const resultado = financeiro.solicitarPagamento(fin(ctx), { cobrancaId, pagadorId: pedido.clienteId, em: ctx.agora });
      if (!resultado.ok && resultado.motivo === "em_analise") {
        ze(ctx, frasePagamento(ctx, pedido) || "Esse Pix está em análise.");
        return;
      }
      if (!resultado.ok && ["expirada", "falhou", "cancelada"].includes(resultado.motivo)) {
        const f = financeiro.fechamentoVigente(fin(ctx), pedido.id);
        if (f?.id === cobranca.fechamentoId) {
          const nova = emitirCobranca(ctx, pedido, f);
          if (nova) mostrarCobranca(ctx, pedido, nova, `Esse código de teste ${resultado.motivo === "expirada" ? "venceu" : "não vale mais"}. Gerei outro, com o mesmo valor: ${formatar(nova.valor)}.`);
        }
        return;
      }
      if (!resultado.ok) return;
      if (resultado.repetido) {
        ze(ctx, "Já pedi a confirmação desse pagamento. Te aviso assim que chegar.");
        return;
      }
      ze(ctx, "Pagamento de teste enviado. Te aviso assim que confirmar.");
      pedir(ctx, { tipo: "pagamento", cobrancaId: cobranca.id, valor: cobranca.valor });
    }

    // Evento do provedor simulado: aplica no domínio e avisa cada lado.
    function eventoProvedor(ctx, evento) {
      const resultado = financeiro.eventoProvedor(fin(ctx), evento);
      for (const efeito of resultado.efeitos || []) {
        const cobranca = efeito.cobranca;
        const pedido = cobranca ? pedidoPorId(ctx, cobranca.objetoId) : (efeito.repasse ? pedidoPorId(ctx, efeito.repasse.pedidoId) : null);
        if (!pedido) continue;
        const item = pessoa(ctx, pedido.profissionalId);
        switch (efeito.tipo) {
          case "pagamento_confirmado": {
            sincronizarBloqueios(ctx, pedido);
            registrar(ctx, "pagamento_confirmado", pedido, { origem: "provedor", valor: cobranca.valor });
            const fechamento = fin(ctx).fechamentos[cobranca.fechamentoId];
            naConversaDe(ctx, pedido, () => {
              ctx.s.atualId = pedido.id;
              ze(ctx, `Pagamento confirmado ✅\nRecibo de teste ${recibo(cobranca)} · ${formatar(cobranca.valor)} · SEM VALOR FINANCEIRO`);
              if (!ocorrencias.financeiraDoPedido(ctx.s, pedido.id)) pedirAvaliacao(ctx, pedido, item);
            });
            if (item) proMsg(ctx, item.id, `Pagamento de ${nomeClienteDoPedido(ctx, pedido)} confirmado. Seu repasse de ${formatar(fechamento ? fechamento.composicao.liquido : cobranca.valor)} sai depois da liquidação.`);
            pedir(ctx, { tipo: "liquidar", cobrancaId: cobranca.id });
            break;
          }
          case "liquidado": {
            registrar(ctx, "liquidacao", pedido, { origem: "provedor", valor: cobranca.valor });
            registrar(ctx, "comissao_recebida", pedido, { origem: "provedor" });
            if (efeito.repasse && efeito.repasse.estado === "pendente") pedir(ctx, { tipo: "repasse", repasseId: efeito.repasse.id, valor: efeito.repasse.valor });
            break;
          }
          case "repasse_confirmado":
            registrar(ctx, "repasse", pedido, { origem: "provedor", valor: efeito.repasse.valor });
            if (item) proMsg(ctx, item.id, `Repasse de ${formatar(efeito.repasse.valor)} confirmado ✅ Comprovante de teste RP-${efeito.repasse.id}, sem movimentação de dinheiro.`);
            break;
          case "repasse_falhou":
            registrar(ctx, "repasse_falhou", pedido, { origem: "provedor", valor: efeito.repasse.valor });
            if (item) proMsg(ctx, item.id, "O repasse de teste falhou. A equipe pode conferir e reenviar pela Operação.");
            break;
          case "pagamento_falhou":
            naConversaDe(ctx, pedido, () => {
              ze(ctx, "O pagamento de teste não foi confirmado. Nada foi cobrado.");
              mostrarCobranca(ctx, pedido, cobranca, "Quer tentar de novo? O valor é o mesmo.");
            });
            break;
          case "estornado":
          case "estorno_pos_repasse":
            registrar(ctx, "estorno", pedido, { origem: "provedor", valor: efeito.estorno.valor });
            naConversaDe(ctx, pedido, () => ze(ctx, `Devolução de teste confirmada: ${formatar(efeito.estorno.valor)}.`));
            proMsg(ctx, pedido.profissionalId, efeito.tipo === "estornado" ? "O pagamento foi estornado e o repasse deste pedido foi cancelado." : "A devolução está com a equipe. O repasse já feito continua registrado.");
            break;
          case "divergencia":
            // Confirmação inesperada, atrasada ou de valor diferente: vai para a conciliação da equipe, sem duplicar recebimento.
            registrar(ctx, "divergencia_financeira", pedido, { origem: "provedor", valor: efeito.divergencia.valor });
            break;
          default:
            break;
        }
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
      if (financeiro.impedimentoCobranca(fin(ctx), pedido.id)) return "O pagamento de teste deste pedido está em análise com a equipe da ZeTech.";
      if (situacao.fechamento?.estado === "contestado") return "O valor deste atendimento está em análise.";
      if (situacao.fechamento?.estado === "aprovado" && financeiro.politicaPendente(situacao.fechamento.composicao) && !situacao.cobranca) return POLITICA_PENDENTE;
      if (situacao.fechamento?.estado === "declarado" && financeiro.politicaPendente(situacao.fechamento.composicao)) return POLITICA_PENDENTE;
      if (situacao.fechamento && situacao.fechamento.estado === "declarado") return `Antes do pagamento, confira o valor de ${formatar(situacao.fechamento.composicao.total)}. O recibo fica disponível após a confirmação.`;
      const cobranca = situacao.cobranca;
      if (!cobranca) return null;
      if (cobranca.estado === "pendente") return cobranca.solicitadaEm ? "Seu pagamento de teste está aguardando a confirmação." : `O pagamento de ${formatar(cobranca.valor)} está pendente.`;
      if (["confirmada", "liquidada"].includes(cobranca.estado)) return `Pagamento confirmado. Recibo de teste ${recibo(cobranca)} · ${formatar(cobranca.valor)}.`;
      if (cobranca.estado === "expirada") return "O código de pagamento venceu. Posso gerar outro.";
      if (cobranca.estado === "estornada") return "Esse pagamento foi estornado.";
      return null;
    }

    return { declarar, aprovar, contestar, servicoIncompleto, atualPara, revisar, encaminhar, mediar, responderMediacao, reabrirCaso,
      sincronizarBloqueios, lembretes, pagar, eventoProvedor, frasePagamento, mostrarCobranca, retomar, retomarPrestador, mostrarCasoCliente };
  }

  const pagamento = { criar, dadosPagamento, codigoDemo, recibo, casosParaLembrar };
  SeuZe.conversaPagamento = pagamento;
  if (typeof module === "object" && module.exports) module.exports = pagamento;
})(globalThis);
