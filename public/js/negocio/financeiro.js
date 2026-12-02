"use strict";

/*
 * Motor financeiro da V5 (seção "Financeiro e Pro" da especificação).
 * Funções sobre o estado financeiro da rodada (sessao.financeiro), sem DOM e
 * sem relógio próprio: todo instante chega por parâmetro (relógio demonstrativo).
 *
 * Valores em centavos inteiros. Sinal e comissão usam a remuneração do serviço
 * após o desconto. Materiais ressarcidos entram no total, sem compor essa base.
 * Custos de processamento, suporte e incidentes do Business Plan são premissas
 * da ZeTech e nunca são descontados do profissional.
 *
 * Nenhuma função aqui confirma pagamento por declaração de alguém: só um evento
 * do provedor simulado (eventoProvedor) muda cobrança, liquidação, repasse e estorno.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});

  const PERCENTUAL_COMISSAO = 15;
  const PERCENTUAL_SINAL = 20;
  const MEIOS = Object.freeze(["pix", "cartao"]);
  const RUBRICAS = Object.freeze(["maoDeObra", "deslocamento", "adicionais", "materiais", "desconto"]);
  const NOMES_RUBRICAS = Object.freeze({ maoDeObra: "Mão de obra", deslocamento: "Deslocamento", adicionais: "Adicionais", materiais: "Materiais", desconto: "Desconto" });

  function vazio() {
    return { seq: 0, fechamentos: {}, preReservas: {}, obrigacoes: {}, cobrancas: {}, lancamentos: [], repasses: {}, estornos: {}, divergencias: {}, eventosProcessados: [] };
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
    if (!Number.isSafeInteger(centavos) || centavos < 0 || !Number.isInteger(pct) || pct < 0 || pct > 100) {
      throw new Error("percentual ou valor inválido");
    }
    const resto = centavos % 100;
    return ((centavos - resto) / 100) * pct + Math.floor((resto * pct + 50) / 100);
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

  // Cada rubrica e o total são inteiros seguros em centavos.
  function compor(entrada = {}) {
    const itens = {};
    for (const rubrica of RUBRICAS) {
      const valor = entrada[rubrica] ?? 0;
      if (!Number.isSafeInteger(valor) || valor < 0) throw new Error(`rubrica inválida: ${rubrica}`);
      itens[rubrica] = valor;
    }
    const servico = itens.maoDeObra + itens.deslocamento + itens.adicionais;
    if (!Number.isSafeInteger(servico)) throw new Error("serviço acima do limite de centavos");
    if (itens.desconto > servico) throw new Error("desconto maior que o serviço");
    const base = servico - itens.desconto;
    const total = base + itens.materiais;
    if (!Number.isSafeInteger(total)) throw new Error("total acima do limite de centavos");
    const comissao = percentual(base, PERCENTUAL_COMISSAO);
    return { itens, base, total, comissao, liquido: total - comissao, reembolso: itens.materiais };
  }

  function valorSinal(composicao) {
    return percentual(composicao.base, PERCENTUAL_SINAL);
  }

  function comporOrcamento(maoDeObra, itens, vaga) {
    const acrescimo = vaga?.acrescimoData ?? 0;
    const adicionais = itens?.adicionais ?? 0;
    if (!Number.isSafeInteger(acrescimo) || acrescimo < 0 || !Number.isSafeInteger(adicionais) || adicionais < 0) throw new Error("adicionais inválidos");
    return compor({ ...itens, maoDeObra, adicionais: adicionais + acrescimo });
  }

  function apurarSaldo(total, recebido) {
    if (!Number.isSafeInteger(total) || total < 0 || !Number.isSafeInteger(recebido) || recebido < 0) {
      throw new Error("total ou recebimento inválido");
    }
    return { saldo: Math.max(0, total - recebido), excesso: Math.max(0, recebido - total) };
  }

  function preReservaDoPedido(fin, pedidoId) {
    return Object.values(fin.preReservas || {}).findLast((h) => h.pedidoId === pedidoId) || null;
  }

  function preReservar(fin, { pedidoId, propostaId = null, composicao, pagadorId, profissionalId, vaga, versaoPedido, em, venceEm }) {
    fin.preReservas ||= {};
    const atual = preReservaDoPedido(fin, pedidoId);
    if (atual?.estado === "vigente") {
      if (atual.pagadorId !== pagadorId || atual.profissionalId !== profissionalId || atual.versaoPedido !== versaoPedido
          || atual.vaga.inicio !== vaga?.inicio || atual.propostaId !== propostaId) return { ok: false, motivo: "pre_reserva_invalida" };
      return { ok: em < atual.venceEm, preReserva: atual, existente: true };
    }
    if (atual?.estado === "confirmada") return { ok: false, motivo: "sinal_confirmado" };
    const snapshot = compor(composicao.itens);
    if (snapshot.total !== composicao.total || snapshot.base !== composicao.base) return { ok: false, motivo: "composicao_invalida" };
    const valor = valorSinal(snapshot);
    if (valor <= 0 || !pagadorId || !profissionalId || vaga?.profissionalId !== profissionalId
        || !Number.isFinite(venceEm) || venceEm <= em || venceEm > vaga.inicio) return { ok: false, motivo: "condicoes_invalidas" };
    const conflito = Object.values(fin.preReservas).some((h) => h.profissionalId === profissionalId && h.estado === "vigente" && em < h.venceEm
      && vaga.inicio < h.vaga.fim && h.vaga.inicio < vaga.fim);
    if (conflito) return { ok: false, motivo: "vaga_ocupada" };
    const id = novoId(fin, "H");
    const obrigacao = registrarObrigacao(fin, { finalidade: "sinal", objetoId: pedidoId, revisaoId: id,
      valor, pagadorId, recebedorId: profissionalId, em });
    if (!obrigacao) return { ok: false, motivo: "obrigacao_invalida" };
    const preReserva = { id, pedidoId, propostaId, versaoPedido, obrigacaoId: obrigacao.id, composicao: snapshot, pagadorId,
      profissionalId, vaga: { ...vaga }, criadaEm: em, venceEm, estado: "vigente" };
    fin.preReservas[id] = preReserva;
    return { ok: true, preReserva };
  }

  function encerrarPreReserva(fin, pedidoId, estado, em) {
    const preReserva = preReservaDoPedido(fin, pedidoId);
    if (!preReserva || preReserva.estado !== "vigente") return null;
    preReserva.estado = estado;
    preReserva.encerradaEm = em;
    const cobranca = cobrancaVigente(fin, pedidoId, "sinal");
    if (cobranca?.estado === "pendente") {
      if (cobranca.solicitadaEm == null && estado === "cancelada") cancelarCobranca(fin, cobranca.id);
      else if (estado === "expirada") cobranca.estado = "expirada";
      else cobranca.invalidadaEm ??= em;
    }
    return preReserva;
  }

  function preReservaConfirmada(fin, pedidoId) {
    const h = preReservaDoPedido(fin, pedidoId);
    return h?.estado === "confirmada" ? h : null;
  }

  function recebimentosDoPedido(fin, pedidoId) {
    return cobrancasDe(fin, pedidoId).filter((c) => ["sinal", "servico"].includes(c.finalidade) && c.confirmadaEm != null);
  }

  function devolvido(fin, cobrancaId, incluirReservado = false) {
    return Object.values(fin.estornos).filter((e) => e.cobrancaId === cobrancaId && !e.divergenciaId
      && (e.estado === "estornado" || (incluirReservado && ["aprovado", "em_analise", "falhou"].includes(e.estado))))
      .reduce((total, e) => total + e.valor, 0);
  }

  function saldoDoPedido(fin, pedidoId, total) {
    const recebimentos = recebimentosDoPedido(fin, pedidoId);
    const recebido = recebimentos.reduce((soma, c) => soma + c.valor - devolvido(fin, c.id), 0);
    return { ...apurarSaldo(total, recebido), recebido, recebimentos };
  }

  function politicaPendente(composicao, composicaoAcordada = null) {
    return RUBRICAS.some((rubrica) => {
      const valor = composicao.itens[rubrica];
      if (!composicaoAcordada) return rubrica !== "maoDeObra" && valor > 0;
      const acordado = composicaoAcordada.itens[rubrica];
      return rubrica === "desconto" ? valor < acordado && composicao.total > 0 : valor > acordado;
    });
  }

  function autorProfissionalDaRevisao(f) {
    if (!f.anteriorId || f.rev <= 1) return null;
    if (f.autor === "profissional") return f.autorId;
    return f.autor === "operador" && f.respostaProfissional?.aceitar === true ? f.respostaProfissional.autorId : null;
  }

  function condicoesPendentes(f) {
    if (f.composicao.total === 0 && !f.composicaoAcordada) return true;
    return politicaPendente(f.composicao, f.composicaoAcordada)
      && !(f.aceitouNovasCondicoes === true && f.aprovadoPor === f.clienteId && f.aprovadoEm != null && autorProfissionalDaRevisao(f));
  }

  function podeAceitarNovasCondicoes(fin, f) {
    const autor = autorProfissionalDaRevisao(f);
    const declarante = fechamentosDoPedido(fin, f.pedidoId)[0]?.autorId;
    return f.estado === "declarado" && Boolean(autor) && autor !== f.clienteId && (!declarante || autor === declarante) && f.composicao.total > 0
      && condicoesPendentes(f) && !pagamentoRegistrado(fin, f.pedidoId) && !repasseDoPedido(fin, f.pedidoId);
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

  function declararFechamento(fin, { pedidoId, profissionalId, clienteId, autorId, itens, acordado, acordoId, propostaAceita, em }) {
    const atual = fechamentoVigente(fin, pedidoId);
    if (atual) return { ok: false, motivo: "ja_declarado", fechamento: atual };
    const partes = [propostaAceita?.autorId, propostaAceita?.destinatarioId];
    const composicaoAcordada = propostaAceita?.composicao && propostaAceita.estado === "aceita" && propostaAceita.id === acordoId
      && propostaAceita.pedidoId === pedidoId && clienteId && autorId && clienteId !== autorId
      && partes.includes(clienteId) && partes.includes(autorId)
      ? compor(propostaAceita.composicao.itens) : preReservaConfirmada(fin, pedidoId)?.composicao || null;
    const fechamento = {
      id: novoId(fin, "F"), pedidoId, profissionalId, clienteId, rev: 1, composicao: compor(itens), acordado: acordado ?? null, acordoId: acordoId ?? null,
      composicaoAcordada,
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
    const { pedidoId, clienteId, acordado, acordoId, composicaoAcordada } = anterior;
    const fechamento = {
      id: novoId(fin, "F"), pedidoId, profissionalId: anterior.profissionalId, clienteId, acordado, acordoId, composicaoAcordada,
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
  function aprovarFechamento(fin, { fechamentoId, clienteId, em, aceiteComercial = false, aceitarNovasCondicoes = false }) {
    const fechamento = fin.fechamentos[fechamentoId];
    if (!fechamento) return { ok: false, motivo: "inexistente" };
    if (fechamento.clienteId !== clienteId) return { ok: false, motivo: "sem_permissao" };
    if (fechamentoVigente(fin, fechamento.pedidoId)?.id !== fechamentoId) return { ok: false, motivo: "revisao_antiga" };
    if (fechamento.estado === "aprovado") return { ok: true, fechamento, repetido: true };
    if (fechamento.estado !== "declarado") return { ok: false, motivo: fechamento.estado };
    const pendente = condicoesPendentes(fechamento);
    const novoAceite = aceitarNovasCondicoes === true && podeAceitarNovasCondicoes(fin, fechamento);
    if (pendente && !novoAceite && (!aceiteComercial || fechamento.anteriorId)) {
      return { ok: false, motivo: "politica_pendente", fechamento };
    }
    fechamento.estado = "aprovado";
    fechamento.aprovadoEm = em;
    fechamento.aprovadoPor = clienteId;
    if (novoAceite) fechamento.aceitouNovasCondicoes = true;
    const politicaBloqueada = condicoesPendentes(fechamento);
    if (preReservaConfirmada(fin, fechamento.pedidoId)) return {
      ok: true, fechamento, politicaBloqueada, ...(politicaBloqueada ? {} : reconhecerAcerto(fin, fechamento, em)),
    };
    return { ok: true, fechamento, politicaBloqueada, ...reconhecerObrigacao(fin, fechamento, em) };
  }

  function lancarDiferenca(fin, fechamento, em, tipo, valor, contaId) {
    const anteriores = fin.lancamentos.filter((l) => l.pedidoId === fechamento.pedidoId && l.tipo === tipo);
    const anterior = anteriores.at(-1);
    const reversao = tipo === "obrigacao_profissional" ? "reversao_obrigacao" : tipo === "comissao_recebida" ? "reversao_comissao_recebida" : "reversao_comissao";
    const acumulado = anteriores.reduce((total, l) => total + l.valor, 0)
      + fin.lancamentos.filter((l) => l.pedidoId === fechamento.pedidoId && l.tipo === reversao).reduce((total, l) => total + l.valor, 0);
    const diferenca = valor - acumulado;
    if (!diferenca) return null;
    return lancar(fin, { tipo: diferenca > 0 ? tipo : reversao, valor: diferenca, competencia: competencia(em), data: em,
      pedidoId: fechamento.pedidoId, fechamentoId: fechamento.id, contaId, reverteId: diferenca < 0 ? anterior?.id || null : null });
  }

  function reconhecerAcerto(fin, fechamento, em) {
    const { pedidoId, composicao: c, profissionalId } = fechamento;
    const comissao = lancarDiferenca(fin, fechamento, em, "comissao_reconhecida", c.comissao, null);
    const obrigacao = lancarDiferenca(fin, fechamento, em, "obrigacao_profissional", c.liquido, profissionalId);
    const repasse = repasseDoPedido(fin, pedidoId);
    if (fin.lancamentos.some((l) => l.tipo === "comissao_recebida" && l.pedidoId === pedidoId && l.valor > 0)) {
      const atual = fin.lancamentos.filter((l) => l.pedidoId === pedidoId && ["comissao_recebida", "reversao_comissao_recebida"].includes(l.tipo))
        .reduce((total, l) => total + l.valor, 0);
      if (c.comissao < atual) lancarDiferenca(fin, fechamento, em, "comissao_recebida", c.comissao, null);
    }
    if (repasse?.estado === "confirmado" && obrigacao?.valor < 0) {
      const ultima = fin.lancamentos.findLast((l) => l.tipo === "recuperacao_pendente" && l.repasseId === repasse.id);
      const valor = repasse.valor - c.liquido;
      if (valor > (ultima?.valor || 0)) {
        lancar(fin, { tipo: "recuperacao_pendente", valor, competencia: competencia(em), data: em, pedidoId,
          fechamentoId: fechamento.id, repasseId: repasse.id, contaId: profissionalId, reverteId: ultima?.id || null });
      }
    }
    return { comissaoReconhecida: Boolean(comissao && comissao.valor > 0), comissao, obrigacao };
  }

  function reservarDevolucao(fin, { cobranca, valor, ajusteId, divergenciaId = null, motivo, autor, em, alocacao = null }) {
    const estorno = { id: novoId(fin, "E"), cobrancaId: cobranca.id, valor, ajusteId, divergenciaId, motivo,
      solicitanteId: autor, transacaoId: divergenciaId ? fin.divergencias[divergenciaId].transacaoId : cobranca.transacaoId,
      meio: cobranca.meio, estado: "aprovado", solicitadoEm: em, decididoEm: em, decisao: { autor, fundamento: motivo }, alocacao };
    fin.estornos[estorno.id] = estorno;
    return estorno;
  }

  function devolverExcesso(fin, { pedidoId, fechamentoId = null, cancelamento = false, autor, em }) {
    const h = preReservaConfirmada(fin, pedidoId);
    if (!h || !autor) return [];
    const f = fechamentoVigente(fin, pedidoId);
    if (cancelamento ? Boolean(f) : f?.id !== fechamentoId || f.estado !== "aprovado" || condicoesPendentes(f)) return [];
    const ajusteId = cancelamento ? h.id : f.id;
    const { excesso, recebimentos } = saldoDoPedido(fin, pedidoId, cancelamento ? 0 : f.composicao.total);
    const anteriores = Object.values(fin.estornos).filter((e) => e.ajusteId === ajusteId && e.estado !== "indeferido");
    if (!excesso || anteriores.length) return [];
    const jaReservado = recebimentos.reduce((soma, c) => soma + devolvido(fin, c.id, true) - devolvido(fin, c.id), 0);
    let restante = Math.max(0, excesso - jaReservado);
    const motivo = cancelamento ? "cancelamento_sem_execucao" : "ajuste_valor_aprovado";
    const anterior = fechamentosDoPedido(fin, pedidoId).findLast((r) => r.id !== fechamentoId && r.aprovadoEm != null);
    const origem = anterior?.composicao || h.composicao;
    const fim = cancelamento ? compor() : f.composicao;
    const rubricas = linhasComposicao(origem).map(({ rubrica }) => rubrica);
    if (!rubricas.includes("desconto")) rubricas.push("desconto");
    const reducoes = Object.fromEntries(rubricas.map((r) => [r, Math.max(0, (origem.itens[r] - fim.itens[r]) * (r === "desconto" ? -1 : 1))]));
    if (Object.values(reducoes).reduce((soma, v) => soma + v, 0) < restante) return [];
    const estornos = [];
    for (const cobranca of recebimentos.sort((a, b) => b.confirmadaEm - a.confirmadaEm || Number(b.id.slice(1)) - Number(a.id.slice(1)))) {
      const valor = Math.min(restante, cobranca.valor - devolvido(fin, cobranca.id, true));
      if (valor <= 0) continue;
      const alocacao = {};
      let distribuir = valor;
      for (const rubrica of rubricas) {
        const parcela = Math.min(distribuir, reducoes[rubrica]);
        if (!parcela) continue;
        alocacao[rubrica] = parcela;
        reducoes[rubrica] -= parcela;
        distribuir -= parcela;
      }
      estornos.push(reservarDevolucao(fin, { cobranca, valor, ajusteId, motivo, autor, em, alocacao }));
      restante -= valor;
    }
    if (estornos.length) bloquearRepasse(fin, pedidoId, true, "devolucao");
    return estornos;
  }

  function devolverIndevido(fin, { divergenciaId, autor, em }) {
    const d = fin.divergencias[divergenciaId];
    const cobranca = d && fin.cobrancas[d.cobrancaId];
    if (!autor || !cobranca || d.estado !== "aberta" || d.tipo !== "confirmacao_inesperada" || !d.transacaoId || d.moeda !== "BRL"
        || !Number.isSafeInteger(d.valor) || d.valor <= 0 || Object.values(fin.estornos).some((e) => e.divergenciaId === d.id)) return null;
    return reservarDevolucao(fin, { cobranca, valor: d.valor, ajusteId: d.id, divergenciaId: d.id, motivo: "pagamento_indevido", autor, em });
  }

  function reenviarEstorno(fin, estornoId) {
    const estorno = fin.estornos[estornoId];
    if (!estorno || estorno.estado !== "falhou") return false;
    estorno.estado = "aprovado";
    return true;
  }

  function liberarAcerto(fin, pedidoId, em) {
    if (!preReservaConfirmada(fin, pedidoId) || impedimentoCobranca(fin, pedidoId)) return {};
    const fechamento = fechamentoVigente(fin, pedidoId);
    if (fechamento?.estado !== "aprovado" || condicoesPendentes(fechamento)) return {};
    const { saldo, excesso, recebimentos } = saldoDoPedido(fin, pedidoId, fechamento.composicao.total);
    if (saldo || excesso || !fechamento.composicao.total || recebimentos.some((c) => c.liquidadaEm == null && c.valor > devolvido(fin, c.id, true))
        || Object.values(fin.estornos).some((e) => ["aprovado", "em_analise", "falhou"].includes(e.estado) && fin.cobrancas[e.cobrancaId]?.objetoId === pedidoId)) return {};
    const comissao = lancarDiferenca(fin, fechamento, em, "comissao_recebida", fechamento.composicao.comissao, null);
    let repasse = repasseDoPedido(fin, pedidoId);
    if (repasse?.estado === "confirmado" || repasse?.estado === "falhou") return { comissao };
    if (!repasse) {
      repasse = { id: novoId(fin, "R"), pedidoId, cobrancaId: recebimentos.length === 1 ? recebimentos[0].id : null, profissionalId: fechamento.profissionalId, tentativas: 0 };
      fin.repasses[repasse.id] = repasse;
    }
    repasse.cobrancasIds = recebimentos.map((c) => c.id);
    repasse.cobrancaId = recebimentos.length === 1 ? recebimentos[0].id : null;
    repasse.valor = fechamento.composicao.liquido;
    repasse.liberavelEm ??= em;
    repasse.estado = repasse.bloqueado ? "bloqueado" : "pendente";
    return { comissao, repasse };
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
    if (condicoesPendentes(fechamento) || fechamento.composicao.total <= 0) return {};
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

  function registrarObrigacao(fin, { finalidade, objetoId, revisaoId = null, valor, pagadorId, recebedorId, em }) {
    fin.obrigacoes ||= {};
    const vigente = Object.values(fin.obrigacoes).find((o) => o.objetoId === objetoId && o.finalidade === finalidade && o.revisaoId === revisaoId);
    if (vigente) {
      return vigente.valor === valor && vigente.pagadorId === pagadorId && vigente.recebedorId === recebedorId ? vigente : null;
    }
    const obrigacao = { id: novoId(fin, "B"), finalidade, objetoId, revisaoId, valor, moeda: "BRL", pagadorId, recebedorId, criadaEm: em };
    fin.obrigacoes[obrigacao.id] = obrigacao;
    return obrigacao;
  }

  function cobrancaVigente(fin, objetoId, finalidade = null) {
    const lista = cobrancasDe(fin, objetoId).filter((cobranca) => !finalidade || cobranca.finalidade === finalidade);
    return lista[lista.length - 1] || null;
  }

  function pagamentoRegistrado(fin, pedidoId) {
    return cobrancasDe(fin, pedidoId).find((c) => c.finalidade === "servico" && ["confirmada", "liquidada", "estornada"].includes(c.estado)) || null;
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
    const cobranca = cobrancaVigente(fin, pedidoId, "servico");
    if (cobranca?.estado !== "pendente") return;
    if (cobranca.solicitadaEm == null) cancelarCobranca(fin, cobranca.id);
    else cobranca.invalidadaEm ??= em;
  }

  /*
   * Uma cobrança ativa por obrigação. Se já existir uma pendente ou paga, devolve a
   * mesma. Nova tentativa só depois de expirada, falha ou cancelada (outro ID).
   */
  function criarCobranca(fin, { finalidade, objetoId, valor, pagadorId, recebedorId = null, fechamentoId = null, em, venceEm }) {
    if (!["servico", "assinatura", "sinal"].includes(finalidade)) throw new Error("finalidade inválida");
    if (!Number.isSafeInteger(valor) || valor <= 0) throw new Error("valor inválido");
    const atual = cobrancaVigente(fin, objetoId, finalidade);
    const preReserva = preReservaDoPedido(fin, objetoId);
    const fechamento = fin.fechamentos[fechamentoId];
    const impedimento = finalidade !== "assinatura" && impedimentoCobranca(fin, objetoId);
    if (impedimento) return { ok: false, motivo: impedimento };
    const obrigacaoSinal = fin.obrigacoes?.[preReserva?.obrigacaoId];
    if (finalidade === "sinal" && (preReserva?.estado !== "vigente" || em >= preReserva.venceEm || venceEm > preReserva.venceEm
        || !obrigacaoSinal || obrigacaoSinal.valor !== valor || obrigacaoSinal.pagadorId !== pagadorId
        || obrigacaoSinal.recebedorId !== recebedorId || fechamentoId != null)) return { ok: false, motivo: "pre_reserva_invalida" };
    const parcelado = finalidade === "servico" && preReservaConfirmada(fin, objetoId);
    if (!parcelado && atual?.estado === "estornada") return { ok: false, motivo: "estornada" };
    if (finalidade === "servico" && (!fechamento || fechamento.estado !== "aprovado" || fechamento.pedidoId !== objetoId
      || fechamentoVigente(fin, objetoId)?.id !== fechamentoId || fechamento.clienteId !== pagadorId
      || (parcelado && fechamento.profissionalId !== recebedorId)
      || (parcelado ? saldoDoPedido(fin, objetoId, fechamento.composicao.total).saldo : fechamento.composicao.total) !== valor)) {
      return { ok: false, motivo: "fechamento_invalido" };
    }
    if (fechamento && condicoesPendentes(fechamento)) return { ok: false, motivo: "politica_pendente" };
    if (atual?.estado === "pendente") {
      if (em >= atual.venceEm) atual.estado = "expirada";
      else if (atual.invalidadaEm != null) return { ok: false, motivo: "conciliacao" };
    }
    if (atual && (atual.estado === "pendente" || (!parcelado && ["confirmada", "liquidada"].includes(atual.estado)))) {
      if (atual.fechamentoId !== fechamentoId || (finalidade === "sinal" && atual.obrigacaoId !== obrigacaoSinal.id)) return { ok: false, motivo: "cobranca_anterior" };
      return { ok: true, cobranca: atual, existente: true };
    }
    const obrigacao = finalidade === "sinal" ? obrigacaoSinal : registrarObrigacao(fin, { finalidade: finalidade === "servico" ? "saldo" : finalidade,
      objetoId, revisaoId: fechamentoId, valor, pagadorId, recebedorId, em });
    if (!obrigacao) return { ok: false, motivo: "obrigacao_invalida" };
    const cobranca = {
      id: novoId(fin, "C"), obrigacaoId: obrigacao.id, finalidade, objetoId, fechamentoId, valor, pagadorId, recebedorId, tentativa: atual ? atual.tentativa + 1 : 1,
      estado: "pendente", criadaEm: em, venceEm, confirmadaEm: null, liquidadaEm: null, eventoProvedorId: null, solicitadaEm: null,
    };
    fin.cobrancas[cobranca.id] = cobranca;
    return { ok: true, cobranca };
  }

  // Cliente toca em "Pagar no teste": só registra o pedido ao provedor; não confirma nada.
  function solicitarPagamento(fin, { cobrancaId, pagadorId, em, meio = "pix" }) {
    const cobranca = fin.cobrancas[cobrancaId];
    if (!cobranca) return { ok: false, motivo: "inexistente" };
    if (cobranca.pagadorId !== pagadorId) return { ok: false, motivo: "sem_permissao" };
    if (!MEIOS.includes(meio)) return { ok: false, motivo: "meio_invalido" };
    const h = cobranca.finalidade === "sinal" && preReservaDoPedido(fin, cobranca.objetoId);
    if (cobranca.finalidade === "sinal" && (h?.estado !== "vigente" || h.venceEm <= em || h.obrigacaoId !== cobranca.obrigacaoId)) return { ok: false, motivo: "pre_reserva_invalida" };
    if (cobranca.finalidade !== "assinatura" && (impedimentoCobranca(fin, cobranca.objetoId) || cobranca.invalidadaEm != null)) return { ok: false, motivo: "em_analise" };
    if (cobranca.estado !== "pendente") return { ok: false, motivo: cobranca.estado, cobranca };
    if (em >= cobranca.venceEm) {
      cobranca.estado = "expirada";
      return { ok: false, motivo: "expirada", cobranca };
    }
    if (cobranca.solicitadaEm != null) return { ok: true, cobranca, repetido: true };
    cobranca.solicitadaEm = em;
    cobranca.meio = meio;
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
  function eventoProvedor(fin, evento, { confirmarPreReserva = () => false, validarCiclo = null } = {}) {
    if (!evento || !evento.id) return { ok: false, motivo: "sem_id", efeitos: [] };
    if (fin.eventosProcessados.includes(evento.id)) return { ok: true, repetido: true, efeitos: [] };
    fin.eventosProcessados.push(evento.id);
    const efeitos = [];
    const em = evento.em;
    switch (evento.tipo) {
      case "pagamento_confirmado": {
        const cobranca = fin.cobrancas[evento.cobrancaId];
        if (!cobranca) return { ok: false, motivo: "cobranca_inexistente", efeitos };
        if (evento.transacaoId && (Object.values(fin.cobrancas).some((c) => c.transacaoId === evento.transacaoId)
            || Object.values(fin.divergencias).some((d) => d.transacaoId === evento.transacaoId))) return { ok: true, repetido: true, efeitos };
        if (cobranca.estado === "pendente" && em >= cobranca.venceEm) cobranca.estado = "expirada";
        const assinatura = cobranca.finalidade === "assinatura";
        const assinaturaSemPedido = assinatura && (cobranca.solicitadaEm == null || (validarCiclo && !validarCiclo(cobranca)));
        const sinal = cobranca.finalidade === "sinal";
        const h = sinal && preReservaDoPedido(fin, cobranca.objetoId);
        const saldo = cobranca.finalidade === "servico" && preReservaConfirmada(fin, cobranca.objetoId);
        const f = saldo && fechamentoVigente(fin, cobranca.objetoId);
        const saldoInvalido = saldo && (f?.id !== cobranca.fechamentoId || f.estado !== "aprovado" || condicoesPendentes(f) || impedimentoCobranca(fin, cobranca.objetoId)
          || saldoDoPedido(fin, cobranca.objetoId, f.composicao.total).saldo !== cobranca.valor);
        const novaCobranca = sinal || saldo || (assinatura && validarCiclo && cobranca.obrigacaoId);
        const referenciaInvalida = novaCobranca && (cobranca.solicitadaEm == null || !evento.transacaoId || evento.moeda !== "BRL"
          || evento.pagadorId !== cobranca.pagadorId || evento.obrigacaoId !== cobranca.obrigacaoId);
        if (cobranca.estado !== "pendente" || cobranca.invalidadaEm != null || evento.valor !== cobranca.valor || assinaturaSemPedido || saldoInvalido
            || referenciaInvalida || (sinal && (h?.estado !== "vigente" || h.venceEm <= em || h.obrigacaoId !== cobranca.obrigacaoId || !confirmarPreReserva(h)))) {
          // Confirmação inesperada, atrasada, de valor diferente ou após cancelamento: vai à conciliação.
          const item = divergencia(fin, { tipo: "confirmacao_inesperada", cobrancaId: cobranca.id, objetoId: cobranca.objetoId, valor: evento.valor,
            transacaoId: evento.transacaoId, moeda: evento.moeda, estadoCobranca: cobranca.estado, eventoId: evento.id, em });
          if (evento.transacaoId && evento.moeda === "BRL" && Number.isSafeInteger(evento.valor) && evento.valor > 0) {
            lancar(fin, { tipo: "pagamento_indevido_recebido", valor: evento.valor, competencia: competencia(em), data: em,
              pedidoId: cobranca.finalidade !== "assinatura" ? cobranca.objetoId : null, assinaturaId: cobranca.finalidade === "assinatura" ? cobranca.objetoId : null,
              cobrancaId: cobranca.id, obrigacaoId: cobranca.obrigacaoId, transacaoId: evento.transacaoId });
            if (cobranca.finalidade !== "assinatura") bloquearRepasse(fin, cobranca.objetoId, true, "conciliacao");
          }
          if (cobranca.invalidadaEm != null && cobranca.estado === "pendente") cobranca.estado = "expirada";
          efeitos.push({ tipo: "divergencia", divergencia: item, cobranca });
          return { ok: true, efeitos };
        }
        cobranca.estado = "confirmada";
        cobranca.confirmadaEm = em;
        cobranca.eventoProvedorId = evento.id;
        cobranca.transacaoId = evento.transacaoId ?? null;
        if (sinal) {
          h.estado = "confirmada";
          h.encerradaEm = em;
          h.cobrancaId = cobranca.id;
        }
        const mensalidade = cobranca.finalidade === "assinatura";
        lancar(fin, { tipo: sinal ? "sinal_recebido" : mensalidade ? "mensalidade_recebida" : "pagamento_recebido", valor: cobranca.valor,
          competencia: competencia(em), data: em, pedidoId: mensalidade ? null : cobranca.objetoId, assinaturaId: mensalidade ? cobranca.objetoId : null,
          cobrancaId: cobranca.id, obrigacaoId: cobranca.obrigacaoId, transacaoId: cobranca.transacaoId, contaId: cobranca.pagadorId });
        if (cobranca.finalidade === "servico" && !preReservaConfirmada(fin, cobranca.objetoId)) {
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
        efeitos.push({ tipo: sinal ? "sinal_confirmado" : "pagamento_confirmado", cobranca, preReserva: h || null });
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
        if (["sinal", "servico"].includes(cobranca.finalidade) && preReservaConfirmada(fin, cobranca.objetoId)) {
          efeitos.push({ tipo: "liquidado", cobranca, ...liberarAcerto(fin, cobranca.objetoId, em) });
        } else if (cobranca.finalidade === "servico") {
          const fechamento = fin.fechamentos[cobranca.fechamentoId];
          const comissao = fechamento ? fechamento.composicao.comissao : 0;
          const recebida = lancar(fin, { tipo: "comissao_recebida", fechamentoId: fechamento?.id, valor: comissao, competencia: competencia(em), data: em, pedidoId: cobranca.objetoId, cobrancaId: cobranca.id, contaId: null });
          const repasse = repasseDoPedido(fin, cobranca.objetoId);
          if (repasse) {
            repasse.liberavelEm = em;
            repasse.estado = repasse.bloqueado ? "bloqueado" : "pendente";
          }
          efeitos.push({ tipo: "liquidado", cobranca, repasse, comissao: recebida });
        } else {
          efeitos.push({ tipo: "liquidado", cobranca });
        }
        return { ok: true, efeitos };
      }
      case "repasse_confirmado": {
        const repasse = fin.repasses[evento.repasseId];
        if (!repasse || repasse.estado !== "pendente" || repasse.bloqueado) return { ok: true, efeitos };
        if (preReservaConfirmada(fin, repasse.pedidoId) && liberarAcerto(fin, repasse.pedidoId, em).repasse !== repasse) return { ok: true, efeitos };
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
        if (estorno.ajusteId && (evento.valor !== estorno.valor || evento.transacaoId !== estorno.transacaoId)) return { ok: false, motivo: "estorno_divergente", efeitos };
        estorno.estado = "estornado";
        estorno.estornadoEm = em;
        if (estorno.ajusteId) {
          const d = fin.divergencias[estorno.divergenciaId];
          if (d) d.estado = "resolvida";
          const pedidoId = cobranca.finalidade === "assinatura" ? null : cobranca.objetoId;
          const original = fin.lancamentos.find((l) => l.transacaoId === estorno.transacaoId && ["pagamento_recebido", "sinal_recebido", "pagamento_indevido_recebido"].includes(l.tipo));
          lancar(fin, { tipo: "estorno_pagamento", valor: -estorno.valor, competencia: competencia(em), data: em, pedidoId,
            assinaturaId: pedidoId ? null : cobranca.objetoId, cobrancaId: cobranca.id, estornoId: estorno.id, reverteId: original?.id || null,
            obrigacaoId: cobranca.obrigacaoId, transacaoId: estorno.transacaoId, contaId: cobranca.pagadorId });
          if (!d && devolvido(fin, cobranca.id) === cobranca.valor) cobranca.estado = "estornada";
          const r = pedidoId && repasseDoPedido(fin, pedidoId);
          const aberto = pedidoId && Object.values(fin.estornos).some((e) => e.id !== estorno.id && ["aprovado", "em_analise", "falhou"].includes(e.estado)
            && fin.cobrancas[e.cobrancaId]?.objetoId === pedidoId);
          if (r && !aberto && ["devolucao", "conciliacao"].includes(r.motivoBloqueio) && !impedimentoCobranca(fin, pedidoId)) bloquearRepasse(fin, pedidoId, false);
          efeitos.push({ tipo: "devolucao_confirmada", estorno, cobranca, ...(pedidoId ? liberarAcerto(fin, pedidoId, em) : {}) });
          return { ok: true, efeitos };
        }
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
      case "estornar_falhou": {
        const estorno = fin.estornos[evento.estornoId];
        if (estorno?.estado !== "aprovado") return { ok: true, efeitos };
        estorno.estado = "falhou";
        estorno.tentativas = (estorno.tentativas || 0) + 1;
        efeitos.push({ tipo: "estorno_falhou", estorno, cobranca: fin.cobrancas[estorno.cobrancaId] });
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
    if (preReservaConfirmada(fin, cobranca.objetoId)) return { ok: false, motivo: "revisao_necessaria" };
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
    const estornos = Object.values(fin.estornos).filter((item) => fin.cobrancas[item.cobrancaId]?.objetoId === pedidoId);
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
      if (preReservaConfirmada(fin, item.pedidoId)) return item.id === fechamentosDoPedido(fin, item.pedidoId)
        .findLast((f) => f.aprovadoEm != null && !condicoesPendentes(f))?.id;
      const paga = pagamentoRegistrado(fin, item.pedidoId);
      const fechamentoPago = paga && fin.fechamentos[paga.fechamentoId];
      return paga ? item.id === (fechamentoPago?.obrigacaoFechamentoId || paga.fechamentoId) : ids.has(item.id);
    });
    for (const fechamento of doProfissional) {
      const parcelado = preReservaConfirmada(fin, fechamento.pedidoId);
      const quitacao = parcelado && saldoDoPedido(fin, fechamento.pedidoId, fechamento.composicao.total);
      const cobranca = parcelado ? (quitacao.saldo === 0 ? quitacao.recebimentos.at(-1) : null) : pagamentoRegistrado(fin, fechamento.pedidoId);
      const repasse = repasseDoPedido(fin, fechamento.pedidoId);
      const data = base === "conclusao" ? fechamento.aprovadoEm : base === "pagamento" ? (cobranca && cobranca.confirmadaEm) : (repasse && repasse.estado === "confirmado" ? repasse.confirmadoEm : null);
      if (!data || (mes && competencia(data) !== mes)) continue;
      linhas.push({
        pedidoId: fechamento.pedidoId, bruto: fechamento.composicao.total, base: fechamento.composicao.base, comissao: fechamento.composicao.comissao,
        liquido: fechamento.composicao.liquido, aprovadoEm: fechamento.aprovadoEm, pagoEm: cobranca ? cobranca.confirmadaEm : null,
        repasse: repasse ? repasse.estado : "sem_pagamento", repassadoEm: repasse && repasse.estado === "confirmado" ? repasse.confirmadoEm : null,
        valorRepassado: repasse?.estado === "confirmado" ? repasse.valor : 0,
        estornado: Boolean(!parcelado && cobranca && cobranca.estado === "estornada"),
      });
    }
    linhas.sort((a, b) => a.aprovadoEm - b.aprovadoEm);
    const soma = (campo) => linhas.reduce((total, linha) => total + (linha.estornado ? 0 : linha[campo]), 0);
    return { linhas, bruto: soma("bruto"), comissao: soma("comissao"), liquido: soma("liquido"), repassado: linhas.reduce((t, l) => t + l.valorRepassado, 0) };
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

  // Coorte de primeiras aprovações. Saldos econômicos e caixa são posições atuais dessa coorte.
  function indicadores(fin, { mes = null, profissionalId = null } = {}) {
    const pedidos = new Map();
    for (const f of Object.values(fin.fechamentos).sort((a, b) => a.rev - b.rev)) {
      if (f.aprovadoEm == null || (profissionalId && f.profissionalId !== profissionalId)) continue;
      const revisoes = pedidos.get(f.pedidoId) || [];
      revisoes.push(f);
      pedidos.set(f.pedidoId, revisoes);
    }
    const r = { pedidos: 0, quitadosHistoricos: 0, gmvBruto: 0, gmvAprovado: 0, economico: 0, pagoLiquido: 0, base: 0, materiais: 0, quitadosAtuais: 0,
      totalQuitado: 0, sinalExigido: 0, sinalRecebido: 0, sinalAplicado: 0, saldoDevido: 0, saldoPago: 0, liquidado: 0,
      comissaoQuitados: 0, comissaoReconhecida: 0, comissaoRecebida: 0, obrigacao: 0, repassado: 0, devolvido: 0, recuperar: 0 };
    for (const [id, revisoes] of pedidos) {
      const primeira = revisoes[0];
      if (mes && competencia(primeira.aprovadoEm) !== mes) continue;
      const atual = revisoes.at(-1).composicao;
      if (revisoes.some((f) => f.quitacaoEm != null)) r.quitadosHistoricos++;
      r.pedidos++;
      r.gmvBruto += primeira.composicao.total + primeira.composicao.itens.desconto;
      r.gmvAprovado += primeira.composicao.total;
      r.economico += atual.total;
      r.base += atual.base;
      r.materiais += atual.itens.materiais;
      const t = resumo({ lancamentos: fin.lancamentos.filter((l) => l.pedidoId === id) });
      const posicao = saldoDoPedido(fin, id, atual.total);
      const pago = posicao.recebido;
      const sinal = preReservaConfirmada(fin, id);
      if (sinal && fin.obrigacoes?.[sinal.obrigacaoId]) r.sinalExigido += fin.obrigacoes[sinal.obrigacaoId].valor;
      for (const c of posicao.recebimentos) {
        const liquido = c.valor - devolvido(fin, c.id);
        if (c.finalidade === "sinal") {
          r.sinalRecebido += c.valor;
          r.sinalAplicado += Math.min(atual.total, liquido);
        } else r.saldoPago += liquido;
        if (c.liquidadaEm != null) r.liquidado += c.valor;
      }
      r.saldoDevido += posicao.saldo;
      r.pagoLiquido += pago;
      if (atual.total > 0 && pago === atual.total) {
        r.quitadosAtuais++;
        r.totalQuitado += pago;
        r.comissaoQuitados += (t.comissao_recebida || 0) + (t.reversao_comissao_recebida || 0);
      }
      r.comissaoReconhecida += (t.comissao_reconhecida || 0) + (t.reversao_comissao || 0);
      r.comissaoRecebida += (t.comissao_recebida || 0) + (t.reversao_comissao_recebida || 0);
      r.obrigacao += (t.obrigacao_profissional || 0) + (t.reversao_obrigacao || 0);
      r.repassado += t.repasse || 0;
      r.devolvido += Object.values(fin.estornos).filter((e) => e.estado === "estornado" && !e.divergenciaId && fin.cobrancas[e.cobrancaId]?.objetoId === id).reduce((s, e) => s + e.valor, 0);
      r.recuperar += fin.lancamentos.findLast((l) => l.pedidoId === id && l.tipo === "recuperacao_pendente")?.valor || 0;
    }
    return { ...r, ticketAprovado: r.pedidos ? r.gmvAprovado / r.pedidos : null,
      ticketQuitado: r.quitadosAtuais ? r.totalQuitado / r.quitadosAtuais : null,
      taxaRecebida: r.totalQuitado ? r.comissaoQuitados / r.totalQuitado : null,
      taxaEfetiva: r.economico ? r.comissaoReconhecida / r.economico : null };
  }

  const financeiro = {
    PERCENTUAL_COMISSAO, PERCENTUAL_SINAL, RUBRICAS, NOMES_RUBRICAS, vazio, garantir, percentual, formatar, competencia, compor, comporOrcamento, linhasComposicao, politicaPendente, valorSinal, apurarSaldo, preReservaDoPedido, preReservar, encerrarPreReserva,
    condicoesPendentes, podeAceitarNovasCondicoes, fechamentosDoPedido, fechamentoVigente, declararFechamento, revisarFechamento, responderPropostaMediada, aprovarFechamento, contestarFechamento,
    preReservaConfirmada, saldoDoPedido, liberarAcerto, devolverExcesso, devolverIndevido, reenviarEstorno,
    cobrancasDe, cobrancaVigente, criarCobranca, solicitarPagamento, expirarCobrancas, cancelarCobranca, pagamentoRegistrado, impedimentoCobranca, bloquearCobranca,
    repasseDoPedido, bloquearRepasse, eventoProvedor, solicitarEstorno, decidirEstorno, situacaoDoPedido, extrato, resumo, indicadores,
  };
  SeuZe.financeiro = financeiro;
  if (typeof module === "object" && module.exports) module.exports = financeiro;
})(globalThis);
