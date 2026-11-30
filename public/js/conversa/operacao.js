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
  const contasDemo = dep("contasDemo", "../data/contas-demo.js");

  const MINUTO = 60 * 1000;
  const formatar = (centavos) => financeiro.formatar(centavos);

  function criar(kit) {
    const { ze, proMsg, pessoa, pedidoPorId, naConversaDe, nomeDaConta, contas, atualizarLista, pag, clock } = kit;

    function registrar(ctx, tipo, pedido, extra = {}) {
      eventos.registrar(ctx.s, {
        tipo, pedidoId: pedido ? pedido.id : null, papel: "operador", origem: "operador", categoria: pedido ? pedido.categoria : null,
        municipioId: pedido ? pedido.regiao : null, de: extra.de || null, para: extra.para || null, emReal: ctx.agoraReal, emDemo: ctx.agora,
      });
    }

    function avisarEquipe(ctx, conversa, pedido, texto) {
      if (conversa === "cliente") naConversaDe(ctx, pedido, () => ze(ctx, `*Equipe ZeTech*\n${texto}`, { equipe: true }));
      else proMsg(ctx, pedido.profissionalId, `*Equipe ZeTech*\n${texto}`, { equipe: true });
    }

    // ---------- Estado para a tela ----------

    function estado(ctx) {
      const fin = financeiro.garantir(ctx.s);
      const cadastros = Object.values(ctx.s.contas).filter((conta) => conta.profissional && !conta.profissional.catalogo)
        .map((conta) => ({
          contaId: conta.id, nome: conta.nome, situacao: conta.profissional.situacao,
          areas: conta.profissional.areas.map((id) => ctx.catalogo.categorias[id] ? ctx.catalogo.categorias[id].nome : id),
          cidades: conta.profissional.regioes.map((id) => (ctx.catalogo.regioes[id] ? ctx.catalogo.regioes[id].nome : id)),
          valorBase: conta.profissional.valorBase,
        }));
      const casos = Object.values(ctx.s.ocorrencias || {}).sort((a, b) => b.abertaEm - a.abertaEm).map((caso) => {
        const pedido = caso.pedidoId ? pedidoPorId(ctx, caso.pedidoId) : null;
        const fechamento = pedido ? financeiro.fechamentoVigente(fin, pedido.id) : null;
        return {
          id: caso.id, protocolo: caso.protocolo, status: caso.status, motivo: caso.motivo, motivoTexto: ocorrencias.MOTIVOS[caso.motivo] || caso.motivo,
          pedidoId: caso.pedidoId, cliente: pedido ? nomeDaConta(ctx, pedido.clienteId) : null,
          profissional: pedido && pessoa(ctx, pedido.profissionalId) ? pessoa(ctx, pedido.profissionalId).nome : null,
          valor: fechamento ? formatar(fechamento.composicao.total) : null, maoDeObra: fechamento ? fechamento.composicao.itens.maoDeObra / 100 : null,
          bloqueios: caso.bloqueios, decisao: caso.decisao ? (ocorrencias.DECISOES[caso.decisao.codigo] || {}).titulo || caso.decisao.codigo : null,
          abertaEm: caso.abertaEm,
        };
      });
      const divergencias = Object.values(fin.divergencias).filter((item) => item.estado === "aberta").map((item) => ({
        id: item.id, tipo: item.tipo, pedidoId: item.objetoId, valor: Number.isInteger(item.valor) ? formatar(item.valor) : null, estadoCobranca: item.estadoCobranca,
      }));
      const prazo = ctx.config.PRAZOS.RESPOSTA_PEDIDO_MIN * MINUTO;
      const semResposta = ctx.s.pedidos.filter((pedido) => pedido.estado === "pending" && pedido.atualizadoEm && ctx.agora - pedido.atualizadoEm > prazo).map((pedido) => ({
        pedidoId: pedido.id, cliente: nomeDaConta(ctx, pedido.clienteId), profissional: pessoa(ctx, pedido.profissionalId) ? pessoa(ctx, pedido.profissionalId).nome : "",
        minutos: Math.round((ctx.agora - pedido.atualizadoEm) / MINUTO),
      }));
      const mes = financeiro.competencia(ctx.agora);
      const totais = financeiro.resumo(fin, { mes });
      const funil = eventos.funil(ctx.s);
      const pro = assinaturas.garantir(ctx.s);
      const ativas = Object.values(pro.lista).filter((item) => ["ativa", "cancelamento_agendado"].includes(item.estado) && item.fim > ctx.agora).length;
      return {
        cadastros, casos, divergencias, semResposta,
        indicadores: {
          mes, funil, assinaturasAtivas: ativas,
          comissaoReconhecida: formatar(totais.comissao_reconhecida || 0), recebido: formatar(totais.pagamento_recebido || 0),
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
        case "conciliar":
          return conciliar(ctx, entrada.divergenciaId);
        case "avisar_sem_resposta":
          return avisarSemResposta(ctx, entrada.pedidoId);
        default:
          return false;
      }
    }

    const SITUACAO = { habilitar: "aprovado", pendencia: "pendencia", rejeitar: "rejeitado", suspender: "suspenso", reativar: "aprovado" };
    const TEXTOS_SITUACAO = {
      aprovado: (nome) => `Oi, ${nome}! Conferimos seu cadastro e ele foi aprovado. A partir de agora você recebe pedidos compatíveis.`,
      pendencia: (nome) => `Oi, ${nome}! Falta um detalhe no seu cadastro: confira suas cidades e o valor de referência em Minha conta. Depois disso, a gente aprova.`,
      rejeitado: (nome) => `Oi, ${nome}. Por enquanto não conseguimos aprovar seu cadastro. Se quiser, revise os dados em Minha conta e envie de novo.`,
      suspenso: (nome) => `Oi, ${nome}. Seu cadastro está pausado para revisão; você não recebe pedidos novos até lá. Os pedidos e pagamentos que já existem continuam.`,
    };

    function situacaoProfissional(ctx, { acao, contaId }) {
      const antes = ctx.s.contas[contaId];
      if (!antes || !antes.profissional) return false;
      const nova = SITUACAO[acao];
      ctx.s.contas = contas.mudarSituacao(ctx.s.contas, contaId, nova, { autor: "operador", motivo: acao === "pendencia" ? "dados_incompletos" : null, em: ctx.agora });
      const conta = ctx.s.contas[contaId];
      if (conta === antes) return false;
      if (nova === "aprovado" && !ctx.s.agenda.ajustes[conta.profissional.id]) {
        ctx.s.agenda.ajustes[conta.profissional.id] = { dias: [...conta.profissional.dias], periodos: [...conta.profissional.periodos], inativo: false };
      }
      atualizarLista(ctx);
      registrar(ctx, "habilitacao", null, { de: antes.profissional.situacao, para: nova });
      proMsg(ctx, conta.profissional.id, `*Equipe ZeTech*\n${TEXTOS_SITUACAO[nova](nomeDaConta(ctx, contaId).split(" ")[0])}`, { equipe: true });
      return true;
    }

    function analisar(ctx, ocorrenciaId) {
      const caso = ctx.s.ocorrencias && ctx.s.ocorrencias[ocorrenciaId];
      if (!caso || caso.status !== "aberta") return false;
      ocorrencias.transicionar(ctx.s, { ocorrenciaId, status: "em_analise", autor: "operador", em: ctx.agora, proximoPasso: "falar_com_partes" });
      const pedido = caso.pedidoId ? pedidoPorId(ctx, caso.pedidoId) : null;
      if (pedido) {
        const item = pessoa(ctx, pedido.profissionalId);
        // Só diz que o repasse está pausado quando o bloqueio existe de fato.
        const pausa = caso.bloqueios.repasse || caso.bloqueios.cobranca ? " O pagamento desse pedido está pausado enquanto isso." : "";
        avisarEquipe(ctx, "cliente", pedido, `Estou conferindo o caso ${caso.protocolo} com ${item ? kit.oNome(item) : "o profissional"}.${pausa}`);
        avisarEquipe(ctx, "profissional", pedido, `Estou conferindo o caso ${caso.protocolo}, do pedido de ${nomeDaConta(ctx, pedido.clienteId).split(" ")[0]}.${pausa}`);
      }
      return true;
    }

    /*
     * Decisão com autor e fundamento. Para divergência de valor:
     * - valor_mantido: a mesma composição volta para o cliente aprovar;
     * - valor_corrigido: nova composição com a mão de obra informada pela equipe.
     */
    function decidir(ctx, { ocorrenciaId, decisao, maoDeObra }) {
      const caso = ctx.s.ocorrencias && ctx.s.ocorrencias[ocorrenciaId];
      if (!caso || caso.status === "resolvida" || !ocorrencias.DECISOES[decisao]) return false;
      const pedido = caso.pedidoId ? pedidoPorId(ctx, caso.pedidoId) : null;
      const fin = financeiro.garantir(ctx.s);
      const fechamento = pedido ? financeiro.fechamentoVigente(fin, pedido.id) : null;
      if (decisao === "valor_corrigido" && !(Number.isFinite(maoDeObra) && maoDeObra > 0)) return false;
      ocorrencias.transicionar(ctx.s, { ocorrenciaId, status: "resolvida", autor: "operador", em: ctx.agora, decisao });
      registrar(ctx, "ocorrencia_resolvida", pedido, { para: decisao });
      const textos = ocorrencias.DECISOES[decisao];
      if (pedido) {
        avisarEquipe(ctx, "cliente", pedido, `Caso ${caso.protocolo}: ${textos.cliente}`);
        avisarEquipe(ctx, "profissional", pedido, `Caso ${caso.protocolo}: ${textos.profissional}`);
      }
      if (pedido && fechamento && pedido.estado === "reserved" && ["valor_mantido", "valor_corrigido"].includes(decisao)) {
        const itens = fechamento.composicao.itens;
        pag().declarar(ctx, pedido, {
          maoDeObra: decisao === "valor_corrigido" ? maoDeObra : itens.maoDeObra / 100,
          materiais: itens.materiais / 100,
        }, "operador");
      }
      return true;
    }

    function conciliar(ctx, divergenciaId) {
      const fin = financeiro.garantir(ctx.s);
      const item = fin.divergencias[divergenciaId];
      if (!item || item.estado !== "aberta") return false;
      item.estado = "resolvida";
      registrar(ctx, "operacao_fim", item.objetoId ? pedidoPorId(ctx, item.objetoId) : null, { para: "conciliada" });
      return true;
    }

    function avisarSemResposta(ctx, pedidoId) {
      const pedido = pedidoPorId(ctx, pedidoId);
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
