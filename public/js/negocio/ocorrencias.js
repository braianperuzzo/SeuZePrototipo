"use strict";

/*
 * Ocorrências com protocolo (D3 e "Operação assistida" da V5). Abertas por
 * cliente ou profissional, antes ou depois da conclusão. Status:
 * aberta → em_analise → aguardando_parte | aguardando_provedor → resolvida,
 * com motivo e retorno; reabrir conserva o protocolo. Toda decisão registra
 * autor e fundamento. A descrição livre não é guardada no navegador: fica só
 * na memória da conversa; o registro guarda o motivo por código.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});

  const MOTIVOS = Object.freeze({
    devolucao: "Devolução de pagamento",
    revisao_cadastro: "Revisão do cadastro profissional",
    atraso: "Atraso",
    falta_profissional: "Profissional não compareceu",
    ausencia_cliente: "Cliente ausente",
    divergencia_valor: "Divergência de valor",
    servico_incompleto: "Serviço incompleto",
    comportamento: "Comportamento",
    problema_posterior: "Problema depois do serviço",
    pagamento_nao_identificado: "Pagamento não identificado",
    contestacao_avaliacao: "Contestação de avaliação",
    outro: "Outro",
  });
  const STATUS = Object.freeze({
    aberta: "aberta", em_analise: "em análise", aguardando_parte: "aguardando uma das partes", aguardando_provedor: "aguardando o provedor de pagamento", resolvida: "resolvida",
  });
  // Decisões possíveis da equipe; cada uma tem texto de retorno para cada lado.
  const DECISOES = Object.freeze({
    valor_corrigido: { titulo: "Valor corrigido pelo profissional", cliente: "A equipe registrou o valor corrigido. Confira a nova composição e aprove para seguir com o pagamento.", profissional: "A composição revisada foi enviada ao cliente para aprovação." },
    valor_mantido: { titulo: "Valor declarado mantido", cliente: "Conferimos a composição com a profissional e o valor declarado foi mantido. Você pode aprovar ou falar de novo com a equipe.", profissional: "O valor declarado foi mantido. Aguarde a aprovação do cliente." },
    valor_aceito: { titulo: "Composição aceita pelo cliente" },
    nota_confirmada: { titulo: "Avaliação conferida e mantida", cliente: "A equipe conferiu o atendimento e manteve sua avaliação.", profissional: "A avaliação corresponde ao atendimento e foi mantida." },
    nota_pedido_incorreto: { titulo: "Avaliação vinculada ao pedido incorreto", cliente: "A equipe verificou que a avaliação se referia a outro atendimento e retirou a nota deste pedido.", profissional: "A avaliação correspondia a outro pedido e saiu do cálculo da sua nota." },
    estorno_integral: { titulo: "Estorno integral", cliente: "Aprovamos a devolução integral do pagamento de teste.", profissional: "A equipe aprovou a devolução de teste. Você pode acompanhar o resultado por aqui." },
    repasse_liberado: { titulo: "Repasse liberado", cliente: "Conferimos o atendimento. O caso foi encerrado.", profissional: "Conferimos o atendimento e liberamos o repasse." },
    contato_realizado: { titulo: "Contato com as partes", cliente: "Falamos com a outra parte e registramos o combinado no pedido.", profissional: "Falamos com o cliente e registramos o combinado no pedido." },
    recuperacao_manual: { titulo: "Tratamento manual pela equipe", cliente: "Como o valor já tinha sido repassado, a equipe vai tratar a devolução manualmente e te atualiza por aqui.", profissional: "Há uma devolução em tratamento manual pela equipe sobre um valor já repassado. Nada foi debitado automaticamente." },
    sem_procedencia: { titulo: "Sem procedência", cliente: "Analisamos o caso e não encontramos motivo para mudar o pedido. Se quiser, você pode reabrir.", profissional: "Analisamos o caso e o pedido segue como estava." },
  });

  const MOTIVOS_VALOR = Object.freeze({
    diferente: "Valor diferente do combinado", nao_autorizado: "Item não autorizado", calculo: "Erro de cálculo ou duplicidade", outro: "Outro motivo",
  });
  const JUSTIFICATIVAS = Object.freeze({
    acordo: "Ajuste para o valor combinado", erro: "Correção de erro ou duplicidade", item: "Ajuste de item da composição",
    escopo: "Valor dos itens e do serviço informados", conciliacao: "Proposta para chegar a um acordo",
  });

  function garantir(sessao) {
    if (!sessao.ocorrencias) sessao.ocorrencias = {};
    if (!sessao.ocorrenciasSeq) sessao.ocorrenciasSeq = 0;
    return sessao;
  }

  function protocolo(seq, em) {
    const data = new Date(em);
    return `ZT-${String(data.getFullYear()).slice(2)}${String(data.getMonth() + 1).padStart(2, "0")}-${String(seq).padStart(4, "0")}`;
  }

  function lista(sessao) {
    return Object.values(sessao.ocorrencias || {});
  }

  function doTitular(sessao, contaId) {
    return lista(sessao).filter((item) => item.autorId === contaId || item.partes.includes(contaId)).sort((a, b) => b.abertaEm - a.abertaEm);
  }

  function abertaDoPedido(sessao, pedidoId) {
    return lista(sessao).find((item) => item.pedidoId === pedidoId && item.status !== "resolvida") || null;
  }

  /*
   * Abre (ou devolve a já aberta do mesmo pedido e motivo).
   * bloqueios: { cobranca, repasse } conforme o motivo e o estado financeiro.
   */
  function abrir(sessao, { pedidoId, autorId, autorPapel, partes = [], motivo, acaoEsperada = null, bloqueios = {}, em }) {
    garantir(sessao);
    if (!MOTIVOS[motivo]) throw new Error("motivo inválido");
    const existente = lista(sessao).find((item) => item.pedidoId === pedidoId && item.motivo === motivo && item.status !== "resolvida");
    if (existente) return { ok: true, ocorrencia: existente, existente: true };
    sessao.ocorrenciasSeq += 1;
    const id = `O${String(sessao.ocorrenciasSeq).padStart(4, "0")}`;
    const ocorrencia = {
      id, protocolo: protocolo(sessao.ocorrenciasSeq, em), pedidoId, autorId, autorPapel, partes: [...new Set([autorId, ...partes])].filter(Boolean),
      motivo, acaoEsperada, status: "aberta", bloqueios: { cobranca: Boolean(bloqueios.cobranca), repasse: Boolean(bloqueios.repasse) },
      abertaEm: em, atualizadaEm: em, decisao: null, historico: [{ em, autor: autorPapel, autorId, acao: "aberta", status: "aberta" }],
    };
    sessao.ocorrencias[id] = ocorrencia;
    return { ok: true, ocorrencia };
  }

  function transicionar(sessao, { ocorrenciaId, status, autor, autorId, em, decisao = null, fundamento = null, proximoPasso = null, acao, revisaoId }) {
    const ocorrencia = sessao.ocorrencias && sessao.ocorrencias[ocorrenciaId];
    if (!ocorrencia || !STATUS[status]) return { ok: false };
    if (status === "resolvida") {
      if (!decisao || !DECISOES[decisao]) return { ok: false, motivo: "decisao_obrigatoria" };
      ocorrencia.decisao = { codigo: decisao, autor, autorId, fundamento: fundamento || decisao, em, revisaoId };
      ocorrencia.bloqueios = { cobranca: false, repasse: false };
    }
    ocorrencia.status = status;
    ocorrencia.atualizadaEm = em;
    ocorrencia.proximoPasso = proximoPasso;
    ocorrencia.historico.push({ em, autor, autorId, acao: acao || status, decisao, fundamento, revisaoId, status });
    return { ok: true, ocorrencia };
  }

  function reabrir(sessao, { ocorrenciaId, autor, autorId, motivo, em }) {
    const ocorrencia = sessao.ocorrencias && sessao.ocorrencias[ocorrenciaId];
    if (!ocorrencia || ocorrencia.status !== "resolvida") return { ok: false };
    ocorrencia.status = "aberta";
    ocorrencia.atualizadaEm = em;
    ocorrencia.historico.push({ em, autor, autorId, acao: "reaberta", fundamento: motivo, status: "aberta" });
    return { ok: true, ocorrencia };
  }

  function financeiraDoPedido(sessao, pedidoId) {
    return lista(sessao).find((caso) => caso.pedidoId === pedidoId && caso.motivo === "divergencia_valor" && caso.status !== "resolvida") || null;
  }

  const ocorrencias = { MOTIVOS, MOTIVOS_VALOR, JUSTIFICATIVAS, STATUS, DECISOES, garantir, protocolo, lista, doTitular, abertaDoPedido, financeiraDoPedido, abrir, transicionar, reabrir };
  SeuZe.ocorrencias = ocorrencias;
  if (typeof module === "object" && module.exports) module.exports = ocorrencias;
})(globalThis);
