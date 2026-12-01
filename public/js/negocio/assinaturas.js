"use strict";

/*
 * Plano Pro (D4): opcional, R$ 39,90 por mês, sem influência na busca.
 * Cada período é um registro próprio, sem sobreposição. Estados:
 * aguardando_pagamento → ativa → cancelamento_agendado (benefícios até o fim)
 * → expirada. Renovação manual por ciclo, com cobrança própria. Falha ou
 * vencimento nunca bloqueia a modalidade gratuita nem apaga dados.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});

  const VALOR_CENTAVOS = 3990;
  const BENEFICIOS = Object.freeze([
    Object.freeze({ id: "agenda_lote", titulo: "Agenda em lote", descricao: "Salve um padrão de dias e turnos e aplique em várias semanas, com prévia dos conflitos" }),
    Object.freeze({ id: "perfil_ampliado", titulo: "Perfil ampliado", descricao: "Apresentação mais completa nos detalhes que o cliente abre" }),
    Object.freeze({ id: "indicadores", titulo: "Indicadores e relatório do mês", descricao: "Pedidos recebidos, aceitos e concluídos, e comparação com o mês anterior" }),
  ]);

  function garantir(sessao) {
    if (!sessao.assinaturas) sessao.assinaturas = { seq: 0, lista: {} };
    return sessao.assinaturas;
  }

  // Mesmo dia do mês seguinte; se não existir, o último dia válido (31/01 → 28 ou 29/02).
  function adicionarMes(instante) {
    const data = new Date(instante);
    const dia = data.getDate();
    const alvo = new Date(data.getFullYear(), data.getMonth() + 1, 1, data.getHours(), data.getMinutes(), data.getSeconds(), data.getMilliseconds());
    const ultimo = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
    alvo.setDate(Math.min(dia, ultimo));
    return alvo.getTime();
  }

  function doProfissional(estado, profissionalId) {
    return Object.values(estado.lista).filter((item) => item.profissionalId === profissionalId).sort((a, b) => a.ciclo - b.ciclo);
  }

  function atual(estado, profissionalId) {
    const lista = doProfissional(estado, profissionalId);
    return lista.filter(item => item.estado !== "desistida").at(-1) || null;
  }

  function periodos(estado, profissionalId, em) {
    const lista = doProfissional(estado, profissionalId);
    const pagos = lista.filter((item) => ["ativa", "cancelamento_agendado"].includes(item.estado) && em < item.fim);
    return { vigente: pagos.find((item) => item.inicio <= em) || null, futuro: pagos.find((item) => item.inicio > em) || null,
      pendente: lista.findLast((item) => item.estado === "aguardando_pagamento") || null };
  }

  // Atualiza vencimentos pelo relógio demonstrativo.
  function atualizar(estado, em) {
    const vencidas = [];
    for (const item of Object.values(estado.lista)) {
      if (["ativa", "cancelamento_agendado"].includes(item.estado) && item.fim && em >= item.fim) {
        item.estado = "expirada";
        vencidas.push(item);
      }
    }
    return vencidas;
  }

  function situacao(estado, profissionalId, em) {
    atualizar(estado, em);
    const item = atual(estado, profissionalId);
    if (!item) return "inativa";
    return item.estado;
  }

  function temBeneficio(estado, profissionalId, em) {
    return Object.values(estado.lista).some((item) => item.profissionalId === profissionalId
      && ["ativa", "cancelamento_agendado"].includes(item.estado) && item.inicio <= em && em < item.fim);
  }

  /*
   * Adesão ou renovação: cria o período aguardando pagamento (um por vez).
   * Renovação começa exatamente no fim do período anterior.
   */
  function aderir(estado, { profissionalId, em }) {
    const { vigente, futuro, pendente } = periodos(estado, profissionalId, em);
    if (pendente) return { ok: true, assinatura: pendente, existente: true };
    if (futuro) return { ok: false, motivo: "futuro_pago", assinatura: futuro };
    estado.seq += 1;
    const assinatura = {
      id: `A${String(estado.seq).padStart(4, "0")}`, profissionalId, plano: "pro", valor: VALOR_CENTAVOS, ciclo: (doProfissional(estado, profissionalId).at(-1)?.ciclo || 0) + 1,
      estado: "aguardando_pagamento", criadaEm: em, inicioPrevisto: vigente?.fim || null, anteriorId: vigente?.id || null,
      inicio: null, fim: null, pagaEm: null, canceladaEm: null, cobrancaId: null,
    };
    estado.lista[assinatura.id] = assinatura;
    return { ok: true, assinatura };
  }

  // Só depois da confirmação do pagamento pelo provedor. Idempotente.
  function ativar(estado, { assinaturaId, em }) {
    const assinatura = estado.lista[assinaturaId];
    if (!assinatura) return { ok: false };
    if (assinatura.estado !== "aguardando_pagamento") return { ok: true, assinatura, repetido: true };
    const inicio = assinatura.inicioPrevisto && assinatura.inicioPrevisto > em ? assinatura.inicioPrevisto : em;
    assinatura.inicio = inicio;
    assinatura.fim = adicionarMes(inicio);
    assinatura.pagaEm = em;
    assinatura.estado = "ativa";
    return { ok: true, assinatura };
  }

  // Cancelar mantém os extras até o fim do período pago e conserva tudo o que foi aplicado.
  function cancelar(estado, { profissionalId, em }) {
    const { vigente, futuro } = periodos(estado, profissionalId, em);
    const pagas = [vigente, futuro].filter((item) => item?.estado === "ativa");
    for (const item of pagas) {
      item.estado = "cancelamento_agendado";
      item.canceladaEm = em;
    }
    return { ok: pagas.length > 0, assinatura: futuro || vigente };
  }

  // Desistir de uma adesão ainda não paga.
  function desistir(estado, { profissionalId }) {
    const assinatura = atual(estado, profissionalId);
    if (!assinatura || assinatura.estado !== "aguardando_pagamento") return { ok: false };
    assinatura.estado = "desistida";
    return { ok: true, assinatura };
  }

  const assinaturas = { VALOR_CENTAVOS, BENEFICIOS, garantir, adicionarMes, doProfissional, atual, periodos, atualizar, situacao, temBeneficio, aderir, ativar, cancelar, desistir };
  SeuZe.assinaturas = assinaturas;
  if (typeof module === "object" && module.exports) module.exports = assinaturas;
})(globalThis);
