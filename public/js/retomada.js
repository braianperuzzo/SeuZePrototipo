"use strict";

/*
 * Retomada do atendimento depois de recarregar (seção 6.9) e dados das telas
 * de conta. As mensagens não são guardadas: o atendimento é reconstruído a
 * partir dos pedidos da conta. Retomar não cria eventos nem pedidos.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const configPadrao = dep("config", "./config.js");
  const clock = dep("clock", "./clock.js");
  const catalogoPadrao = dep("catalogo", "./data/catalogo.js");
  const contasDemo = dep("contasDemo", "./data/contas-demo.js");
  const contas = dep("contas", "./contas.js");
  const model = dep("model", "./model.js");
  const financeiro = dep("financeiro", "./negocio/financeiro.js");
  const ocorrencias = dep("ocorrencias", "./negocio/ocorrencias.js");
  const repositorio = dep("pedidos", "./pedidos.js");

  const DIA_MS = 24 * 3600 * 1000;
  const TIPO_CLIENTE = Object.freeze({ selected: "rascunho", pending: "pendente", countered: "contraproposta", accepted: "aceito", reserved: "reservado" });
  const TIPO_PROFISSIONAL = Object.freeze({ pending: "pendente", countered: "contraproposta", accepted: "aceito", reserved: "reservado" });

  /*
   * Plano de retomada de um perfil: { modo, itens: [{ pedidoId, tipo }] }.
   * modo: "sessao_ativa", "precisa_acesso" (conta com sessão vencida) ou "sem_conta".
   */
  function planejar(sessao, perfil, opcoes = {}) {
    const agora = opcoes.agora;
    const config = opcoes.config || configPadrao;
    const dados = contasDemo.perfis[perfil];
    if (!dados) return { modo: "sem_conta", itens: [] };
    const contaId = contasDemo.contaIdDe(perfil);
    const conta = sessao.contas[contaId] || null;
    let lista;
    let tipos;
    if (dados.tipo === "cliente") {
      lista = sessao.pedidos.filter((pedido) => pedido.clienteId === contaId);
      tipos = TIPO_CLIENTE;
    } else {
      const profissionalId = contasDemo.profissionalIdDe(perfil);
      lista = conta ? sessao.pedidos.filter((pedido) => pedido.profissionalId === profissionalId) : [];
      tipos = TIPO_PROFISSIONAL;
    }
    const itens = [];
    for (const pedido of lista) {
      const casoAtivo = ocorrencias.lista(sessao).some((caso) => caso.pedidoId === pedido.id && caso.status !== "resolvida" && ["divergencia_valor", "servico_incompleto"].includes(caso.motivo));
      if (casoAtivo) itens.push({ pedidoId: pedido.id, tipo: "ocorrencia" });
      else if (dados.tipo === "cliente" && pedido.estado === "draft" && pedido.ofertasAnteriores?.length) itens.push({ pedidoId: pedido.id, tipo: "busca" });
      else if (tipos[pedido.estado]) itens.push({ pedidoId: pedido.id, tipo: tipos[pedido.estado] });
      else if (pedido.estado === "completed") {
        const f = sessao.financeiro && financeiro.fechamentoVigente(sessao.financeiro, pedido.id);
        const recente = agora - (repositorio.concluidoEm(pedido) ?? 0) < 3 * DIA_MS;
        if (f?.estado === "aprovado" && (financeiro.condicoesPendentes(f) || (f.aceitouNovasCondicoes && (f.quitacaoEm == null || recente)))) {
          itens.push({ pedidoId: pedido.id, tipo: "fechamento" });
          continue;
        }
        if (dados.tipo !== "cliente") continue;
        const cobranca = sessao.financeiro && financeiro.cobrancaVigente(sessao.financeiro, pedido.id);
        const faltaPagamento = cobranca && ["pendente", "expirada", "falhou", "cancelada"].includes(cobranca.estado);
        if (faltaPagamento || (pedido.avaliacao === null && recente)) itens.push({ pedidoId: pedido.id, tipo: "avaliar" });
      }
    }
    if (!conta) return { modo: "sem_conta", itens: dados.tipo === "cliente" ? itens.filter((item) => item.tipo === "rascunho") : [] };
    // Sessão no relógio real (D7); sem ele (testes antigos), o da demonstração.
    const ativa = contas.sessaoAtiva(conta, opcoes.agoraReal ?? agora, config, opcoes.abaId || null);
    return { modo: ativa ? "sessao_ativa" : "precisa_acesso", itens };
  }

  function nomeProfissional(lista, id, removido) {
    if (removido) return "profissional removido";
    const pessoa = lista.find((item) => item.id === id);
    return pessoa ? pessoa.nome : "profissional";
  }

  function nomeCliente(sessao, pedido) {
    if (pedido.clienteRemovido || !pedido.clienteId) return "cliente removido";
    const conta = sessao.contas[pedido.clienteId];
    if (conta) return conta.nome;
    const perfil = contasDemo.perfilDaConta(pedido.clienteId);
    return perfil ? contasDemo.perfis[perfil].nomePerfil : "cliente de demonstração";
  }

  function quando(pedido, agora) {
    const vaga = pedido.estado === "countered" ? pedido.vagaProposta : pedido.vaga;
    if (!vaga) return "";
    return `${clock.rotuloDia(vaga.dia, agora)} ${vaga.hora}`;
  }

  const ESTADO = Object.freeze({
    selected: "ainda não enviado", pending: "aguardando resposta", countered: "outro horário proposto", accepted: "aceito, aguardando a reserva",
    reserved: "confirmado", completed: "concluído", cancelled: "cancelado", declined: "recusado",
  });

  function titulo(catalogo, pedido) {
    const problema = catalogo.problema(pedido.problemaId);
    return problema ? problema.titulo : catalogo.categorias[pedido.categoria].nome;
  }

  // Ações possíveis de um pedido em andamento, como mensagem que volta ao chat.
  function acoesDoPedido(pedido, primeiroNome, sessao = {}) {
    const acoes = [];
    if (pedido.estado === "accepted") acoes.push({ tipo: "confirmar", titulo: "Seguir com a reserva", texto: "Quero seguir com a reserva" });
    if (pedido.estado === "countered") acoes.push({ tipo: "aceitar_proposta", titulo: "Aceitar horário", texto: "Serve o novo horário" });
    if (["pending", "countered", "accepted"].includes(pedido.estado) && !pedido.reservaAnterior && !financeiro.preReservaConfirmada(sessao.financeiro || {}, pedido.id)) {
      acoes.push({ tipo: "negociar_valor", titulo: "Negociar valor", texto: "Quero negociar o valor" });
    }
    if (["pending", "countered", "accepted", "reserved", "selected"].includes(pedido.estado)) {
      acoes.push({ tipo: "cancelar", titulo: "Cancelar", texto: `Quero cancelar o pedido com ${primeiroNome}` });
    }
    if (pedido.estado === "reserved") acoes.push({ tipo: "remarcar", titulo: "Remarcar", texto: "Quero remarcar" });
    return acoes;
  }

  /*
   * Dados das telas de "Minha conta" e "Conta do profissional". Recebe a conta
   * e só devolve pedidos em que ela é parte.
   */
  function dadosDaConta(sessao, conta, opcoes = {}) {
    const agora = opcoes.agora;
    const config = opcoes.config || configPadrao;
    const catalogo = opcoes.catalogo || catalogoPadrao;
    const lista = opcoes.profissionais || [];
    const pedidos = repositorio.daConta(sessao.pedidos, conta);
    if (conta.tipo === "cliente") {
      const emAndamento = pedidos.filter((pedido) => model.ativoOuReservado(pedido) && pedido.estado !== "draft").map((pedido) => {
        const profissional = nomeProfissional(lista, pedido.profissionalId, pedido.profissionalRemovido);
        return {
          id: pedido.id, versao: pedido.versao, estado: pedido.estado,
          titulo: `${titulo(catalogo, pedido)} · ${profissional}`,
          descricao: `${quando(pedido, agora)} · ${ESTADO[pedido.estado]}`,
          linhas: [
            catalogo.resumir(pedido.problemaId, pedido.detalhes, pedido.tipo),
            `Quando: ${quando(pedido, agora)}`,
            `Urgência: ${pedido.urgencia === "urgente" ? "sim" : "não"}`,
            `Situação: ${ESTADO[pedido.estado]}`,
            `Estimativa de mão de obra: ${model.formatarMoeda(pedido.estimativa)}`,
            pedido.fotos ? `${pedido.fotos === 1 ? "1 foto enviada" : `${pedido.fotos} fotos enviadas`}, não guardada no navegador` : "Sem fotos",
          ],
          acoes: acoesDoPedido(pedido, profissional.split(" ")[0], sessao),
        };
      });
      const historico = repositorio.historico(sessao.pedidos, conta).map((pedido) => ({
        id: pedido.id,
        titulo: `${titulo(catalogo, pedido)} · ${nomeProfissional(lista, pedido.profissionalId, pedido.profissionalRemovido)}`,
        descricao: pedido.estado === "cancelled"
          ? `${clock.rotuloDia(clock.chaveDia(pedido.atualizadoEm || agora), agora)} · cancelado`
          : `${clock.rotuloDia(clock.chaveDia(pedido.atualizadoEm || agora), agora)} · ${model.formatarMoeda(pedido.valorFinal)} · ${pedido.avaliacao ? `nota ${pedido.avaliacao}` : "sem avaliação"}`,
      }));
      return {
        tipo: "cliente",
        emAndamento,
        historico,
        dados: { nome: conta.nome, regiao: conta.regiao, endereco: config.ENDERECO_DEMONSTRACAO },
        preferencias: { periodo: conta.preferencias.periodo, lembrar: conta.lembrarPreferencias },
      };
    }
    const profissionalId = conta.profissional.id;
    const ganhos = repositorio.ganhosDoMes(sessao.pedidos, profissionalId, agora, config, sessao.financeiro);
    const ajuste = sessao.agenda.ajustes[profissionalId] || null;
    const pessoa = lista.find((item) => item.id === profissionalId);
    const diasAtuais = ajuste && ajuste.dias ? ajuste.dias
      : pessoa ? [1, 2, 3, 4, 5, 6, 0].filter((dia) => (pessoa.agenda[dia] || []).length) : conta.profissional.dias;
    const periodosAtuais = ajuste && ajuste.periodos ? ajuste.periodos : conta.profissional.periodos.length ? conta.profissional.periodos : ["manha", "tarde"];
    return {
      tipo: "profissional",
      pedidos: pedidos.filter((pedido) => model.ativoOuReservado(pedido) && pedido.estado !== "draft").map((pedido) => ({
        id: pedido.id,
        titulo: `${titulo(catalogo, pedido)} · ${nomeCliente(sessao, pedido)}`,
        descricao: `${quando(pedido, agora)} · ${ESTADO[pedido.estado]}`,
      })),
      agenda: { dias: diasAtuais, periodos: periodosAtuais,
        ...Object.fromEntries(Object.entries(ajuste?.datasEspeciais || {}).flatMap(([classe, regra]) => [
          [classe, regra.modo], [`${classe}Valor`, regra.valor ? String(regra.valor / 100).replace(".", ",") : ""],
        ])) },
      ganhos: {
        linhas: ganhos.itens.map(({ pedido, em, valores, repassado }) => `${clock.rotuloDia(clock.chaveDia(em), agora)} · ${titulo(catalogo, pedido)}: ${model.formatarMoeda(valores.valorFinal, true)}, comissão ${model.formatarMoeda(valores.comissao, true)}, líquido estimado ${model.formatarMoeda(valores.liquido, true)} · ${repassado == null ? "sem registro de repasse" : "repasse confirmado " + financeiro.formatar(repassado)}`),
        total: `Total do mês: ${model.formatarMoeda(ganhos.total, true)}. Comissão: ${model.formatarMoeda(ganhos.comissao, true)}. Líquido estimado: ${model.formatarMoeda(ganhos.liquido, true)}.`,
      },
      perfil: {
        nome: conta.nome,
        regioes: conta.profissional.catalogo && pessoa ? [...pessoa.regioes] : [...conta.profissional.regioes],
        valorBase: conta.profissional.catalogo && pessoa ? pessoa.precoReferencia : conta.profissional.valorBase,
        editavel: !conta.profissional.catalogo,
        // V5: recorte das cidades que atende (a tela mostra as cinco cidades dele).
        recorte: (() => { const primeira = (conta.profissional.catalogo && pessoa ? pessoa.regioes : conta.profissional.regioes)[0]; return primeira && catalogo.regioes[primeira] ? catalogo.regioes[primeira].recorte : null; })(),
        situacaoTexto: "Situação do cadastro: " + conta.profissional.situacao.replace(/_/g, " ") + ".",
      },
    };
  }

  const retomada = { planejar, dadosDaConta, acoesDoPedido };
  SeuZe.retomada = retomada;
  if (typeof module === "object" && module.exports) module.exports = retomada;
})(globalThis);
