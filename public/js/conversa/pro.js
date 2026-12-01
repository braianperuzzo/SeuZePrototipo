"use strict";

/*
 * Plano Pro na conversa do profissional: R$ 39,90 por ciclo mensal,
 * renovação manual, pagamento de teste pela mesma folha do cliente.
 *
 * Ciclo: apresentação → adesão (aguardando pagamento) → ativação só depois
 * do evento do provedor → vigência → renovação (começa no fim do período) →
 * cancelamento ao fim do período pago → expiração. Falha ou expiração não
 * impedem trabalhar no gratuito.
 *
 * Benefícios usáveis: agenda em lote (padrão aplicado por semanas, com
 * prévia dos conflitos), perfil ampliado nos detalhes e indicadores do mês
 * com comparação com o mês anterior. O Pro nunca entra na ordem das
 * indicações nem na elegibilidade (agenda.js não lê assinatura).
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const assinaturas = dep("assinaturas", "../negocio/assinaturas.js");
  const financeiro = dep("financeiro", "../negocio/financeiro.js");
  const eventos = dep("eventos", "../negocio/eventos.js");
  const contasDemo = dep("contasDemo", "../data/contas-demo.js");
  const clock = dep("clock", "../clock.js");

  const repositorio = dep("pedidos", "../pedidos.js");
  const MINUTO = 60 * 1000;
  const formatar = (centavos) => financeiro.formatar(centavos);

  // Pedidos de texto do profissional sobre o Pro.
  const PEDIDOS = Object.freeze([
    ["cancelar", /^(?:(?:eu )?(?:quero|desejo|gostaria de)|por favor|pode)?\s*(?:cancelar|cancela|sair d[oa]|desistir d[oa]) (?:(?:o|a|meu|minha) )?(?:plano|pro|assinatura)\b/],
    ["renovar", /^(?:(?:eu )?(?:quero|desejo|gostaria de)|por favor|pode)?\s*renov(?:ar|a) (?:(?:o|a|meu|minha) )?(?:plano|pro|assinatura)\b/],
    ["indicadores", /\b(meus )?(indicadores|relatorio|desempenho|comparativo)\b/],
    ["lote", /\bagenda em lote\b|\b(aplicar|repetir) (a |minha )?agenda\b/],
    ["apresentar", /\b(plano|assinar|assinatura|(?:com o|sobre o|do|o) pro)\b|\bcomo (?:eu )?(?:faco (?:para |pra )?)?contrat(?:ar|o)$/],
  ]);

  const PADROES = Object.freeze({
    manhas: { titulo: "Manhãs, seg a sex", dias: [1, 2, 3, 4, 5], periodos: ["manha"] },
    tardes: { titulo: "Tardes, seg a sex", dias: [1, 2, 3, 4, 5], periodos: ["tarde"] },
    tudo: { titulo: "Seg a sáb, dia todo", dias: [1, 2, 3, 4, 5, 6], periodos: ["manha", "tarde"] },
  });

  function criar(kit) {
    const { proMsg, proBotoes, emitir, consequenciasAgenda, aplicarAgendaEmLote, pedidosDoProfissional } = kit;

    const contaDe = (proId) => contasDemo.contaIdDe(contasDemo.perfilDoProfissional(proId));
    const estado = (ctx) => assinaturas.garantir(ctx.s);

    function registrar(ctx, tipo, valor, assinatura, cobranca, extra = {}) {
      eventos.registrar(ctx.s, { tipo, papel: "profissional", origem: ["pro_ativacao", "pro_renovacao", "liquidacao", "pagamento_falhou", "estorno"].includes(tipo) ? "provedor" : ["pro_expiracao", "cobranca_criada"].includes(tipo) ? "automacao" : "participante",
        emReal: ctx.agoraReal, emDemo: ctx.agora, valor: Number.isSafeInteger(valor) ? valor : null, cicloId: assinatura?.id,
        obrigacaoId: cobranca?.obrigacaoId, cobrancaId: cobranca?.id, transacaoId: cobranca?.transacaoId, finalidade: "assinatura",
        para: assinatura?.estado, inicioVigencia: assinatura?.inicio, fimVigencia: assinatura?.fim, profissionalId: assinatura?.profissionalId, ...extra });
    }

    function dia(instante) {
      const d = new Date(instante);
      return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
    }

    // Avisa uma vez quando o período venceu; a conta segue no gratuito.
    function conferirVencimento(ctx, proId) {
      for (const item of assinaturas.atualizar(estado(ctx), ctx.agora)) {
        registrar(ctx, "pro_expiracao", null, item);
        if (!assinaturas.temBeneficio(estado(ctx), item.profissionalId, ctx.agora)) {
          proMsg(ctx, item.profissionalId, `Seu Plano Pro terminou em ${dia(item.fim)}. Sua conta segue no gratuito: pedidos, agenda, ganhos e suporte continuam iguais.`);
        }
      }
    }

    function resumo(ctx, proId) {
      const atual = assinaturas.atual(estado(ctx), proId);
      if (!atual) return "Você está no gratuito.";
      const { vigente, futuro } = assinaturas.periodos(estado(ctx), proId, ctx.agora);
      if (futuro) return `${vigente ? `Período atual até ${dia(vigente.fim)}. ` : ""}Próximo período pago de ${dia(futuro.inicio)} a ${dia(futuro.fim)}.${futuro.canceladaEm ? " Cancelamento registrado para o fim do último período pago." : ""}`;
      if (atual.estado === "ativa") return `Seu Plano Pro está ativo até ${dia(atual.fim)}. Renovação manual.`;
      if (atual.estado === "cancelamento_agendado") return `Cancelamento registrado. Seu Plano Pro fica ativo até ${dia(atual.fim)}.`;
      if (atual.estado === "expirada") return `Seu Plano Pro venceu em ${dia(atual.fim)}. Você está no gratuito.`;
      if (atual.estado === "aguardando_pagamento") {
        const cobranca = ctx.s.financeiro?.cobrancas[atual.cobrancaId];
        const vigencia = atual.inicioPrevisto > ctx.agora ? ` Seu período pago continua até ${dia(atual.inicioPrevisto)}.` : "";
        if (cobranca?.estado === "falhou") return "O pagamento de teste falhou. Você pode gerar outro código." + vigencia;
        if (!cobranca || cobranca.estado !== "pendente" || ctx.agora >= cobranca.venceEm) return "O código de teste venceu. Você pode gerar outro código." + vigencia;
        return (cobranca.solicitadaEm != null ? "Pagamento enviado. Aguardando confirmação do provedor de teste." : "Sua assinatura aguarda o pagamento de teste.") + vigencia;
      }
      return "Você está no gratuito.";
    }

    function apresentar(ctx, proId) {
      conferirVencimento(ctx, proId);
      const situacao = assinaturas.situacao(estado(ctx), proId, ctx.agora);
      const { futuro } = assinaturas.periodos(estado(ctx), proId, ctx.agora);
      if (situacao === "ativa") {
        proBotoes(ctx, proId, resumo(ctx, proId), [
          ...(!futuro ? [{ titulo: "Renovar", comando: { tipo: "pro_plano_acao", acao: "renovar" } }] : []),
          { titulo: "Meus indicadores", comando: { tipo: "pro_plano_acao", acao: "indicadores" } },
          { titulo: "Agenda em lote", comando: { tipo: "pro_plano_acao", acao: "lote" } },
          { titulo: "Cancelar o Pro", comando: { tipo: "pro_plano_acao", acao: "cancelar" } },
        ], null);
        return;
      }
      if (situacao === "cancelamento_agendado") {
        proBotoes(ctx, proId, resumo(ctx, proId), futuro ? [] : [
          { titulo: "Renovar", comando: { tipo: "pro_plano_acao", acao: "assinar" } },
        ], null);
        return;
      }
      if (situacao === "aguardando_pagamento") {
        const atual = assinaturas.atual(estado(ctx), proId);
        const cobranca = ctx.s.financeiro?.cobrancas[atual.cobrancaId];
        const vigente = cobranca?.estado === "pendente" && ctx.agora < cobranca.venceEm;
        const acao = vigente ? { titulo: "Ver pagamento", comando: { tipo: "abrir_pagamento", cobrancaId: cobranca.id } }
          : { titulo: "Gerar novo código", comando: { tipo: "pro_plano_acao", acao: "assinar" } };
        proBotoes(ctx, proId, resumo(ctx, proId), [acao, { titulo: "Desistir da adesão", comando: { tipo: "pro_plano_acao", acao: "cancelar" } }], null);
        return;
      }
      eventos.registrar(ctx.s, { tipo: "pro_oferta", papel: "profissional", profissionalId: proId, origem: "participante",
        emReal: ctx.agoraReal, emDemo: ctx.agora, chave: proId + ":" + financeiro.competencia(ctx.agora) });
      const inicio = situacao === "expirada" ? resumo(ctx, proId) + " " : "";
      const beneficios = assinaturas.BENEFICIOS.map(item => item.titulo.toLowerCase()).join(", ");
      proBotoes(ctx, proId, `${inicio}O Plano Pro custa ${formatar(assinaturas.VALOR_CENTAVOS)} por mês, com renovação manual. Inclui ${beneficios}.\nNo gratuito você mantém pedidos, negociação, agenda, ganhos e suporte. O Pro não muda a ordem em que você aparece nem a comissão.\nQuer gerar a cobrança de teste?`, [
        { titulo: "Assinar", comando: { tipo: "pro_plano_acao", acao: "assinar" } },
        { titulo: "Agora não", comando: { tipo: "pro_plano_acao", acao: "agora_nao" } },
      ], null, { longa: true });
    }

    function assinar(ctx, proId) {
      const resultado = assinaturas.aderir(estado(ctx), { profissionalId: proId, em: ctx.agora });
      if (!resultado.ok) {
        apresentar(ctx, proId);
        return;
      }
      const assinatura = resultado.assinatura;
      const fin = financeiro.garantir(ctx.s);
      financeiro.expirarCobrancas(fin, ctx.agora);
      const { cobranca, existente } = financeiro.criarCobranca(fin, {
        finalidade: "assinatura", objetoId: assinatura.id, valor: assinatura.valor, pagadorId: contaDe(proId), em: ctx.agora,
        venceEm: ctx.agora + ctx.config.PRAZOS.COBRANCA_MIN * MINUTO,
      });
      if (!cobranca) {
        proMsg(ctx, proId, "A cobrança anterior precisa ser conferida antes de outra tentativa.");
        return;
      }
      assinatura.cobrancaId = cobranca.id;
      if (!resultado.existente) registrar(ctx, "pro_adesao", cobranca.valor, assinatura, cobranca);
      if (!existente) registrar(ctx, "cobranca_criada", cobranca.valor, assinatura, cobranca);
      emitir(ctx, {
        conversa: "profissional", profissionalId: proId, tipo: "botoes",
        texto: `${assinatura.inicioPrevisto ? `Renovação a partir de ${dia(assinatura.inicioPrevisto)}` : "Adesão ao Plano Pro"}: ${formatar(cobranca.valor)}, pagamento de teste. O Pro só ativa quando o pagamento confirmar.`,
        acoes: [{ titulo: "Ver pagamento", comando: { tipo: "abrir_pagamento", cobrancaId: cobranca.id } }],
        vinculo: null, cobrancaId: cobranca.id,
      });
    }

    // Depois do evento do provedor: ativa a assinatura paga (idempotente).
    function aposEvento(ctx, resultado, provedorId) {
      for (const efeito of (resultado && resultado.efeitos) || []) {
        const cobranca = efeito.cobranca;
        if (!cobranca || cobranca.finalidade !== "assinatura") continue;
        const assinatura = estado(ctx).lista[cobranca.objetoId];
        if (!assinatura) continue;
        if (efeito.tipo === "pagamento_confirmado") {
          ctx.provedor.push({ tipo: "liquidar", cobrancaId: cobranca.id });
          const anteriores = assinaturas.doProfissional(estado(ctx), assinatura.profissionalId).filter((a) => a.id !== assinatura.id && a.pagaEm != null);
          const renovacao = anteriores.length > 0;
          const anterior = anteriores.at(-1);
          const ativacao = assinaturas.ativar(estado(ctx), { assinaturaId: assinatura.id, em: ctx.agora });
          if (!ativacao.ok || ativacao.repetido) continue;
          const mensalidade = ctx.s.financeiro.lancamentos.find((l) => l.tipo === "mensalidade_recebida" && l.cobrancaId === cobranca.id);
          registrar(ctx, renovacao ? "pro_renovacao" : "pro_ativacao", cobranca.valor, assinatura, cobranca, {
            provedorId, lancamentoId: mensalidade?.id, motivo: !anterior ? "primeira" : assinatura.inicio > ctx.agora ? "antecipada"
              : anterior.fim < ctx.agora ? "reativacao" : "renovacao" });
          const vigencia = assinatura.inicio > ctx.agora ? "Próximo período pago" : "Plano Pro ativo";
          proMsg(ctx, assinatura.profissionalId, `Pagamento de teste confirmado ✅ ${vigencia} de ${dia(assinatura.inicio)} até ${dia(assinatura.fim)}. Recibo RC-${cobranca.transacaoId || cobranca.id} · SEM VALOR FINANCEIRO.`);
        } else if (efeito.tipo === "pagamento_falhou") {
          registrar(ctx, "pagamento_falhou", cobranca.valor, assinatura, cobranca, { provedorId });
          apresentar(ctx, assinatura.profissionalId);
        } else if (efeito.tipo === "liquidado") {
          registrar(ctx, "liquidacao", cobranca.valor, assinatura, cobranca, { provedorId });
        } else if (["devolucao_confirmada", "estornado", "estorno_pos_repasse"].includes(efeito.tipo)) {
          const l = ctx.s.financeiro.lancamentos.findLast((l) => l.tipo === "estorno_pagamento" && l.cobrancaId === cobranca.id);
          registrar(ctx, "estorno", efeito.estorno.valor, assinatura, cobranca, { provedorId, estornoId: efeito.estorno.id, lancamentoId: l?.id, reverteId: l?.reverteId });
          proMsg(ctx, assinatura.profissionalId, `Devolução de teste de ${formatar(efeito.estorno.valor)} confirmada para a tentativa ${cobranca.id}.`);
        }
      }
    }

    function cancelar(ctx, proId) {
      const pendente = assinaturas.atual(estado(ctx), proId);
      if (pendente?.estado === "aguardando_pagamento") {
        financeiro.cancelarCobranca(financeiro.garantir(ctx.s), pendente.cobrancaId);
        assinaturas.desistir(estado(ctx), { profissionalId: proId });
        registrar(ctx, "pro_desistencia", null, pendente, ctx.s.financeiro?.cobrancas[pendente.cobrancaId]);
        proMsg(ctx, proId, "Adesão pendente cancelada. " + resumo(ctx, proId));
        return;
      }
      if (pendente?.estado === "cancelamento_agendado") return apresentar(ctx, proId);
      const resultado = assinaturas.cancelar(estado(ctx), { profissionalId: proId, em: ctx.agora });
      if (!resultado.ok) {
        proMsg(ctx, proId, "Você não tem Plano Pro ativo agora.");
        return;
      }
      registrar(ctx, "pro_cancelamento", null, resultado.assinatura);
      proMsg(ctx, proId, `Cancelamento registrado. Os extras do Pro ficam até ${dia(resultado.assinatura.fim)}; sua agenda, seus históricos e seus recibos continuam.`);
    }

    function semPro(ctx, proId, recurso) {
      proBotoes(ctx, proId, `${recurso} faz parte do Plano Pro. No gratuito, você vê pedidos, ganhos, comissão e repasses em Minha conta.`, [
        { titulo: "Conhecer o Pro", comando: { tipo: "pro_plano_acao", acao: "apresentar" } },
      ], null);
    }

    // Indicadores do mês com comparação com o mês anterior (proporcional e simples).
    function indicadores(ctx, proId) {
      if (!assinaturas.temBeneficio(estado(ctx), proId, ctx.agora)) {
        semPro(ctx, proId, "O relatório do mês");
        return;
      }
      const agora = new Date(ctx.agora);
      const mes = financeiro.competencia(ctx.agora);
      const anterior = financeiro.competencia(new Date(agora.getFullYear(), agora.getMonth() - 1, 15).getTime());
      const contar = (competencia) => {
        const pedidos = pedidosDoProfissional(ctx, proId).filter((item) => item.criadoEm && financeiro.competencia(item.criadoEm) === competencia);
        const concluidos = pedidos.filter((item) => item.estado === "completed" && repositorio.concluidoEm(item) != null);
        const extrato = financeiro.extrato(financeiro.garantir(ctx.s), { profissionalId: proId, base: "conclusao", mes: competencia });
        return { recebidos: pedidos.length, aceitos: pedidos.filter((item) => item.eventos.some((evento) => evento.tipo === "accepted")).length, concluidos: concluidos.length, liquido: extrato.liquido };
      };
      const a = contar(mes);
      const b = contar(anterior);
      proMsg(ctx, proId, `Seu mês (${mes}): ${a.recebidos} pedidos recebidos, dos quais ${a.aceitos} aceitos e ${a.concluidos} concluídos até agora. Líquido aprovado: ${formatar(a.liquido)}.\nMês anterior: ${b.recebidos} recebidos, ${b.concluidos} concluídos, ${formatar(b.liquido)}. Os serviços de antes do pagamento pelo Seu Zé não entram no líquido.`, { longa: true });
    }

    function lote(ctx, proId) {
      if (!assinaturas.temBeneficio(estado(ctx), proId, ctx.agora)) {
        semPro(ctx, proId, "A agenda em lote");
        return;
      }
      proBotoes(ctx, proId, "Qual padrão você quer aplicar nas próximas 4 semanas? Antes de salvar, eu mostro os conflitos.", Object.entries(PADROES).map(([id, item]) => ({
        titulo: item.titulo, comando: { tipo: "pro_plano_acao", acao: "lote_previa", padrao: id },
      })), null);
    }

    function lotePrevia(ctx, proId, padraoId) {
      const padrao = PADROES[padraoId];
      if (!padrao || !assinaturas.temBeneficio(estado(ctx), proId, ctx.agora)) return;
      const { bloqueios, afetados } = consequenciasAgenda(ctx, proId, padrao);
      const conflitos = bloqueios.length + afetados.length;
      proBotoes(ctx, proId, `Prévia: ${padrao.titulo} nas próximas 4 semanas. ${conflitos ? `${conflitos === 1 ? "1 compromisso fica" : `${conflitos} compromissos ficam`} fora desse padrão: serviços confirmados continuam marcados e pedidos em andamento voltam ao cliente.` : "Nenhum conflito com seus pedidos."}`, [
        { titulo: "Aplicar", comando: { tipo: "pro_plano_acao", acao: "lote_aplicar", padrao: padraoId } },
        { titulo: "Agora não", comando: { tipo: "pro_plano_acao", acao: "agora_nao" } },
      ], null);
    }

    function agir(ctx, proId, comando) {
      conferirVencimento(ctx, proId);
      switch (comando.acao) {
        case "apresentar": return apresentar(ctx, proId);
        case "assinar": return assinar(ctx, proId);
        case "renovar":
          return ["ativa", "cancelamento_agendado", "expirada"].includes(assinaturas.situacao(estado(ctx), proId, ctx.agora))
            ? assinar(ctx, proId) : apresentar(ctx, proId);
        case "cancelar": return cancelar(ctx, proId);
        case "indicadores": return indicadores(ctx, proId);
        case "lote": return lote(ctx, proId);
        case "lote_previa": return lotePrevia(ctx, proId, comando.padrao);
        case "lote_aplicar":
          if (!assinaturas.temBeneficio(estado(ctx), proId, ctx.agora) || !PADROES[comando.padrao]) return undefined;
          return aplicarAgendaEmLote(ctx, proId, PADROES[comando.padrao]);
        case "agora_nao":
          return proMsg(ctx, proId, "Tudo bem. Se quiser saber do Pro depois, é só escrever: plano pro.");
        default:
          return undefined;
      }
    }

    // Perfil ampliado (benefício do Pro): linha extra nos detalhes que o cliente abre.
    function apresentacao(ctx, item) {
      if (!assinaturas.temBeneficio(estado(ctx), item.id, ctx.agora)) return null;
      const cidades = item.regioes.map((id) => (ctx.catalogo.regioes[id] ? ctx.catalogo.regioes[id].nome : id)).join(", ");
      return `Perfil Pro: ${item.anosExperiencia ? `${item.anosExperiencia} anos de experiência, ` : ""}especialidades ${item.especialidades.map((id) => ctx.catalogo.especialidades[id] || id).join(", ")}; atende ${cidades}.`;
    }

    return { agir, aposEvento, apresentacao, resumo, conferirVencimento, PADROES };
  }

  const pro = { criar, PEDIDOS };
  SeuZe.conversaPro = pro;
  if (typeof module === "object" && module.exports) module.exports = pro;
})(globalThis);
