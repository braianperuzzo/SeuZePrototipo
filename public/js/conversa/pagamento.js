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
    return {
      cobrancaId: cobranca.id, finalidade: cobranca.finalidade, estado: cobranca.estado, solicitadaEm: cobranca.solicitadaEm, valor: cobranca.valor, valorTexto: formatar(cobranca.valor),
      linhas: fechamento ? linhas(fechamento.composicao) : [], codigo: codigoDemo(cobranca), venceEm: cobranca.venceEm,
      recibo: ["confirmada", "liquidada"].includes(cobranca.estado) ? recibo(cobranca) : null, confirmadaEm: cobranca.confirmadaEm,
      pedidoId: pedido ? pedido.id : null, profissionalId: pedido ? pedido.profissionalId : null, tentativa: cobranca.tentativa,
    };
  }

  function criar(kit) {
    const { ze, zeBotoes, zeLista, proMsg, emitir, salvar, pessoa, pedidoPorId, naConversaDe, oNome, capitalizar, vinculoPedido, fluxo, nomeClienteDoPedido, model } = kit;

    const fin = (ctx) => financeiro.garantir(ctx.s);

    function registrar(ctx, tipo, pedido, extra = {}) {
      eventos.registrar(ctx.s, {
        tipo, pedidoId: pedido ? pedido.id : null, papel: extra.papel || null, origem: extra.origem || "participante", categoria: pedido ? pedido.categoria : null,
        municipioId: pedido ? pedido.regiao : null, de: extra.de || null, para: extra.para || null, emReal: ctx.agoraReal, emDemo: ctx.agora,
        valor: Number.isInteger(extra.valor) ? extra.valor : null, metodo: extra.metodo || null,
      });
    }

    const POLITICA_PENDENTE = "A política para valores além da mão de obra ainda está pendente. O valor ficou registrado e nenhuma cobrança de teste foi criada.";

    const pedir = (ctx, pedidoAoProvedor) => ctx.provedor.push(pedidoAoProvedor);

    /*
     * Profissional declara o término e a composição, em reais
     * ({ maoDeObra, materiais }). Revisão anterior não aprovada é substituída.
     */
    function declarar(ctx, pedido, { maoDeObra, materiais = 0 }, origem = "participante") {
      if (!model.valorValido(maoDeObra)) return false;
      const item = pessoa(ctx, pedido.profissionalId);
      const itens = { ...(ctx.s.propostas?.[pedido.acordoId]?.termos?.itens || {}), maoDeObra: Math.round(maoDeObra * 100), materiais: Math.round(materiais * 100) };
      if (itens.desconto > itens.maoDeObra) {
        proMsg(ctx, pedido.profissionalId, "O desconto supera a mão de obra informada. Confira a composição.");
        return false;
      }
      const resultado = financeiro.declararFechamento(fin(ctx), {
        pedidoId: pedido.id, profissionalId: pedido.profissionalId, clienteId: pedido.clienteId,
        itens,
        acordado: Number.isFinite(pedido.estimativa) ? Math.round(pedido.estimativa * 100) : null, em: ctx.agora,
      });
      if (!resultado.ok) {
        proMsg(ctx, item.id, "Esse atendimento já está fechado.");
        return false;
      }
      const fechamento = resultado.fechamento;
      const c = fechamento.composicao;
      ctx.s.aguardandoValor = null;
      registrar(ctx, "conclusao_fisica", pedido, { papel: "profissional", origem, valor: c.total });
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
      zeBotoes(ctx, `${capitalizar(oNome(item))} terminou o serviço ✅\n${linhas(c).join("\n")}\nTotal: ${formatar(c.total)}.${pendente ? ` ${POLITICA_PENDENTE}` : ""} Está certo?`, [
        { titulo: "Está certo", comando: { tipo: "aprovar_valor", fechamentoId: fechamento.id } },
        { titulo: "Tem algo errado", comando: { tipo: "contestar_valor", fechamentoId: fechamento.id } },
      ], vinculoPedido(pedido, ["reserved"]), { fechamentoId: fechamento.id });
    }

    function retomar(ctx, pedido) {
      const { fechamento, cobranca } = financeiro.situacaoDoPedido(fin(ctx), pedido.id);
      if (!fechamento) return false;
      if (fechamento.estado === "declarado") {
        mostrarFechamento(ctx, pedido, fechamento);
        return true;
      }
      if (fechamento.estado === "contestado") {
        ze(ctx, frasePagamento(ctx, pedido));
        return true;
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
    function aprovar(ctx, pedido, fechamentoId) {
      const vigente = financeiro.fechamentoVigente(fin(ctx), pedido.id);
      if (!vigente || vigente.id !== fechamentoId) {
        ze(ctx, "Esse valor foi atualizado. Confira a mensagem mais recente.");
        return;
      }
      const resultado = financeiro.aprovarFechamento(fin(ctx), { fechamentoId, clienteId: pedido.clienteId, em: ctx.agora });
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
      if (pedido.estado === "reserved") {
        const concluido = model.concluir(pedido, c.base / 100);
        atual = salvar(ctx, model.comEvento(concluido, "valor_aprovado", ctx.agora, "cliente"), "cliente");
      }
      registrar(ctx, "valor_aprovado", atual, { papel: "cliente", valor: c.total });
      registrar(ctx, "comissao_reconhecida", atual, { origem: "automacao", valor: c.comissao });
      const cobranca = financeiro.criarCobranca(fin(ctx), {
        finalidade: "servico", objetoId: atual.id, valor: c.total, pagadorId: atual.clienteId, recebedorId: atual.profissionalId,
        fechamentoId, em: ctx.agora, venceEm: ctx.agora + ctx.config.PRAZOS.COBRANCA_MIN * MINUTO,
      }).cobranca;
      registrar(ctx, "cobranca_criada", atual, { origem: "automacao", valor: cobranca.valor });
      mostrarCobranca(ctx, atual, cobranca, `Combinado! O pagamento é pelo Seu Zé, por Pix de teste: ${formatar(cobranca.valor)}.`);
      const item = pessoa(ctx, atual.profissionalId);
      proMsg(ctx, item.id, `${capitalizar(nomeClienteDoPedido(ctx, atual))} aprovou ${formatar(c.total)}. Agora falta o pagamento.`);
    }

    function mostrarCobranca(ctx, pedido, cobranca, texto) {
      emitir(ctx, {
        tipo: "botoes", texto,
        acoes: [{ titulo: "Ver pagamento", comando: { tipo: "abrir_pagamento", cobrancaId: cobranca.id } }],
        vinculo: { pedidoId: pedido.id, versao: pedido.versao, estadosValidos: ["completed"], cobrancaId: cobranca.id },
        cobrancaId: cobranca.id,
      });
    }

    /*
     * Cliente não concorda: abre ocorrência de divergência de valor, com
     * protocolo, e a cobrança não é emitida até a equipe decidir.
     */
    function contestar(ctx, pedido, fechamentoId, motivo = "divergencia_valor") {
      const vigente = financeiro.fechamentoVigente(fin(ctx), pedido.id);
      if (!vigente || vigente.id !== fechamentoId) {
        ze(ctx, "Esse valor foi atualizado. Confira a mensagem mais recente.");
        return;
      }
      const contestado = financeiro.contestarFechamento(fin(ctx), { fechamentoId, clienteId: pedido.clienteId, em: ctx.agora, motivo });
      if (!contestado.ok) {
        ze(ctx, frasePagamento(ctx, pedido) || "Esse valor não está mais aberto para contestação.");
        return;
      }
      const aberta = ocorrencias.abrir(ctx.s, {
        pedidoId: pedido.id, autorId: pedido.clienteId, autorPapel: "cliente", partes: [pedido.clienteId, contasDemo.contaIdDe(contasDemo.perfilDoProfissional(pedido.profissionalId))],
        motivo, acaoEsperada: "revisar_valor", bloqueios: { cobranca: true, repasse: true }, em: ctx.agora,
      });
      registrar(ctx, "valor_contestado", pedido, { papel: "cliente" });
      registrar(ctx, "ocorrencia_aberta", pedido, { papel: "cliente" });
      const item = pessoa(ctx, pedido.profissionalId);
      ze(ctx, `Certo, não cobro nada por enquanto. Registrei no pedido o protocolo ${aberta.ocorrencia.protocolo}. A equipe da ZeTech vai conferir com ${oNome(item)} e te responde por aqui.`);
      proMsg(ctx, item.id, `${capitalizar(nomeClienteDoPedido(ctx, pedido))} pediu para conferir o valor deste atendimento (protocolo ${aberta.ocorrencia.protocolo}). A equipe da ZeTech vai falar com você. O pagamento fica pausado até lá.`);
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
      if (!resultado.ok && ["expirada", "falhou", "cancelada"].includes(resultado.motivo)) {
        const nova = financeiro.criarCobranca(fin(ctx), {
          finalidade: "servico", objetoId: pedido.id, valor: cobranca.valor, pagadorId: pedido.clienteId, recebedorId: pedido.profissionalId,
          fechamentoId: cobranca.fechamentoId, em: ctx.agora, venceEm: ctx.agora + ctx.config.PRAZOS.COBRANCA_MIN * MINUTO,
        });
        if (nova.motivo === "politica_pendente") ze(ctx, POLITICA_PENDENTE);
        if (nova.ok) {
          registrar(ctx, "cobranca_criada", pedido, { origem: "automacao", valor: nova.cobranca.valor });
          mostrarCobranca(ctx, pedido, nova.cobranca, `Esse código de teste ${resultado.motivo === "expirada" ? "venceu" : "não vale mais"}. Gerei outro, com o mesmo valor: ${formatar(nova.cobranca.valor)}.`);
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
            registrar(ctx, "pagamento_confirmado", pedido, { origem: "provedor", valor: cobranca.valor });
            const fechamento = fin(ctx).fechamentos[cobranca.fechamentoId];
            naConversaDe(ctx, pedido, () => {
              ctx.s.atualId = pedido.id;
              ze(ctx, `Pagamento confirmado ✅\nRecibo de teste ${recibo(cobranca)} · ${formatar(cobranca.valor)} · SEM VALOR FINANCEIRO`);
              pedirAvaliacao(ctx, pedido, item);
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
      if (situacao.fechamento && situacao.fechamento.estado === "contestado") return "O valor deste atendimento está em análise com a equipe da ZeTech. Nada foi cobrado.";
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

    return { declarar, aprovar, contestar, pagar, eventoProvedor, frasePagamento, mostrarCobranca, retomar };
  }

  const pagamento = { criar, dadosPagamento, codigoDemo, recibo };
  SeuZe.conversaPagamento = pagamento;
  if (typeof module === "object" && module.exports) module.exports = pagamento;
})(globalThis);
