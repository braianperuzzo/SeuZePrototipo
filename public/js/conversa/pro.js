"use strict";

/*
 * Plano Pro na conversa do profissional (V5, D4): R$ 39,90 por mês civil,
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
    ["cancelar", /\b(cancelar|cancela|sair do|desistir do) (o )?(plano|pro|assinatura)\b/],
    ["renovar", /\b(renovar|renova) (o )?(plano|pro|assinatura)?\b/],
    ["indicadores", /\b(meus )?(indicadores|relatorio|desempenho|comparativo)\b/],
    ["lote", /\bagenda em lote\b|\b(aplicar|repetir) (a |minha )?agenda\b/],
    ["apresentar", /\b(plano pro|assinar|assinatura|quero o pro|como funciona o pro)\b/],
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

    function registrar(ctx, tipo, valor) {
      eventos.registrar(ctx.s, { tipo, papel: "profissional", origem: ["pro_ativacao", "pro_renovacao"].includes(tipo) ? "provedor" : tipo === "pro_expiracao" ? "automacao" : "participante", emReal: ctx.agoraReal, emDemo: ctx.agora, valor: Number.isInteger(valor) ? valor : null });
    }

    function dia(instante) {
      const d = new Date(instante);
      return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
    }

    // Avisa uma vez quando o período venceu; a conta segue no gratuito.
    function conferirVencimento(ctx, proId) {
      for (const item of assinaturas.atualizar(estado(ctx), ctx.agora)) {
        registrar(ctx, "pro_expiracao");
        proMsg(ctx, item.profissionalId, `Seu Plano Pro terminou em ${dia(item.fim)}. Sua conta segue no gratuito: pedidos, agenda, ganhos e suporte continuam iguais.`);
      }
    }

    function apresentar(ctx, proId) {
      conferirVencimento(ctx, proId);
      const situacao = assinaturas.situacao(estado(ctx), proId, ctx.agora);
      const atual = assinaturas.atual(estado(ctx), proId);
      if (situacao === "ativa") {
        proBotoes(ctx, proId, `Seu Plano Pro está ativo até ${dia(atual.fim)}. Renovação manual: ela não acontece sozinha.`, [
          { titulo: "Meus indicadores", comando: { tipo: "pro_plano_acao", acao: "indicadores" } },
          { titulo: "Agenda em lote", comando: { tipo: "pro_plano_acao", acao: "lote" } },
          { titulo: "Cancelar o Pro", comando: { tipo: "pro_plano_acao", acao: "cancelar" } },
        ], null);
        return;
      }
      if (situacao === "cancelamento_agendado") {
        proBotoes(ctx, proId, `Seu Plano Pro foi cancelado e fica ativo até ${dia(atual.fim)}. Depois disso, a conta segue no gratuito.`, [
          { titulo: "Renovar", comando: { tipo: "pro_plano_acao", acao: "assinar" } },
        ], null);
        return;
      }
      const linhas = assinaturas.BENEFICIOS.map((item) => `• ${item.titulo}: ${item.descricao}.`).join("\n");
      proBotoes(ctx, proId, `O Plano Pro custa ${formatar(assinaturas.VALOR_CENTAVOS)} por mês, com renovação manual.\n${linhas}\nO gratuito continua com tudo para trabalhar: pedidos, negociação, agenda, ganhos e suporte. O Pro não muda a ordem em que você aparece. Dá para cancelar quando quiser.`, [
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
      const cobranca = financeiro.criarCobranca(fin, {
        finalidade: "assinatura", objetoId: assinatura.id, valor: assinatura.valor, pagadorId: contaDe(proId), em: ctx.agora,
        venceEm: ctx.agora + ctx.config.PRAZOS.COBRANCA_MIN * MINUTO,
      }).cobranca;
      assinatura.cobrancaId = cobranca.id;
      registrar(ctx, "pro_adesao", cobranca.valor);
      emitir(ctx, {
        conversa: "profissional", profissionalId: proId, tipo: "botoes",
        texto: `${assinatura.inicioPrevisto ? `Renovação a partir de ${dia(assinatura.inicioPrevisto)}` : "Adesão ao Plano Pro"}: ${formatar(cobranca.valor)}, pagamento de teste. O Pro só ativa quando o pagamento confirmar.`,
        acoes: [{ titulo: "Ver pagamento", comando: { tipo: "abrir_pagamento", cobrancaId: cobranca.id } }],
        vinculo: null, cobrancaId: cobranca.id,
      });
    }

    // Depois do evento do provedor: ativa a assinatura paga (idempotente).
    function aposEvento(ctx, resultado) {
      for (const efeito of (resultado && resultado.efeitos) || []) {
        const cobranca = efeito.cobranca;
        if (!cobranca || cobranca.finalidade !== "assinatura") continue;
        const assinatura = estado(ctx).lista[cobranca.objetoId];
        if (!assinatura) continue;
        if (efeito.tipo === "pagamento_confirmado") {
          ctx.provedor.push({ tipo: "liquidar", cobrancaId: cobranca.id });
          const renovacao = assinatura.ciclo > 1;
          assinaturas.ativar(estado(ctx), { assinaturaId: assinatura.id, em: ctx.agora });
          registrar(ctx, renovacao ? "pro_renovacao" : "pro_ativacao", cobranca.valor);
          proMsg(ctx, assinatura.profissionalId, `Pagamento de teste confirmado ✅ Plano Pro ativo de ${dia(assinatura.inicio)} até ${dia(assinatura.fim)}. Recibo RC-${cobranca.id} · SEM VALOR FINANCEIRO.`);
        } else if (efeito.tipo === "pagamento_falhou") {
          proMsg(ctx, assinatura.profissionalId, "O pagamento de teste do Pro não confirmou. Sua conta segue no gratuito; dá para tentar de novo quando quiser.");
        }
      }
    }

    function cancelar(ctx, proId) {
      const resultado = assinaturas.cancelar(estado(ctx), { profissionalId: proId, em: ctx.agora });
      if (!resultado.ok) {
        proMsg(ctx, proId, "Você não tem Plano Pro ativo agora.");
        return;
      }
      registrar(ctx, "pro_cancelamento");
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
        const concluidos = pedidosDoProfissional(ctx, proId).filter((item) => item.estado === "completed" && repositorio.concluidoEm(item) != null && financeiro.competencia(repositorio.concluidoEm(item)) === competencia);
        const extrato = financeiro.extrato(financeiro.garantir(ctx.s), { profissionalId: proId, base: "conclusao", mes: competencia });
        return { recebidos: pedidos.length, aceitos: pedidos.filter((item) => item.eventos.some((evento) => evento.tipo === "accepted")).length, concluidos: concluidos.length, liquido: extrato.liquido };
      };
      const a = contar(mes);
      const b = contar(anterior);
      proMsg(ctx, proId, `Seu mês (${mes}): ${a.recebidos} pedidos recebidos, ${a.aceitos} aceitos e ${a.concluidos} concluídos. Líquido aprovado: ${formatar(a.liquido)}.\nMês anterior: ${b.recebidos} recebidos, ${b.concluidos} concluídos, ${formatar(b.liquido)}. Os serviços de antes do pagamento pelo Seu Zé não entram no líquido.`, { longa: true });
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

    return { agir, aposEvento, apresentacao, conferirVencimento, PADROES };
  }

  const pro = { criar, PEDIDOS };
  SeuZe.conversaPro = pro;
  if (typeof module === "object" && module.exports) module.exports = pro;
})(globalThis);
