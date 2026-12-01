"use strict";

/*
 * Motor financeiro da V5 (seção "Financeiro e Pro" da especificação).
 * Funções sobre o estado financeiro da rodada (sessao.financeiro), sem DOM e
 * sem relógio próprio: todo instante chega por parâmetro (relógio demonstrativo).
 *
 * Valores em centavos inteiros. A demonstração cobra 15% apenas no cenário
 * de mão de obra. Composições com outras rubricas são guardadas para conferência
 * enquanto a política D1 está pendente.
 * Custos de processamento, suporte e incidentes do Business Plan são premissas
 * da ZeTech e nunca são descontados do profissional.
 *
 * Nenhuma função aqui confirma pagamento por declaração de alguém: só um evento
 * do provedor simulado (eventoProvedor) muda cobrança, liquidação, repasse e estorno.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});

  const PERCENTUAL_COMISSAO = 15;
  const RUBRICAS = Object.freeze(["maoDeObra", "deslocamento", "adicionais", "materiais", "desconto"]);
  const NOMES_RUBRICAS = Object.freeze({ maoDeObra: "Mão de obra", deslocamento: "Deslocamento", adicionais: "Adicionais", materiais: "Materiais", desconto: "Desconto" });

  function vazio() {
    return { seq: 0, fechamentos: {}, cobrancas: {}, lancamentos: [], repasses: {}, estornos: {}, divergencias: {}, eventosProcessados: [] };
  }

  function garantir(sessao) {
    if (!sessao.financeiro) sessao.financeiro = vazio();
    return sessao.financeiro;
  }

  function novoId(fin, prefixo) {
    fin.seq += 1;
    return `${prefixo}${String(fin.seq).padStart(4, "0")}`;
  }

  // Meio centavo para cima, para valores positivos (uma vez por obrigação).
  function percentual(centavos, pct) {
    return Math.floor((centavos * pct + 50) / 100);
  }

  function formatar(centavos) {
    const negativo = centavos < 0;
    const absoluto = Math.abs(Math.round(centavos));
    const reais = Math.floor(absoluto / 100);
    const resto = absoluto % 100;
    const inteiro = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return `${negativo ? "−" : ""}R$ ${inteiro}${resto ? `,${String(resto).padStart(2, "0")}` : ""}`;
  }

  function competencia(instante) {
    const data = new Date(instante);
    return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}`;
  }

  /*
   * Composição do valor (D1). itens: { maoDeObra, deslocamento, adicionais,
   * materiais, desconto } em centavos inteiros não negativos.
   */
  function compor(entrada = {}) {
    const itens = {};
    for (const rubrica of RUBRICAS) {
      const valor = entrada[rubrica] ?? 0;
      if (!Number.isInteger(valor) || valor < 0) throw new Error(`rubrica inválida: ${rubrica}`);
      itens[rubrica] = valor;
    }
    const servico = itens.maoDeObra + itens.deslocamento + itens.adicionais;
    if (itens.desconto > servico) throw new Error("desconto maior que o serviço");
    const base = servico - itens.desconto;
    const total = base + itens.materiais;
    const comissao = percentual(base, PERCENTUAL_COMISSAO);
    return { itens, base, total, comissao, liquido: total - comissao, reembolso: itens.materiais };
  }

  function politicaPendente(composicao) {
    return RUBRICAS.some((rubrica) => rubrica !== "maoDeObra" && composicao.itens[rubrica] > 0);
  }

  // Linhas da composição para mostrar (só as rubricas com valor).
  function linhasComposicao(composicao) {
    const linhas = [];
    for (const rubrica of RUBRICAS) {
      const valor = composicao.itens[rubrica];
      if (valor) linhas.push({ rubrica, nome: NOMES_RUBRICAS[rubrica], valor: rubrica === "desconto" ? -valor : valor });
    }
    return linhas;
  }

  function lancar(fin, dados) {
    const lancamento = { id: novoId(fin, "L"), reverteId: null, ...dados };
    fin.lancamentos.push(lancamento);
    return lancamento;
  }

  // ---------- Fechamento (conclusão física e aprovação do valor) ----------

  function fechamentosDoPedido(fin, pedidoId) {
    return Object.values(fin.fechamentos).filter((item) => item.pedidoId === pedidoId).sort((a, b) => a.rev - b.rev);
  }

  function fechamentoVigente(fin, pedidoId) {
    const lista = fechamentosDoPedido(fin, pedidoId).filter((item) => !["substituido", "proposta", "recusada"].includes(item.estado));
    return lista[lista.length - 1] || null;
  }

  function declararFechamento(fin, { pedidoId, profissionalId, clienteId, autorId, itens, acordado, acordoId, em }) {
    const atual = fechamentoVigente(fin, pedidoId);
    if (atual) return { ok: false, motivo: "ja_declarado", fechamento: atual };
    const fechamento = {
      id: novoId(fin, "F"), pedidoId, profissionalId, clienteId, rev: 1, composicao: compor(itens), acordado: acordado ?? null, acordoId: acordoId ?? null,
      estado: "declarado", declaradoEm: em, conclusaoEm: em, aprovadoEm: null, contestadoEm: null, autor: "profissional", autorId,
    };
    fin.fechamentos[fechamento.id] = fechamento;
    return { ok: true, fechamento };
  }

  function revisarFechamento(fin, { fechamentoId, profissionalId, autorId, itens, justificativa, em, mediada = false }) {
    const anterior = fin.fechamentos[fechamentoId];
    if (!anterior || fechamentoVigente(fin, anterior.pedidoId)?.id !== fechamentoId || anterior.estado !== "contestado"
        || (!mediada && anterior.profissionalId !== profissionalId)) return { ok: false };
    const revisoes = fechamentosDoPedido(fin, anterior.pedidoId);
    if (revisoes.some((item) => item.estado === "proposta")) return { ok: false };
    const { pedidoId, clienteId, acordado, acordoId } = anterior;
    const fechamento = {
      id: novoId(fin, "F"), pedidoId, profissionalId: anterior.profissionalId, clienteId, acordado, acordoId,
      rev: revisoes.at(-1).rev + 1, anteriorId: anterior.id, composicao: compor(itens), justificativa,
      estado: mediada ? "proposta" : "declarado", declaradoEm: em, conclusaoEm: anterior.conclusaoEm ?? revisoes[0].declaradoEm,
      autor: mediada ? "operador" : "profissional", autorId, aprovadoEm: null, contestadoEm: null,
    };
    if (!mediada) anterior.estado = "substituido";
    fin.fechamentos[fechamento.id] = fechamento;
    return { ok: true, fechamento };
  }

  function responderPropostaMediada(fin, { fechamentoId, profissionalId, autorId, aceitar, em }) {
    const proposta = fin.fechamentos[fechamentoId];
    if (!proposta || proposta.estado !== "proposta" || proposta.profissionalId !== profissionalId) return { ok: false };
    const anterior = fechamentoVigente(fin, proposta.pedidoId);
    if (anterior?.id !== proposta.anteriorId || anterior.estado !== "contestado") return { ok: false };
    proposta.respostaProfissional = { autorId, aceitar, em };
    proposta.estado = aceitar ? "declarado" : "recusada";
    if (aceitar) anterior.estado = "substituido";
    return { ok: true, fechamento: proposta };
  }

  /*
   * Cliente aprova a revisão (nunca por silêncio). Registra o direito de comissão
   * uma vez, com competência fixa na data da aprovação, e a obrigação ao profissional.
   */
  function aprovarFechamento(fin, { fechamentoId, clienteId, em, aceiteComercial = false }) {
    const fechamento = fin.fechamentos[fechamentoId];
    if (!fechamento) return { ok: false, motivo: "inexistente" };
    if (fechamento.clienteId !== clienteId) return { ok: false, motivo: "sem_permissao" };
    if (fechamentoVigente(fin, fechamento.pedidoId)?.id !== fechamentoId) return { ok: false, motivo: "revisao_antiga" };
    if (fechamento.estado === "aprovado") return { ok: true, fechamento, repetido: true };
    if (fechamento.estado !== "declarado") return { ok: false, motivo: fechamento.estado };
    const politicaBloqueada = politicaPendente(fechamento.composicao) || fechamento.composicao.total <= 0;
    if (politicaBloqueada && !aceiteComercial) {
      return { ok: false, motivo: "politica_pendente", fechamento };
    }
    fechamento.estado = "aprovado";
    fechamento.aprovadoEm = em;
    fechamento.aprovadoPor = clienteId;
    return { ok: true, fechamento, politicaBloqueada, ...reconhecerObrigacao(fin, fechamento, em) };
  }

  function reconhecerObrigacao(fin, fechamento, em) {
    const fechamentoId = fechamento.id;
    if (pagamentoRegistrado(fin, fechamento.pedidoId)) return {};
    const anteriores = fin.lancamentos.filter((item) => item.pedidoId === fechamento.pedidoId && !item.revertido
      && ["comissao_reconhecida", "obrigacao_profissional"].includes(item.tipo));
    const origem = fin.fechamentos[anteriores[0]?.fechamentoId];
    if (origem && RUBRICAS.every((r) => origem.composicao.itens[r] === fechamento.composicao.itens[r])) {
      fechamento.obrigacaoFechamentoId = origem.id;
      return {};
    }
    const mes = competencia(em);
    for (const item of anteriores) {
      item.revertido = true;
      lancar(fin, { tipo: item.tipo === "comissao_reconhecida" ? "reversao_comissao" : "reversao_obrigacao",
        valor: -item.valor, competencia: mes, data: em, pedidoId: fechamento.pedidoId, fechamentoId, reverteId: item.id, contaId: item.contaId });
    }
    if (politicaPendente(fechamento.composicao) || fechamento.composicao.total <= 0) return {};
    lancar(fin, { tipo: "comissao_reconhecida", valor: fechamento.composicao.comissao, competencia: mes, data: em, pedidoId: fechamento.pedidoId, fechamentoId, contaId: null });
    lancar(fin, { tipo: "obrigacao_profissional", valor: fechamento.composicao.liquido, competencia: mes, data: em, pedidoId: fechamento.pedidoId, fechamentoId, contaId: fechamento.profissionalId });
    return { comissaoReconhecida: true };
  }

  function contestarFechamento(fin, { fechamentoId, clienteId, em, motivo }) {
    const fechamento = fin.fechamentos[fechamentoId];
    if (!fechamento) return { ok: false, motivo: "inexistente" };
    if (fechamento.clienteId !== clienteId) return { ok: false, motivo: "sem_permissao" };
    if (fechamentoVigente(fin, fechamento.pedidoId)?.id !== fechamentoId || !["declarado", "aprovado"].includes(fechamento.estado)) return { ok: false, motivo: fechamento.estado };
    fechamento.estado = "contestado";
    fechamento.contestadoEm = em;
    fechamento.motivoContestacao = motivo || null;
    return { ok: true, fechamento };
  }

  // ---------- Cobrança ----------

  function cobrancasDe(fin, objetoId) {
    return Object.values(fin.cobrancas).filter((item) => item.objetoId === objetoId).sort((a, b) => a.tentativa - b.tentativa);
  }

  function cobrancaVigente(fin, objetoId) {
    const lista = cobrancasDe(fin, objetoId);
    return lista[lista.length - 1] || null;
  }

  function pagamentoRegistrado(fin, pedidoId) {
    return cobrancasDe(fin, pedidoId).find((c) => ["confirmada", "liquidada", "estornada"].includes(c.estado)) || null;
  }

  function impedimentoCobranca(fin, pedidoId) {
    if (fin.bloqueiosPedido?.[pedidoId]) return "em_analise";
    if (Object.values(fin.divergencias).some((d) => d.objetoId === pedidoId && d.estado === "aberta" && d.tipo === "confirmacao_inesperada")) return "conciliacao";
    return null;
  }

  function bloquearCobranca(fin, pedidoId, bloquear, em) {
    fin.bloqueiosPedido ||= {};
    if (!bloquear) {
      delete fin.bloqueiosPedido[pedidoId];
      return;
    }
    fin.bloqueiosPedido[pedidoId] = true;
    const cobranca = cobrancaVigente(fin, pedidoId);
    if (cobranca?.estado !== "pendente") return;
    if (cobranca.solicitadaEm == null) cancelarCobranca(fin, cobranca.id);
    else cobranca.invalidadaEm ??= em;
  }

  /*
   * Uma cobrança ativa por obrigação. Se já existir uma pendente ou paga, devolve a
   * mesma. Nova tentativa só depois de expirada, falha ou cancelada (outro ID).
   */
  function criarCobranca(fin, { finalidade, objetoId, valor, pagadorId, recebedorId = null, fechamentoId = null, em, venceEm }) {
    if (!["servico", "assinatura"].includes(finalidade)) throw new Error("finalidade inválida");
    if (!Number.isInteger(valor) || valor <= 0) throw new Error("valor inválido");
    const atual = cobrancaVigente(fin, objetoId);
    const fechamento = fin.fechamentos[fechamentoId];
    const impedimento = finalidade === "servico" && impedimentoCobranca(fin, objetoId);
    if (impedimento) return { ok: false, motivo: impedimento };
    if (atual && atual.estado === "estornada") return { ok: false, motivo: "estornada" };
    if (finalidade === "servico" && (!fechamento || fechamento.estado !== "aprovado" || fechamento.pedidoId !== objetoId
      || fechamentoVigente(fin, objetoId)?.id !== fechamentoId || fechamento.clienteId !== pagadorId || fechamento.composicao.total !== valor)) {
      return { ok: false, motivo: "fechamento_invalido" };
    }
    if (fechamento && politicaPendente(fechamento.composicao)) return { ok: false, motivo: "politica_pendente" };
    if (atual?.estado === "pendente") {
      if (em >= atual.venceEm) atual.estado = "expirada";
      else if (atual.invalidadaEm != null) return { ok: false, motivo: "conciliacao" };
    }
    if (atual && ["pendente", "confirmada", "liquidada"].includes(atual.estado)) {
      if (atual.fechamentoId !== fechamentoId) return { ok: false, motivo: "cobranca_anterior" };
      return { ok: true, cobranca: atual, existente: true };
    }
    const cobranca = {
      id: novoId(fin, "C"), finalidade, objetoId, fechamentoId, valor, pagadorId, recebedorId, tentativa: atual ? atual.tentativa + 1 : 1,
      estado: "pendente", criadaEm: em, venceEm, confirmadaEm: null, liquidadaEm: null, eventoProvedorId: null, solicitadaEm: null,
    };
    fin.cobrancas[cobranca.id] = cobranca;
    return { ok: true, cobranca };
  }

  // Cliente toca em "Pagar no teste": só registra o pedido ao provedor; não confirma nada.
  function solicitarPagamento(fin, { cobrancaId, pagadorId, em }) {
    const cobranca = fin.cobrancas[cobrancaId];
    if (!cobranca) return { ok: false, motivo: "inexistente" };
    if (cobranca.pagadorId !== pagadorId) return { ok: false, motivo: "sem_permissao" };
    if (cobranca.finalidade === "servico" && (impedimentoCobranca(fin, cobranca.objetoId) || cobranca.invalidadaEm != null)) return { ok: false, motivo: "em_analise" };
    if (cobranca.estado !== "pendente") return { ok: false, motivo: cobranca.estado, cobranca };
    if (em >= cobranca.venceEm) {
      cobranca.estado = "expirada";
      return { ok: false, motivo: "expirada", cobranca };
    }
    if (cobranca.solicitadaEm) return { ok: true, cobranca, repetido: true };
    cobranca.solicitadaEm = em;
    return { ok: true, cobranca };
  }

  function expirarCobrancas(fin, em) {
    const expiradas = [];
    for (const cobranca of Object.values(fin.cobrancas)) {
      if (cobranca.estado === "pendente" && em >= cobranca.venceEm) {
        cobranca.estado = "expirada";
        expiradas.push(cobranca);
      }
    }
    return expiradas;
  }

  function cancelarCobranca(fin, cobrancaId) {
    const cobranca = fin.cobrancas[cobrancaId];
    if (!cobranca || cobranca.estado !== "pendente") return { ok: false };
    cobranca.estado = "cancelada";
    return { ok: true, cobranca };
  }

  // ---------- Repasse ----------

  function repasseDoPedido(fin, pedidoId) {
    return Object.values(fin.repasses).find((item) => item.pedidoId === pedidoId) || null;
  }

  function bloquearRepasse(fin, pedidoId, bloqueado, motivo = null) {
    const repasse = repasseDoPedido(fin, pedidoId);
    if (!repasse || ["confirmado", "cancelado"].includes(repasse.estado)) return { ok: false, repasse };
    repasse.bloqueado = bloqueado;
    repasse.motivoBloqueio = bloqueado ? motivo : null;
    if (bloqueado && repasse.estado === "pendente") repasse.estado = "bloqueado";
    if (!bloqueado && repasse.estado === "bloqueado") repasse.estado = repasse.liberavelEm ? "pendente" : "aguardando_liquidacao";
    return { ok: true, repasse };
  }

  // ---------- Eventos do provedor simulado ----------

  function divergencia(fin, dados) {
    const item = { id: novoId(fin, "D"), estado: "aberta", ...dados };
    fin.divergencias[item.id] = item;
    return item;
  }

  /*
   * Aplica um evento do provedor simulado. Idempotente pelo id do evento.
   * Devolve { ok, efeitos: [...] } para a conversa avisar as partes.
   */
  function eventoProvedor(fin, evento) {
    if (!evento || !evento.id) return { ok: false, motivo: "sem_id", efeitos: [] };
    if (fin.eventosProcessados.includes(evento.id)) return { ok: true, repetido: true, efeitos: [] };
    fin.eventosProcessados.push(evento.id);
    const efeitos = [];
    const em = evento.em;
    switch (evento.tipo) {
      case "pagamento_confirmado": {
        const cobranca = fin.cobrancas[evento.cobrancaId];
        if (!cobranca) return { ok: false, motivo: "cobranca_inexistente", efeitos };
        if (cobranca.estado === "pendente" && em >= cobranca.venceEm) cobranca.estado = "expirada";
        const assinaturaSemPedido = cobranca.finalidade === "assinatura" && cobranca.solicitadaEm == null;
        if (cobranca.estado !== "pendente" || cobranca.invalidadaEm != null || evento.valor !== cobranca.valor || assinaturaSemPedido) {
          // Confirmação inesperada, atrasada, de valor diferente ou após cancelamento: vai à conciliação.
          const item = divergencia(fin, { tipo: "confirmacao_inesperada", cobrancaId: cobranca.id, objetoId: cobranca.objetoId, valor: evento.valor, estadoCobranca: cobranca.estado, eventoId: evento.id, em });
          if (cobranca.invalidadaEm != null && cobranca.estado === "pendente") cobranca.estado = "expirada";
          efeitos.push({ tipo: "divergencia", divergencia: item, cobranca });
          return { ok: true, efeitos };
        }
        cobranca.estado = "confirmada";
        cobranca.confirmadaEm = em;
        cobranca.eventoProvedorId = evento.id;
        lancar(fin, { tipo: cobranca.finalidade === "servico" ? "pagamento_recebido" : "mensalidade_recebida", valor: cobranca.valor, competencia: competencia(em), data: em, pedidoId: cobranca.finalidade === "servico" ? cobranca.objetoId : null, assinaturaId: cobranca.finalidade === "assinatura" ? cobranca.objetoId : null, cobrancaId: cobranca.id, contaId: cobranca.pagadorId });
        if (cobranca.finalidade === "servico") {
          const fechamento = fin.fechamentos[cobranca.fechamentoId];
          if (!repasseDoPedido(fin, cobranca.objetoId)) {
            const repasse = {
              id: novoId(fin, "R"), pedidoId: cobranca.objetoId, cobrancaId: cobranca.id, profissionalId: cobranca.recebedorId,
              valor: fechamento ? fechamento.composicao.liquido : cobranca.valor, estado: "aguardando_liquidacao", bloqueado: false, motivoBloqueio: null,
              liberavelEm: null, confirmadoEm: null, tentativas: 0,
            };
            fin.repasses[repasse.id] = repasse;
          }
        }
        efeitos.push({ tipo: "pagamento_confirmado", cobranca });
        return { ok: true, efeitos };
      }
      case "pagamento_falhou": {
        const cobranca = fin.cobrancas[evento.cobrancaId];
        if (!cobranca || cobranca.estado !== "pendente") return { ok: true, efeitos };
        cobranca.estado = "falhou";
        efeitos.push({ tipo: "pagamento_falhou", cobranca });
        return { ok: true, efeitos };
      }
      case "liquidado": {
        const cobranca = fin.cobrancas[evento.cobrancaId];
        if (!cobranca || cobranca.estado !== "confirmada") return { ok: true, efeitos };
        cobranca.estado = "liquidada";
        cobranca.liquidadaEm = em;
        if (cobranca.finalidade === "servico") {
          const fechamento = fin.fechamentos[cobranca.fechamentoId];
          const comissao = fechamento ? fechamento.composicao.comissao : 0;
          lancar(fin, { tipo: "comissao_recebida", valor: comissao, competencia: competencia(em), data: em, pedidoId: cobranca.objetoId, cobrancaId: cobranca.id, contaId: null });
          const repasse = repasseDoPedido(fin, cobranca.objetoId);
          if (repasse) {
            repasse.liberavelEm = em;
            repasse.estado = repasse.bloqueado ? "bloqueado" : "pendente";
          }
          efeitos.push({ tipo: "liquidado", cobranca, repasse });
        } else {
          efeitos.push({ tipo: "liquidado", cobranca });
        }
        return { ok: true, efeitos };
      }
      case "repasse_confirmado": {
        const repasse = fin.repasses[evento.repasseId];
        if (!repasse || repasse.estado !== "pendente" || repasse.bloqueado) return { ok: true, efeitos };
        if (evento.valor != null && evento.valor !== repasse.valor) {
          const item = divergencia(fin, { tipo: "valor_repasse", repasseId: repasse.id, objetoId: repasse.pedidoId, eventoId: evento.id, valor: evento.valor, em });
          efeitos.push({ tipo: "divergencia", divergencia: item, repasse });
          return { ok: true, efeitos };
        }
        repasse.estado = "confirmado";
        repasse.confirmadoEm = em;
        lancar(fin, { tipo: "repasse", valor: repasse.valor, competencia: competencia(em), data: em, pedidoId: repasse.pedidoId, repasseId: repasse.id, contaId: repasse.profissionalId });
        efeitos.push({ tipo: "repasse_confirmado", repasse });
        return { ok: true, efeitos };
      }
      case "repasse_falhou": {
        const repasse = fin.repasses[evento.repasseId];
        if (!repasse || repasse.estado !== "pendente") return { ok: true, efeitos };
        repasse.tentativas += 1;
        repasse.estado = "falhou";
        efeitos.push({ tipo: "repasse_falhou", repasse });
        return { ok: true, efeitos };
      }
      case "estorno_confirmado": {
        const estorno = fin.estornos[evento.estornoId];
        if (!estorno || estorno.estado !== "aprovado") return { ok: true, efeitos };
        const cobranca = fin.cobrancas[estorno.cobrancaId];
        estorno.estado = "estornado";
        estorno.estornadoEm = em;
        const repasse = cobranca ? repasseDoPedido(fin, cobranca.objetoId) : null;
        const reverter = (tipo, valor, reverteTipo) => {
          const original = fin.lancamentos.find((item) => item.tipo === reverteTipo && item.cobrancaId === cobranca.id && !item.revertido)
            || fin.lancamentos.find((item) => item.tipo === reverteTipo && item.pedidoId === cobranca.objetoId && !item.revertido);
          if (original) original.revertido = true;
          lancar(fin, { tipo, valor: -valor, competencia: competencia(em), data: em, pedidoId: cobranca.objetoId, cobrancaId: cobranca.id, reverteId: original ? original.id : null, contaId: original ? original.contaId : null });
        };
        if (repasse && repasse.estado === "confirmado") {
          // Após o repasse: a devolução ao cliente vira caso de recuperação manual; nada é debitado do profissional.
          const item = divergencia(fin, { tipo: "estorno_pos_repasse", cobrancaId: cobranca.id, objetoId: cobranca.objetoId, valor: estorno.valor, repasseId: repasse.id, em });
          reverter("estorno_pagamento", estorno.valor, "pagamento_recebido");
          cobranca.estado = "estornada";
          efeitos.push({ tipo: "estorno_pos_repasse", estorno, divergencia: item, cobranca });
          return { ok: true, efeitos };
        }
        if (repasse && repasse.estado !== "cancelado") {
          repasse.estado = "cancelado";
          repasse.canceladoEm = em;
        }
        reverter("estorno_pagamento", estorno.valor, "pagamento_recebido");
        const fechamento = cobranca && fin.fechamentos[cobranca.fechamentoId];
        if (fechamento) {
          reverter("reversao_comissao", fechamento.composicao.comissao, "comissao_reconhecida");
          reverter("reversao_obrigacao", fechamento.composicao.liquido, "obrigacao_profissional");
          if (cobranca.liquidadaEm) reverter("reversao_comissao_recebida", fechamento.composicao.comissao, "comissao_recebida");
        }
        cobranca.estado = "estornada";
        efeitos.push({ tipo: "estornado", estorno, cobranca });
        return { ok: true, efeitos };
      }
      default:
        return { ok: false, motivo: "tipo_desconhecido", efeitos };
    }
  }

  // ---------- Estorno (D3) ----------

  function solicitarEstorno(fin, { cobrancaId, solicitanteId, motivo, em }) {
    const cobranca = fin.cobrancas[cobrancaId];
    if (!cobranca || !["confirmada", "liquidada"].includes(cobranca.estado)) return { ok: false, motivo: "sem_pagamento" };
    const existente = Object.values(fin.estornos).find((item) => item.cobrancaId === cobrancaId && !["indeferido"].includes(item.estado));
    if (existente) return { ok: true, estorno: existente, existente: true };
    const estorno = { id: novoId(fin, "E"), cobrancaId, valor: cobranca.valor, solicitanteId, motivo: motivo || null, estado: "em_analise", solicitadoEm: em, decididoEm: null, decisao: null };
    fin.estornos[estorno.id] = estorno;
    return { ok: true, estorno };
  }

  function decidirEstorno(fin, { estornoId, aprovado, autor, fundamento, em }) {
    const estorno = fin.estornos[estornoId];
    if (!estorno || estorno.estado !== "em_analise") return { ok: false };
    estorno.estado = aprovado ? "aprovado" : "indeferido";
    estorno.decididoEm = em;
    estorno.decisao = { autor, fundamento };
    return { ok: true, estorno };
  }

  // ---------- Consultas ----------

  // Situação financeira de um pedido, para a conversa (nunca inventa: só o que existe).
  function situacaoDoPedido(fin, pedidoId) {
    const fechamento = fechamentoVigente(fin, pedidoId);
    const cobranca = cobrancaVigente(fin, pedidoId);
    const repasse = repasseDoPedido(fin, pedidoId);
    const estornos = cobranca ? Object.values(fin.estornos).filter((item) => item.cobrancaId === cobranca.id) : [];
    return { fechamento, cobranca, repasse, estornos };
  }

  /*
   * Extrato do profissional. base: "conclusao" (competência da aprovação),
   * "pagamento" (pagamento confirmado) ou "repasse" (repasse confirmado).
   * mes: "AAAA-MM". Só lançamentos do próprio profissional e dos pedidos dele.
   */
  function extrato(fin, { profissionalId, base = "conclusao", mes }) {
    const linhas = [];
    const ids = new Set(fin.lancamentos.filter((l) => l.tipo === "obrigacao_profissional" && !l.revertido).map((l) => l.fechamentoId));
    const doProfissional = Object.values(fin.fechamentos).filter((item) => {
      if (item.profissionalId !== profissionalId) return false;
      const paga = pagamentoRegistrado(fin, item.pedidoId);
      const fechamentoPago = paga && fin.fechamentos[paga.fechamentoId];
      return paga ? item.id === (fechamentoPago?.obrigacaoFechamentoId || paga.fechamentoId) : ids.has(item.id);
    });
    for (const fechamento of doProfissional) {
      const cobranca = pagamentoRegistrado(fin, fechamento.pedidoId);
      const repasse = repasseDoPedido(fin, fechamento.pedidoId);
      const data = base === "conclusao" ? fechamento.aprovadoEm : base === "pagamento" ? (cobranca && cobranca.confirmadaEm) : (repasse && repasse.estado === "confirmado" ? repasse.confirmadoEm : null);
      if (!data || (mes && competencia(data) !== mes)) continue;
      linhas.push({
        pedidoId: fechamento.pedidoId, bruto: fechamento.composicao.total, base: fechamento.composicao.base, comissao: fechamento.composicao.comissao,
        liquido: fechamento.composicao.liquido, aprovadoEm: fechamento.aprovadoEm, pagoEm: cobranca ? cobranca.confirmadaEm : null,
        repasse: repasse ? repasse.estado : "sem_pagamento", repassadoEm: repasse && repasse.estado === "confirmado" ? repasse.confirmadoEm : null,
        estornado: Boolean(cobranca && cobranca.estado === "estornada"),
      });
    }
    linhas.sort((a, b) => a.aprovadoEm - b.aprovadoEm);
    const soma = (campo) => linhas.reduce((total, linha) => total + (linha.estornado ? 0 : linha[campo]), 0);
    return { linhas, bruto: soma("bruto"), comissao: soma("comissao"), liquido: soma("liquido"), repassado: linhas.filter((linha) => linha.repasse === "confirmado").reduce((t, l) => t + l.liquido, 0) };
  }

  // Totais por tipo de lançamento (competência ou caixa), para a operação.
  function resumo(fin, { mes = null } = {}) {
    const totais = {};
    for (const lancamento of fin.lancamentos) {
      if (mes && lancamento.competencia !== mes) continue;
      totais[lancamento.tipo] = (totais[lancamento.tipo] || 0) + lancamento.valor;
    }
    return totais;
  }

  const financeiro = {
    PERCENTUAL_COMISSAO, RUBRICAS, NOMES_RUBRICAS, vazio, garantir, percentual, formatar, competencia, compor, linhasComposicao, politicaPendente,
    fechamentosDoPedido, fechamentoVigente, declararFechamento, revisarFechamento, responderPropostaMediada, aprovarFechamento, contestarFechamento,
    cobrancasDe, cobrancaVigente, criarCobranca, solicitarPagamento, expirarCobrancas, cancelarCobranca, pagamentoRegistrado, impedimentoCobranca, bloquearCobranca,
    repasseDoPedido, bloquearRepasse, eventoProvedor, solicitarEstorno, decidirEstorno, situacaoDoPedido, extrato, resumo,
  };
  SeuZe.financeiro = financeiro;
  if (typeof module === "object" && module.exports) module.exports = financeiro;
})(globalThis);
