"use strict";

/*
 * Operação ZeTech (V5): terceira perspectiva, simples, com as filas que a
 * equipe precisa ver e as ações dela. Não é um ERP: são decisões
 * operacionais com autor e fundamento, sobre os mesmos registros e as mesmas
 * regras da conversa. Controles técnicos (relógio, simular, restaurar) ficam
 * no painel de controles, separados destas ações.
 *
 * Filas: cadastros de profissionais, ocorrências, divergências financeiras e
 * pedidos sem resposta no prazo. Indicadores: funil por pedidos distintos,
 * valores do mês (competência) e assinaturas Pro.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const financeiro = dep("financeiro", "../negocio/financeiro.js");
  const ocorrencias = dep("ocorrencias", "../negocio/ocorrencias.js");
  const eventos = dep("eventos", "../negocio/eventos.js");
  const assinaturas = dep("assinaturas", "../negocio/assinaturas.js");
  const avaliacoes = dep("avaliacoes", "../negocio/avaliacoes.js");

  const MINUTO = 60 * 1000;
  const formatar = (centavos) => financeiro.formatar(centavos);

  function criar(kit) {
    const { ze, proMsg, pessoa, pedidoPorId, naConversaDe, nomeDaConta, contas, atualizarLista, pag, clock } = kit;

    function registrar(ctx, tipo, pedido, extra = {}) {
      eventos.registrar(ctx.s, {
        ...extra, tipo, pedidoId: pedido ? pedido.id : null, papel: "operador", origem: "operador", categoria: pedido ? pedido.categoria : null,
        municipioId: pedido ? pedido.regiao : null, de: extra.de || null, para: extra.para || null, emReal: ctx.agoraReal, emDemo: ctx.agora, valor: extra.valor,
      });
    }

    function avisarEquipe(ctx, conversa, pedido, texto) {
      if (conversa === "cliente") naConversaDe(ctx, pedido, () => ze(ctx, `*Equipe ZeTech*\n${texto}`, { equipe: true }));
      else proMsg(ctx, pedido.profissionalId, `*Equipe ZeTech*\n${texto}`, { equipe: true });
    }

    function estado(ctx) {
      const fin = financeiro.garantir(ctx.s);
      const cadastros = Object.values(ctx.s.contas).filter((conta) => conta.profissional && !conta.profissional.catalogo)
        .map((conta) => ({
          contaId: conta.id, nome: conta.nome, situacao: conta.profissional.situacao,
          areas: conta.profissional.areas.map((id) => ctx.catalogo.categorias[id] ? ctx.catalogo.categorias[id].nome : id),
          especialidades: conta.profissional.especialidades.map((id) => ctx.catalogo.especialidades[id] || id),
          cidades: conta.profissional.regioes.map((id) => (ctx.catalogo.regioes[id] ? ctx.catalogo.regioes[id].nome : id)),
          dias: conta.profissional.dias.map((dia) => ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"][dia]).filter(Boolean),
          periodos: conta.profissional.periodos.map((id) => ctx.config.PERIODOS[id]?.nome).filter(Boolean),
          valorBase: conta.profissional.valorBase,
        }));
      const casos = Object.values(ctx.s.ocorrencias || {}).sort((a, b) => b.abertaEm - a.abertaEm).map((caso) => {
        const pedido = caso.pedidoId ? pedidoPorId(ctx, caso.pedidoId) : null;
        const fechamento = pedido ? financeiro.fechamentoVigente(fin, pedido.id) : null;
        const acordo = ctx.s.propostas?.[fechamento?.acordoId || pedido?.acordoId];
        const situacao = pedido && financeiro.situacaoDoPedido(fin, pedido.id);
        return {
          id: caso.id, protocolo: caso.protocolo, status: caso.status, motivo: caso.motivo, motivoTexto: ocorrencias.MOTIVOS[caso.motivo] || caso.motivo,
          pedidoId: caso.pedidoId, cliente: pedido ? nomeDaConta(ctx, pedido.clienteId) : null,
          profissional: pedido && pessoa(ctx, pedido.profissionalId) ? pessoa(ctx, pedido.profissionalId).nome : null,
          valor: fechamento ? formatar(fechamento.composicao.total) : null,
          fechamentoId: fechamento?.id, versaoCaso: caso.versao ?? 0, fase: caso.proximoPasso,
          motivoValor: ocorrencias.MOTIVOS_VALOR[caso.motivoValor], descricao: caso.descricaoTemporaria,
          acordo: fechamento?.acordado != null ? formatar(fechamento.acordado) : null,
          itensAcordados: fechamento?.composicaoAcordada ? financeiro.linhasComposicao(fechamento.composicaoAcordada)
            : acordo && financeiro.linhasComposicao(acordo.composicao || financeiro.comporOrcamento(acordo.maoDeObra, acordo.termos?.itens, acordo.vaga)),
          execucao: caso.motivo === "servico_incompleto" && caso.status !== "resolvida" ? "Cliente informou serviço incompleto"
            : pedido?.estado === "completed" ? "Confirmada pelo cliente" : fechamento ? "Término informado pelo prestador" : "Sem término informado",
          pagamento: situacao?.cobranca?.estado, repasse: situacao?.repasse?.estado, itens: fechamento?.composicao.itens,
          trataPagamento: situacao?.cobranca?.solicitadaEm != null || (pedido && Boolean(financeiro.pagamentoRegistrado(fin, pedido.id))),
          podeRetomarMediacao: fechamento?.estado === "contestado",
          revisoes: caso.motivo === "divergencia_valor" && financeiro.fechamentosDoPedido(fin, caso.pedidoId).map((f) => ({
            rev: f.rev, estado: f.estado, valor: formatar(f.composicao.total), linhas: financeiro.linhasComposicao(f.composicao),
            autor: f.autor, justificativa: ocorrencias.JUSTIFICATIVAS[f.justificativa], aceitePro: f.respostaProfissional?.aceitar, aceiteCliente: f.aprovadoEm != null,
            novasCondicoesAceitas: f.aceitouNovasCondicoes === true,
          })),
          historico: caso.motivo === "divergencia_valor" && caso.historico.filter((h) => ["reaberta", "manifestacao_operacao", "orientar_revisao", "solicitar_esclarecimentos", "encaminhar_financeiro", "retomar_mediacao"].includes(h.acao)).map((h) => ({
            acao: h.acao, autor: h.autor, motivo: ocorrencias.JUSTIFICATIVAS[h.fundamento] || ocorrencias.MOTIVOS_VALOR[h.fundamento],
          })),
          atrasado: ["prestador", "cliente", "aceite_prestador"].includes(caso.proximoPasso) && ctx.agora - caso.atualizadaEm >= ctx.config.PRAZOS.RESPOSTA_PEDIDO_MIN * MINUTO,
          lembrete: caso.lembretes?.includes(`${caso.proximoPasso}:${caso.revisaoId}`),
          bloqueios: caso.bloqueios, decisao: caso.decisao ? (ocorrencias.DECISOES[caso.decisao.codigo] || {}).titulo || caso.decisao.codigo : null,
          abertaEm: caso.abertaEm, devolucaoDecidida: caso.motivo === "devolucao" && !Object.values(fin.estornos).some((e) =>
            e.cobrancaId === financeiro.cobrancaVigente(fin, caso.pedidoId)?.id && e.estado === "em_analise"),
        };
      });
      const divergencias = Object.values(fin.divergencias).filter((item) => item.estado === "aberta").map((item) => ({
        id: item.id, tipo: item.tipo, pedidoId: item.objetoId, valor: Number.isInteger(item.valor) ? formatar(item.valor) : null, estadoCobranca: item.estadoCobranca,
        transacaoId: item.transacaoId, cobrancaId: item.cobrancaId,
        devolucao: Object.values(fin.estornos).find((e) => e.divergenciaId === item.id)?.estado || null,
      }));
      const prazo = ctx.config.PRAZOS.RESPOSTA_PEDIDO_MIN * MINUTO;
      const semResposta = ctx.s.pedidos.filter((pedido) => pedido.estado === "pending" && pedido.atualizadoEm && ctx.agora - pedido.atualizadoEm > prazo).map((pedido) => ({
        pedidoId: pedido.id, cliente: nomeDaConta(ctx, pedido.clienteId), profissional: pessoa(ctx, pedido.profissionalId) ? pessoa(ctx, pedido.profissionalId).nome : "",
        minutos: Math.round((ctx.agora - pedido.atualizadoEm) / MINUTO),
      }));
      for (const f of Object.values(fin.fechamentos)) {
        if (f.estado !== "declarado" || ctx.agora - f.declaradoEm < prazo || ocorrencias.financeiraDoPedido(ctx.s, f.pedidoId)) continue;
        const pedido = pedidoPorId(ctx, f.pedidoId);
        if (pedido) semResposta.push({ pedidoId: pedido.id, cliente: nomeDaConta(ctx, pedido.clienteId), profissional: pessoa(ctx, pedido.profissionalId)?.nome,
          fechamentoId: f.id, avisado: f.lembradoEm != null, minutos: Math.floor((ctx.agora - f.declaradoEm) / MINUTO) });
      }
      const mes = financeiro.competencia(ctx.agora);
      const totais = financeiro.resumo(fin, { mes });
      const data = new Date(ctx.agora);
      const inicio = new Date(data.getFullYear(), data.getMonth(), 1).getTime();
      const funil = eventos.funil(ctx.s, { inicio, observadoAte: ctx.agora });
      const pro = assinaturas.garantir(ctx.s);
      const coorte = pro.coortes?.[assinaturas.chaveCoorte(ctx.s.rodada, ctx.agora)];
      const plano = assinaturas.indicadores(pro, ctx.agora, coorte);
      const trilhas = ctx.s.pedidos.flatMap((pedido) => {
        const h = financeiro.preReservaDoPedido(fin, pedido.id);
        if (!h) return [];
        const { fechamento, repasse, estornos } = financeiro.situacaoDoPedido(fin, pedido.id);
        const tentativas = financeiro.cobrancasDe(fin, pedido.id).map((c) => ({ id: c.id, tipo: c.finalidade === "sinal" ? "Sinal" : "Saldo",
          valor: formatar(c.valor), estado: c.estado, transacaoId: c.transacaoId }));
        return [{ pedidoId: pedido.id, preReservaId: h.id, estado: h.estado, revisao: fechamento?.id || h.propostaId,
          protocolo: casos.find((caso) => caso.pedidoId === pedido.id)?.protocolo, tentativas,
          repasse: repasse && { id: repasse.id, estado: repasse.estado, valor: formatar(repasse.valor) },
          aguardaRegularizacao: fechamento?.estado === "aprovado" && financeiro.condicoesPendentes(fechamento),
          obrigacao: fechamento?.estado === "aprovado" && !financeiro.condicoesPendentes(fechamento)
            ? formatar(fechamento.composicao.liquido) : null,
          estornos: estornos.map((e) => ({ id: e.id, estado: e.estado, valor: formatar(e.valor), transacaoId: e.transacaoId })) }];
      });
      return {
        cadastros, casos, divergencias, semResposta, trilhas,
        devolucoes: Object.values(fin.estornos).filter((e) => e.ajusteId && ["aprovado", "falhou"].includes(e.estado)).map((e) => ({
          id: e.id, objetoId: fin.cobrancas[e.cobrancaId]?.objetoId, transacaoId: e.transacaoId, valor: formatar(e.valor), estado: e.estado,
        })),
        recuperacoes: Object.values(fin.repasses).flatMap((r) => {
          const l = fin.lancamentos.findLast((item) => item.repasseId === r.id && item.tipo === "recuperacao_pendente");
          return l ? [{ pedidoId: r.pedidoId, repasseId: r.id, valor: formatar(l.valor) }] : [];
        }),
        repassesFalhos: Object.values(fin.repasses).filter((r) => r.estado === "falhou" && !r.bloqueado),
        indicadores: {
          mes, funil, conversaoPro: plano.conversao, conversaoExpostos: plano.conversaoExpostos, assinaturasAtivas: plano.ativos, mrr: formatar(plano.mrrIndicativo),
          caixaProprio: formatar((totais.comissao_recebida || 0) + (totais.reversao_comissao_recebida || 0) + (totais.mensalidade_recebida || 0)
            + fin.lancamentos.filter((l) => l.tipo === "estorno_pagamento" && l.assinaturaId && l.competencia === mes).reduce((s, l) => s + l.valor, 0)),
          comissaoReconhecida: formatar((totais.comissao_reconhecida || 0) + (totais.reversao_comissao || 0)),
          recebido: formatar((totais.pagamento_recebido || 0) + (totais.sinal_recebido || 0)), devolvido: formatar(-(totais.estorno_pagamento || 0)),
          repassado: formatar(totais.repasse || 0), mensalidades: formatar(totais.mensalidade_recebida || 0),
        },
      };
    }

    // ---------- Ações ----------

    function agir(ctx, entrada) {
      switch (entrada.acao) {
        case "habilitar":
        case "pendencia":
        case "rejeitar":
        case "suspender":
        case "reativar":
          return situacaoProfissional(ctx, entrada);
        case "analisar":
          return analisar(ctx, entrada.ocorrenciaId);
        case "decidir":
          return decidir(ctx, entrada);
        case "propor_mediacao":
        case "orientar_revisao":
        case "solicitar_esclarecimentos":
        case "encaminhar_financeiro":
        case "retomar_mediacao":
        case "registrar_manifestacao": {
          const caso = ctx.s.ocorrencias?.[entrada.ocorrenciaId];
          const pedido = caso && pedidoPorId(ctx, caso.pedidoId);
          return caso?.motivo === "divergencia_valor" && pedido && pag().mediar(ctx, pedido, caso, entrada);
        }
        case "reenviar_repasse": {
          const fin = financeiro.garantir(ctx.s);
          const r = fin.repasses[entrada.repasseId];
          if (!r || r.estado !== "falhou" || r.bloqueado || !r.liberavelEm) return false;
          r.estado = "pendente";
          ctx.provedor.push({ tipo: "repasse", repasseId: r.id, valor: r.valor });
          registrar(ctx, "repasse_reenviado", pedidoPorId(ctx, r.pedidoId), { repasseId: r.id, valor: r.valor });
          return true;
        }
        case "conciliar":
          return conciliar(ctx, entrada.divergenciaId);
        case "reenviar_estorno": {
          const fin = financeiro.garantir(ctx.s);
          if (!financeiro.reenviarEstorno(fin, entrada.estornoId)) return false;
          ctx.provedor.push({ tipo: "estornar", estornoId: entrada.estornoId });
          return true;
        }
        case "avisar_sem_resposta":
          return avisarSemResposta(ctx, entrada.pedidoId, entrada.fechamentoId);
        default:
          return false;
      }
    }

    const SITUACAO = { habilitar: "aprovado", pendencia: "pendencia", rejeitar: "rejeitado", suspender: "suspenso", reativar: "aprovado" };
    const TEXTOS_SITUACAO = {
      aprovado: (nome) => `Oi, ${nome}! Conferimos seu cadastro e ele foi aprovado. A partir de agora você recebe pedidos compatíveis.`,
      pendencia: (nome) => `Oi, ${nome}! Falta um detalhe no seu cadastro: confira suas cidades e o valor de referência em Minha conta. A equipe vai conferir a atualização.`,
      rejeitado: (nome) => `Oi, ${nome}. Por enquanto não conseguimos aprovar seu cadastro. Se quiser, revise os dados em Minha conta e envie de novo.`,
      suspenso: (nome) => `Oi, ${nome}. Seu cadastro está pausado para revisão; você não recebe pedidos novos até lá. Os pedidos e pagamentos que já existem continuam.`,
    };

    function situacaoProfissional(ctx, { acao, contaId }) {
      const antes = ctx.s.contas[contaId];
      if (!antes || !antes.profissional) return false;
      const nova = SITUACAO[acao];
      ctx.s.contas = contas.mudarSituacao(ctx.s.contas, contaId, nova, { autor: "operador", motivo: ({ pendencia: "dados_incompletos", rejeitar: "cadastro_nao_aprovado", suspender: "cadastro_em_revisao", reativar: "cadastro_revisado" })[acao] || null, em: ctx.agora });
      const conta = ctx.s.contas[contaId];
      if (conta === antes) return false;
      if (nova === "aprovado" && !ctx.s.agenda.ajustes[conta.profissional.id]) {
        ctx.s.agenda.ajustes[conta.profissional.id] = { dias: [...conta.profissional.dias], periodos: [...conta.profissional.periodos], inativo: false };
      }
      atualizarLista(ctx);
      if (nova === "suspenso") {
        for (const pedido of ctx.s.pedidos.filter((p) => p.profissionalId === conta.profissional.id && ["pending", "countered", "accepted", "reserved"].includes(p.estado))) {
          const { ocorrencia } = ocorrencias.abrir(ctx.s, { pedidoId: pedido.id, autorId: "operador", autorPapel: "operador", partes: [pedido.clienteId, contaId], motivo: "revisao_cadastro", em: ctx.agora });
          avisarEquipe(ctx, "cliente", pedido, `Estamos revisando o cadastro do profissional do pedido ${pedido.id}. A equipe acompanha o atendimento pelo protocolo ${ocorrencia.protocolo}.`);
          avisarEquipe(ctx, "profissional", pedido, `A equipe acompanha o pedido ${pedido.id} pelo protocolo ${ocorrencia.protocolo}.`);
        }
      }
      registrar(ctx, "habilitacao", null, { contaId, de: antes.profissional.situacao, para: nova });
      proMsg(ctx, conta.profissional.id, `*Equipe ZeTech*\n${TEXTOS_SITUACAO[nova](nomeDaConta(ctx, contaId).split(" ")[0])}`, { equipe: true });
      return true;
    }

    function analisar(ctx, ocorrenciaId) {
      const caso = ctx.s.ocorrencias && ctx.s.ocorrencias[ocorrenciaId];
      if (!caso || caso.status !== "aberta") return false;
      if (caso.motivo === "divergencia_valor" && caso.proximoPasso === "prestador") return false;
      ocorrencias.transicionar(ctx.s, { ocorrenciaId, status: "em_analise", autor: "operador", em: ctx.agora, proximoPasso: "falar_com_partes" });
      if (caso.motivo === "divergencia_valor") caso.proximoPasso = "operacao";
      const pedido = caso.pedidoId ? pedidoPorId(ctx, caso.pedidoId) : null;
      if (pedido) {
        const item = pessoa(ctx, pedido.profissionalId);
        // Só diz que o repasse está pausado quando o bloqueio existe de fato.
        const pausa = caso.bloqueios.cobranca ? " A cobrança deste pedido está pausada." : caso.bloqueios.repasse ? " O repasse deste pedido está pausado." : "";
        avisarEquipe(ctx, "cliente", pedido, `Estou conferindo o caso ${caso.protocolo} com ${item ? kit.oNome(item) : "o profissional"}.${pausa}`);
        avisarEquipe(ctx, "profissional", pedido, `Estou conferindo o caso ${caso.protocolo}, do pedido de ${nomeDaConta(ctx, pedido.clienteId).split(" ")[0]}.${pausa}`);
      }
      return true;
    }

    function decidir(ctx, { ocorrenciaId, decisao }) {
      const caso = ctx.s.ocorrencias && ctx.s.ocorrencias[ocorrenciaId];
      if (!caso || caso.status === "resolvida" || !ocorrencias.DECISOES[decisao]) return false;
      if (caso.motivo === "divergencia_valor" || ["valor_corrigido", "valor_mantido", "valor_aceito"].includes(decisao)) return false;
      const pedido = caso.pedidoId ? pedidoPorId(ctx, caso.pedidoId) : null;
      const fin = financeiro.garantir(ctx.s);
      if (caso.motivo === "contestacao_avaliacao") {
        if (!["nota_confirmada", "nota_pedido_incorreto"].includes(decisao) || !pedido) return false;
        const nota = avaliacoes.doPedido(ctx.s, pedido.id);
        if (!nota) return false;
        if (nota.situacao !== "em_moderacao") {
          // Um titular pode reabrir o protocolo depois de uma primeira decisão.
          if (!caso.decisao) return false;
          nota.situacao = "em_moderacao";
        }
        avaliacoes.moderar(ctx.s, { avaliacaoId: nota.id, manter: decisao === "nota_confirmada", autor: "operador", fundamento: decisao, em: ctx.agora });
      } else if (["nota_confirmada", "nota_pedido_incorreto"].includes(decisao)) return false;
      if (caso.motivo === "devolucao") {
        const cobranca = pedido && financeiro.cobrancaVigente(fin, pedido.id);
        const estorno = Object.values(fin.estornos).find((item) => item.cobrancaId === cobranca?.id && item.estado === "em_analise");
        if (!estorno && (!caso.decisao || decisao !== "contato_realizado")) return false;
        if (estorno && !["estorno_integral", "sem_procedencia"].includes(decisao)) return false;
        const aprovado = decisao === "estorno_integral";
        if (estorno) financeiro.decidirEstorno(fin, { estornoId: estorno.id, aprovado, autor: "operador", fundamento: decisao, em: ctx.agora });
        if (aprovado) {
          registrar(ctx, "estorno_solicitado", pedido, { valor: estorno.valor, cobrancaId: cobranca.id, obrigacaoId: cobranca.obrigacaoId,
            transacaoId: cobranca.transacaoId, estornoId: estorno.id, protocolo: caso.protocolo });
          ctx.provedor.push({ tipo: "estornar", estornoId: estorno.id });
        }
      } else if (decisao === "estorno_integral") return false;
      ocorrencias.transicionar(ctx.s, { ocorrenciaId, status: "resolvida", autor: "operador", em: ctx.agora, decisao, fundamento: decisao });
      registrar(ctx, "ocorrencia_resolvida", pedido, { para: decisao, protocolo: caso.protocolo, motivo: caso.motivo });
      const textos = ocorrencias.DECISOES[decisao];
      if (pedido) {
        avisarEquipe(ctx, "cliente", pedido, `Caso ${caso.protocolo}: ${textos.cliente}`);
        avisarEquipe(ctx, "profissional", pedido, `Caso ${caso.protocolo}: ${textos.profissional}`);
        if (["servico_incompleto", "devolucao"].includes(caso.motivo)) pag().sincronizarBloqueios(ctx, pedido);
        if (caso.motivo === "servico_incompleto") naConversaDe(ctx, pedido, () => pag().retomar(ctx, pedido));
      }
      return true;
    }

    function conciliar(ctx, divergenciaId) {
      const fin = financeiro.garantir(ctx.s);
      const item = fin.divergencias[divergenciaId];
      if (!item || item.estado !== "aberta") return false;
      const pedido = item.objetoId && pedidoPorId(ctx, item.objetoId);
      if (item.tipo === "confirmacao_inesperada" && item.transacaoId) {
        const estorno = financeiro.devolverIndevido(fin, { divergenciaId, autor: "operador", em: ctx.agora });
        if (!estorno) return false;
        ctx.provedor.push({ tipo: "estornar", estornoId: estorno.id });
        registrar(ctx, "estorno_solicitado", pedido, { valor: estorno.valor, estornoId: estorno.id, cobrancaId: estorno.cobrancaId, transacaoId: estorno.transacaoId, ajusteId: estorno.ajusteId });
        return true;
      }
      item.estado = "resolvida";
      registrar(ctx, "operacao_fim", pedido, { para: "conciliada" });
      if (pedido && item.tipo === "confirmacao_inesperada") naConversaDe(ctx, pedido, () => pag().retomar(ctx, pedido));
      return true;
    }

    function avisarSemResposta(ctx, pedidoId, fechamentoId) {
      const pedido = pedidoPorId(ctx, pedidoId);
      if (fechamentoId && pedido) {
        const f = financeiro.fechamentoVigente(financeiro.garantir(ctx.s), pedido.id);
        if (!f || f.id !== fechamentoId || f.estado !== "declarado" || f.lembradoEm != null || ocorrencias.financeiraDoPedido(ctx.s, pedido.id)) return false;
        f.lembradoEm = ctx.agora;
        avisarEquipe(ctx, "cliente", pedido, "O profissional enviou o valor do atendimento. Você pode conferir ou pedir ajuda à equipe antes de aprovar.");
        naConversaDe(ctx, pedido, () => pag().retomar(ctx, pedido));
        registrar(ctx, "lembrete_fechamento", pedido);
        return true;
      }
      if (!pedido || pedido.estado !== "pending") return false;
      const item = pessoa(ctx, pedido.profissionalId);
      avisarEquipe(ctx, "cliente", pedido, `${item ? kit.capitalizar(kit.oNome(item)) : "O profissional"} ainda não respondeu. Se quiser, posso procurar outra pessoa: é só escrever "ver outras opções".`);
      registrar(ctx, "operacao_fim", pedido, { para: "cliente_avisado" });
      return true;
    }

    return { estado, agir };
  }

  const operacao = { criar };
  SeuZe.conversaOperacao = operacao;
  if (typeof module === "object" && module.exports) module.exports = operacao;
})(globalThis);
