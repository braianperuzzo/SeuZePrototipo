"use strict";

/*
 * Orquestração da conversa (seção 7.1, passo 4). Funções puras, sem DOM.
 * responder(sessao, entrada, contexto) devolve { sessao, saidas, atualizadas, fluxo }.
 *
 * - Toda ação (texto, toque, Flow, controle de demonstração que age como o
 *   usuário ativo) entra por aqui.
 * - As regras de risco vêm antes de qualquer interpretação.
 * - A interpretação devolve um objeto validado; só os serviços
 *   determinísticos (agenda, model, contas, pedidos) mudam estado.
 * - Toda operação protegida passa por contas.exigirSessao.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const configPadrao = dep("config", "./config.js");
  const clock = dep("clock", "./clock.js");
  const catalogoPadrao = dep("catalogo", "./data/catalogo.js");
  const profissionaisPadrao = dep("profissionais", "./data/profissionais.js");
  const contasDemo = dep("contasDemo", "./data/contas-demo.js");
  const definicoesFlows = dep("definicoesFlows", "./data/flows.js");
  const agenda = dep("agenda", "./agenda.js");
  const model = dep("model", "./model.js");
  const nlu = dep("nlu", "./nlu.js");
  const interpretacao = dep("interpretacao", "./interpretacao.js");
  const contas = dep("contas", "./contas.js");
  const repositorio = dep("pedidos", "./pedidos.js");
  const retomada = dep("retomada", "./retomada.js");
  const motorFlows = dep("flows", "./flows.js");
  const locais = dep("localizacao", "./negocio/localizacao.js");
  const conversaPagamento = dep("conversaPagamento", "./conversa/pagamento.js");
  const conversaOperacao = dep("conversaOperacao", "./conversa/operacao.js");
  const conversaNegociacao = dep("conversaNegociacao", "./conversa/negociacao.js");
  const conversaPro = dep("conversaPro", "./conversa/pro.js");
  const avaliacoesV5 = dep("avaliacoes", "./negocio/avaliacoes.js");
  const eventosV5 = dep("eventos", "./negocio/eventos.js");
  const ocorrenciasV5 = dep("ocorrencias", "./negocio/ocorrencias.js");
  const propostasV5 = dep("propostas", "./negocio/propostas.js");
  const assinaturasV5 = dep("assinaturas", "./negocio/assinaturas.js");
  const financeiroV5 = dep("financeiro", "./negocio/financeiro.js");

  const LIMITES = Object.freeze({ BOTOES: 3, TITULO_BOTAO: 20, ROTULO_LISTA: 20, LINHAS: 10, TITULO_LINHA: 24, DESCRICAO_LINHA: 72 });
  const VENCIDA = "Essa opção era de uma mensagem anterior e não vale mais.";
  const VENCIDA_PRO = "Esse pedido mudou desde essa mensagem. Use a mais recente.";
  const FLOW_ANTIGO = "Esse formulário é de antes. Use o mais recente aqui embaixo.";
  const HORA_MS = 3600 * 1000;
  const MINUTO_MS = 60 * 1000;

  // ---------- Sessão ----------

  // Estado de cada conversa (por perfil). Mensagens e textos ficam só na memória.
  const CAMPOS_CLIENTE = Object.freeze(["atualId", "iniciada", "naoEntendidos", "emergencia", "confirmacao", "aguardandoRelato", "fila", "ultimoProfissional"]);
  const CAMPOS_PRO = Object.freeze(["emergenciaPro", "aguardandoValor", "aguardandoMateriais", "aguardandoContraproposta", "planoProOferecido", "proIniciada"]);

  function conversaClienteVazia() {
    return { atualId: null, iniciada: false, naoEntendidos: 0, emergencia: null, confirmacao: null, aguardandoRelato: null, fila: [], ultimoProfissional: null };
  }

  function conversaProVazia() {
    return { emergenciaPro: null, aguardandoValor: null, aguardandoMateriais: null, aguardandoContraproposta: null, planoProOferecido: false, proIniciada: false };
  }

  function criarSessao() {
    return {
      interfaceId: globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2),
      seq: 0,
      tokenSeq: 0,
      mensagens: [],
      pedidos: [],
      fluxo: {},
      fotos: {},
      fotosDoPedido: {},
      relays: {},
      flowTokens: {},
      flowsAbertos: {},
      contas: {},
      agenda: { ajustes: {}, ocupadas: [] },
      aparelho: { perfilCliente: "bruno", perfilProfissional: "lia", perspectiva: "cliente", relogio: null, pendentes: {}, materializados: [], seq: { pedido: 0 }, tema: "auto", atendimentoId: null },
      conversas: {},
      // Nome, e-mail e ponto de referência digitados nos Flows, por conta: só na memória da aba (N1).
      digitados: {},
      ...conversaClienteVazia(),
      ...conversaProVazia(),
      proAtivo: null,
      perfilMontado: null,
      proMontado: null,
    };
  }

  function clonar(valor) {
    return typeof structuredClone === "function" ? structuredClone(valor) : JSON.parse(JSON.stringify(valor));
  }

  // Põe na sessão o estado da conversa de um perfil de cliente (e guarda o anterior).
  function montarCliente(s, perfil) {
    if (s.perfilMontado === perfil) return;
    if (s.perfilMontado) {
      const guardado = {};
      for (const campo of CAMPOS_CLIENTE) guardado[campo] = s[campo];
      s.conversas[s.perfilMontado] = { ...(s.conversas[s.perfilMontado] || {}), ...guardado };
    }
    const estado = { ...conversaClienteVazia(), ...(s.conversas[perfil] || {}) };
    for (const campo of CAMPOS_CLIENTE) s[campo] = estado[campo];
    s.perfilMontado = perfil;
  }

  function montarPro(s, perfil) {
    if (s.proMontado === perfil) return;
    if (s.proMontado) {
      const guardado = {};
      for (const campo of CAMPOS_PRO) guardado[campo] = s[campo];
      s.conversas[s.proMontado] = { ...(s.conversas[s.proMontado] || {}), ...guardado };
    }
    const estado = { ...conversaProVazia(), ...(s.conversas[perfil] || {}) };
    for (const campo of CAMPOS_PRO) s[campo] = estado[campo];
    s.proMontado = perfil;
    s.proAtivo = contasDemo.profissionalIdDe(perfil);
  }

  // ---------- Contexto de execução ----------

  function criarCtx(sessao, contexto) {
    const config = contexto.config || configPadrao;
    const catalogo = contexto.catalogo || catalogoPadrao;
    const s = clonar(sessao);
    montarCliente(s, s.aparelho.perfilCliente);
    montarPro(s, s.aparelho.perfilProfissional);
    const base = contexto.profissionais || profissionaisPadrao.lista;
    const ctx = {
      s,
      agora: typeof contexto.agora === "number" ? contexto.agora : contexto.agora.getTime(),
      // Relógio real (sessões de acesso). Sem ele (testes antigos), vale o relógio da demonstração.
      agoraReal: typeof contexto.agoraReal === "number" ? contexto.agoraReal : (typeof contexto.agora === "number" ? contexto.agora : contexto.agora.getTime()),
      abaId: contexto.abaId || null,
      // Origem dos eventos de negócio: "seed" quando um cenário monta o estado.
      origemEventos: contexto.origemEventos || null,
      config,
      catalogo,
      base,
      lista: [],
      saidas: [],
      fluxo: null,
      aleatorio: contexto.aleatorio || Math.random,
      simulado: false,
      // V5: pedidos ao provedor de pagamento simulado (a interface responde com eventos).
      provedor: [],
    };
    atualizarLista(ctx);
    return ctx;
  }

  // Lista efetiva: catálogo com ajustes de agenda e profissionais aprovados.
  function atualizarLista(ctx) {
    ctx.lista = agenda.profissionaisEfetivos(ctx.base, ctx.s.contas, ctx.s.agenda.ajustes, ctx.config).map((item) => {
      const notas = avaliacoesV5.reputacao(ctx.s, item);
      return { ...item, avaliacaoSimulada: notas.media, avaliacoesSimuladas: notas.contagem };
    });
  }

  function contextoAgenda(ctx, extra = {}) {
    const excetoPedidoId = extra.excetoPedidoId || null;
    const ocupadas = repositorio.ocupadas(ctx.s.pedidos, ctx.s.agenda.ocupadas, excetoPedidoId);
    for (const proposta of Object.values(ctx.s.propostas || {})) {
      if (proposta.pedidoId !== excetoPedidoId && proposta.estado === "enviada" && proposta.validaAte > ctx.agora && proposta.vaga) {
        const pedido = pedidoPorId(ctx, proposta.pedidoId);
        if (pedido && ["pending", "accepted", "countered"].includes(pedido.estado)) ocupadas.push(proposta.vaga);
      }
    }
    return { agora: ctx.agora, config: ctx.config, profissionais: ctx.lista, catalogo: ctx.catalogo, ocupadas, ...extra };
  }

  function pessoa(ctx, id) {
    return ctx.lista.find((item) => item.id === id) || ctx.base.find((item) => item.id === id) || null;
  }

  function nome(item) {
    return profissionaisPadrao.primeiroNome(item.nome);
  }

  function artigo(item) {
    return item.genero === "f" ? "a" : "o";
  }

  function oNome(item) {
    return `${artigo(item)} ${nome(item)}`;
  }

  function paraONome(item) {
    return `para ${oNome(item)}`;
  }

  function daONome(item) {
    return `${item.genero === "f" ? "da" : "do"} ${nome(item)}`;
  }

  function ela(item) {
    return item.genero === "f" ? "ela" : "ele";
  }

  function capitalizar(texto) {
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  function moeda(valor, centavos = false) {
    return model.formatarMoeda(valor, centavos);
  }

  // Escolha determinística entre variações, pela identificação do pedido (seção 5.1).
  function variar(semente, opcoes) {
    const texto = String(semente || "");
    let soma = 0;
    for (const letra of texto) soma = (soma * 31 + letra.charCodeAt(0)) % 9973;
    return opcoes[soma % opcoes.length];
  }

  // ---------- Perfis e contas ----------

  function perfilCliente(ctx) {
    return ctx.s.perfilMontado;
  }

  function contaIdCliente(ctx) {
    return contasDemo.contaIdDe(perfilCliente(ctx));
  }

  function contaCliente(ctx) {
    return ctx.s.contas[contaIdCliente(ctx)] || null;
  }

  function contaPro(ctx) {
    return ctx.s.contas[contasDemo.contaIdDe(ctx.s.proMontado)] || null;
  }

  function sessaoAtivaCliente(ctx) {
    return contas.sessaoAtiva(contaCliente(ctx), ctx.agoraReal, ctx.config, ctx.abaId);
  }

  // Nome digitado no cadastro (memória da aba) ou o nome do perfil de demonstração.
  // V5: o nome digitado no cadastro fica na conta (D5); o da memória da aba só vale antes de salvar.
  function nomeDaConta(ctx, contaId) {
    const conta = ctx.s.contas[contaId];
    if (conta) return conta.nome;
    const digitado = ctx.s.digitados && ctx.s.digitados[contaId];
    if (digitado && digitado.nome) return digitado.nome;
    const perfil = contasDemo.perfilDaConta(contaId);
    return perfil ? contasDemo.perfis[perfil].nomePerfil : null;
  }

  function nomePerfilCliente(ctx) {
    return nomeDaConta(ctx, contaIdCliente(ctx)) || contasDemo.perfis[perfilCliente(ctx)].nomePerfil;
  }

  function primeiroNomeCliente(ctx) {
    return nomePerfilCliente(ctx).split(" ")[0];
  }

  // "o Bruno", "a Mariana" ou "o cliente" (C10: artigo pelo gênero do perfil, como nos profissionais).
  function oCliente(ctx, pedido) {
    const nome = nomeClienteDoPedido(ctx, pedido);
    const perfil = pedido && contasDemo.perfilDaConta(pedido.clienteId);
    if (!perfil || nome === "cliente removido" || nome === "cliente de demonstração") return "o cliente";
    return `${contasDemo.perfis[perfil].genero === "f" ? "a" : "o"} ${nome}`;
  }

  function aoCliente(ctx, pedido) {
    const texto = oCliente(ctx, pedido);
    return texto.startsWith("a ") ? `à ${texto.slice(2)}` : `ao ${texto.slice(2)}`;
  }

  function eleCliente(ctx, pedido) {
    return oCliente(ctx, pedido).startsWith("a ") ? "ela" : "ele";
  }

  function nomeClienteDoPedido(ctx, pedido) {
    if (pedido.clienteRemovido || !pedido.clienteId) return "cliente removido";
    const nome = nomeDaConta(ctx, pedido.clienteId);
    return nome ? nome.split(" ")[0] : "cliente de demonstração";
  }

  // Guarda na memória da aba o que foi digitado no Flow; nunca vai para o armazenamento.
  function guardarDigitados(ctx, contaId, resposta) {
    const anterior = ctx.s.digitados[contaId] || {};
    ctx.s.digitados = {
      ...ctx.s.digitados,
      [contaId]: {
        nome: resposta.nome || anterior.nome || "",
        email: resposta.email !== undefined ? resposta.email : (anterior.email || ""),
        referencia: resposta.referencia !== undefined ? resposta.referencia : (anterior.referencia || ""),
      },
    };
  }

  // ---------- Mensagens ----------

  function emitir(ctx, base) {
    ctx.s.seq += 1;
    const id = `m${ctx.s.interfaceId}-${ctx.s.seq}`;
    const conversa = base.conversa || "cliente";
    const mensagem = {
      id,
      conversa,
      perfil: conversa === "cliente" ? perfilCliente(ctx) : null,
      profissionalId: null,
      autor: "ze",
      tipo: "texto",
      texto: "",
      em: ctx.agora,
      status: null,
      acoes: [],
      vinculo: null,
      usada: false,
      escolhida: null,
      exibida: false,
      ...base,
    };
    if (mensagem.autor !== "ze" && !mensagem.status) mensagem.status = "enviada";
    if (mensagem.vinculo?.fila) mensagem.vinculo = { fila: JSON.stringify(ctx.s.fila) };
    mensagem.acoes = (base.acoes || []).map((acao, indice) => ({ id: `${id}a${indice + 1}`, ...acao }));
    if (mensagem.lista) {
      let indice = 0;
      mensagem.lista = {
        ...mensagem.lista,
        secoes: mensagem.lista.secoes.map((secao) => ({
          titulo: secao.titulo || "",
          acoes: secao.linhas.map(() => {
            indice += 1;
            return `${id}a${indice}`;
          }),
        })),
      };
    }
    ctx.s.mensagens.push(mensagem);
    ctx.saidas.push(mensagem);
    return mensagem;
  }

  function ze(ctx, texto, extra = {}) {
    return emitir(ctx, { texto, ...extra });
  }

  function zeBotoes(ctx, texto, botoes, vinculo, extra = {}) {
    return emitir(ctx, { tipo: "botoes", texto, acoes: botoes, vinculo, ...extra });
  }

  function zeLista(ctx, texto, rotulo, secoes, vinculo, extra = {}) {
    const acoes = [];
    for (const secao of secoes) for (const linha of secao.linhas) acoes.push(linha);
    return emitir(ctx, { tipo: "lista", texto, acoes, lista: { rotulo, titulo: extra.tituloLista || rotulo, secoes }, vinculo, ...extra });
  }

  function proMsg(ctx, profissionalId, texto, extra = {}) {
    return emitir(ctx, { conversa: "profissional", profissionalId, texto, ...extra });
  }

  function proBotoes(ctx, profissionalId, texto, botoes, vinculo, extra = {}) {
    return emitir(ctx, { conversa: "profissional", profissionalId, tipo: "botoes", texto, acoes: botoes, vinculo, ...extra });
  }

  function proLista(ctx, profissionalId, texto, rotulo, secoes, vinculo) {
    const acoes = [];
    for (const secao of secoes) for (const linha of secao.linhas) acoes.push(linha);
    return emitir(ctx, { conversa: "profissional", profissionalId, tipo: "lista", texto, acoes, lista: { rotulo, titulo: rotulo, secoes }, vinculo });
  }

  function eco(ctx, conversa, texto, extra = {}) {
    return emitir(ctx, {
      conversa,
      profissionalId: conversa === "profissional" ? ctx.s.proAtivo : null,
      autor: conversa === "profissional" ? "profissional" : "cliente",
      texto,
      ...extra,
    });
  }

  // Aviso central no estilo dos avisos de sistema do WhatsApp.
  function avisoSistema(ctx, conversa, texto, extra = {}) {
    return emitir(ctx, { conversa, profissionalId: conversa === "profissional" ? ctx.s.proAtivo : null, autor: "sistema", tipo: "aviso", texto, ...extra });
  }

  function vinculoPedido(p, estados, extra = {}) {
    return { pedidoId: p.id, versao: p.versao, estadosValidos: estados, ...extra };
  }

  function novoToken(ctx, prefixo = "t") {
    ctx.s.tokenSeq += 1;
    return `${prefixo}${ctx.s.interfaceId}-${ctx.s.tokenSeq}`;
  }

  // Executa algo na conversa do cliente dono do pedido (pode ser outro perfil de cliente).
  function naConversaDe(ctx, pedido, funcao) {
    const perfil = pedido && contasDemo.perfilDaConta(pedido.clienteId);
    const anterior = ctx.s.perfilMontado;
    if (!perfil || perfil === anterior) return funcao();
    montarCliente(ctx.s, perfil);
    try {
      return funcao();
    } finally {
      montarCliente(ctx.s, anterior);
    }
  }

  // ---------- Pedidos ----------

  function atual(ctx) {
    const pedido = ctx.s.pedidos.find((item) => item.id === ctx.s.atualId) || null;
    return pedido && pedido.clienteId === contaIdCliente(ctx) ? pedido : null;
  }

  function pedidoPorId(ctx, id) {
    return ctx.s.pedidos.find((item) => item.id === id) || null;
  }

  function meus(ctx) {
    const id = contaIdCliente(ctx);
    return ctx.s.pedidos.filter((item) => item.clienteId === id);
  }

  // Grava o pedido na sessão; registra evento quando o estado muda.
  /*
   * Instrumentação (V5): transições do pedido viram eventos de negócio, com
   * a origem certa (participante, automação do modo individual ou cenário).
   */
  const EVENTO_DO_ESTADO = Object.freeze({ selected: "profissional_selecionado", pending: "pedido_enviado", accepted: "aceite", declined: "recusa", reserved: "reserva", cancelled: "cancelamento" });
  function registrarEvento(ctx, tipo, pedido, extra = {}) {
    return eventosV5.registrar(ctx.s, {
      ...extra,
      vaga: pedido?.vaga, classeData: extra.classeData || pedido?.vaga?.classeData, tipo, pedidoId: pedido ? pedido.id : null, papel: extra.papel || null, origem: extra.origem || (ctx.simulado ? "automacao" : (ctx.origemEventos || "participante")),
      categoria: pedido ? pedido.categoria : null, municipioId: pedido ? pedido.regiao : null, de: extra.de || null, para: extra.para || null,
      metodo: extra.metodo || null, emReal: ctx.agoraReal, emDemo: ctx.agora, valor: Number.isInteger(extra.valor) ? extra.valor : null,
    });
  }

  function salvar(ctx, pedido, por = "sistema") {
    const anterior = pedidoPorId(ctx, pedido.id);
    let final = pedido;
    const h = anterior && ctx.s.financeiro && financeiroV5.preReservaDoPedido(ctx.s.financeiro, pedido.id);
    if (h?.estado === "vigente" && (pedido.versao !== h.versaoPedido || !["accepted", "countered"].includes(pedido.estado))) {
      financeiroV5.encerrarPreReserva(ctx.s.financeiro, pedido.id, "cancelada", ctx.agora);
      registrarEvento(ctx, "pre_reserva_cancelada", pedido, { holdId: h.id, obrigacaoId: h.obrigacaoId, finalidade: "sinal", para: "cancelada" });
    }
    const voltouAReserva = anterior?.reservaAnterior && pedido.estado === "reserved" && pedido.vaga.inicio === anterior.reservaAnterior.vaga.inicio;
    const voltouAoPedido = anterior?.estado === "countered" && pedido.estado === "pending";
    if (anterior && anterior.estado !== pedido.estado && EVENTO_DO_ESTADO[pedido.estado] && !voltouAReserva && !voltouAoPedido) {
      registrarEvento(ctx, anterior.reservaAnterior && pedido.estado === "reserved" ? "remarcacao" : EVENTO_DO_ESTADO[pedido.estado], pedido, { origem: por === "provedor" ? "provedor" : null,
        papel: por === "profissional" ? "profissional" : por === "cliente" ? "cliente" : null, de: anterior.estado, para: pedido.estado });
    }
    if (anterior && anterior.estado !== pedido.estado) final = model.comEvento(pedido, pedido.estado, ctx.agora, por);
    else if (anterior && anterior !== pedido) final = model.criarPedido(pedido.id, { ...pedido, atualizadoEm: ctx.agora });
    if (anterior && (!["pending", "accepted", "countered"].includes(final.estado) || anterior.profissionalId !== final.profissionalId)) {
      propostasV5.encerrar(ctx.s, final.id, ctx.agora);
    }
    const oferta = ctx.s.fluxo[pedido.id]?.oferta;
    if (oferta && anterior?.versao === oferta.versao && final.versao !== oferta.versao && ctx.s.contas[final.clienteId]) {
      final = model.criarPedido(final.id, { ...final, ofertasAnteriores: [...(anterior.ofertasAnteriores || []), oferta] });
    }
    ctx.s.pedidos = ctx.s.pedidos.map((item) => (item.id === final.id ? final : item));
    if (anterior && anterior.estado !== "cancelled" && final.estado === "cancelled" && h?.estado === "confirmada"
        && ctx.agora < (anterior.reservaAnterior?.vaga || anterior.vaga).inicio) {
      pag().solicitarDevolucoes(ctx, final, { cancelamento: true, autor: por === "profissional" ? contaPro(ctx)?.id : final.clienteId });
    }
    return final;
  }

  function fluxo(ctx, pedido) {
    if (!ctx.s.fluxo[pedido.id]) {
      ctx.s.fluxo[pedido.id] = {
        etapa: "problema", contextoPerguntado: false, ambiguoPerguntado: false, opcoes: [], excluir: [], ordem: "padrao", preferir: null,
        aguardandoAlteracao: false, avaliando: false, regiaoPerguntada: false, fotoPedida: false, personalizado: [],
      };
    }
    return ctx.s.fluxo[pedido.id];
  }

  function novoPedido(ctx, dados = {}) {
    ctx.s.aparelho.seq.pedido += 1;
    const numero = ctx.s.aparelho.seq.pedido;
    const id = `P${numero}`;
    const pedido = model.criarPedido(id, {
      chave: `${contaIdCliente(ctx)}-${numero}`, clienteId: contaIdCliente(ctx), exigeSinal: ctx.origemEventos !== "seed", criadoEm: ctx.agora, atualizadoEm: ctx.agora, ...dados,
    });
    ctx.s.pedidos.push(pedido);
    ctx.s.atualId = pedido.id;
    fluxo(ctx, pedido);
    registrarEvento(ctx, "pedido_criado", pedido, { papel: "cliente" });
    return pedido;
  }

  function pedidoComDados(pedido) {
    return Boolean(pedido && (pedido.categoria || pedido.problemaId));
  }

  function ativos(ctx) {
    return meus(ctx).filter((item) => model.ativoOuReservado(item) && (pedidoComDados(item) || item.estado !== "draft"));
  }

  function enviadoAoProfissional(pedido) {
    return ["pending", "countered", "accepted", "reserved"].includes(pedido.estado);
  }

  // ---------- Leitura de mensagens ----------
  // A orquestração só recebe a saída validada da interpretação (seção 7.1);
  // as regras de risco vêm antes, por interpretacao.avaliarRisco.

  const NOMES_INTENCAO = { pedido: "dados", pergunta_valor: "preco" };

  function camposDe(saida, indice = 0) {
    const pedido = saida.pedidos[indice] || { quando: {} };
    const ambiguidade = indice === 0 ? saida.ambiguidades.find((item) => item.campo === "problema") : null;
    const preferencia = {};
    for (const [campo, valor] of Object.entries(pedido.quando || {})) if (valor && campo !== "alternativas") preferencia[campo] = valor;
    const alternativas = Array.isArray((pedido.quando || {}).alternativas) ? pedido.quando.alternativas.map((item) => {
      const limpo = {};
      for (const [campo, valor] of Object.entries(item)) if (valor) limpo[campo] = valor;
      return limpo;
    }) : null;
    return {
      alternativas,
      categoria: pedido.categoria || null,
      problemaId: pedido.problemaId || null,
      ambiguo: ambiguidade ? ambiguidade.opcoes : null,
      servicoTermo: Boolean(pedido.categoria || pedido.problemaId || ambiguidade),
      tipo: pedido.tipo || null,
      detalhes: pedido.detalhes || [],
      urgencia: pedido.urgencia === true ? "urgente" : pedido.urgencia === false ? "normal" : null,
      sinal: saida.sinal,
      regiao: pedido.regiao || null,
      bairro: pedido.bairro || null,
      preferencia,
      escolha: saida.escolha,
      correcao: saida.correcoes.length > 0,
    };
  }

  function pedidoParaInterpretar(pedido) {
    if (!pedido || !pedidoComDados(pedido)) return null;
    return {
      categoria: pedido.categoria, problemaId: pedido.problemaId, regiao: pedido.regiao,
      urgencia: pedido.urgencia === "urgente" ? true : pedido.urgencia === "normal" ? false : null, quando: { ...pedido.preferencia },
    };
  }

  // Contexto da interpretação: com sessão ativa, inclui a conta (histórico, região, preferências).
  function contextoInterpretacao(ctx, conversa) {
    const pedido = conversa === "cliente" ? atual(ctx) : null;
    const contexto = {
      agora: ctx.agora, config: ctx.config, profissionais: ctx.lista, etapa: etapaParaNlu(ctx),
      pedido: pedidoParaInterpretar(pedido), ultimoProfissional: ctx.s.ultimoProfissional,
    };
    if (conversa === "cliente" && sessaoAtivaCliente(ctx)) {
      const conta = contaCliente(ctx);
      contexto.conta = {
        regiao: conta.regiao,
        historico: repositorio.historico(ctx.s.pedidos, conta).filter((item) => item.estado === "completed").map((item) => ({
          pedidoId: item.id, profissionalId: item.profissionalId, problemaId: item.problemaId, categoria: item.categoria,
          concluidoEm: repositorio.concluidoEm(item), avaliacao: item.avaliacao,
        })),
      };
    }
    return contexto;
  }

  function analisar(ctx, texto, conversa = "cliente") {
    const risco = interpretacao.avaliarRisco(texto);
    const saida = interpretacao.interpretar(texto, contextoInterpretacao(ctx, conversa));
    const corrigido = saida.normalizado;
    let tipo = saida.intencoes[0].tipo;
    if (tipo === "reordenar") tipo = "reordenar";
    const intencao = risco ? { nome: "emergencia", tipo: risco } : { nome: NOMES_INTENCAO[tipo] || tipo };
    if (intencao.nome === "nao_atendido") intencao.servico = saida.servicoNaoAtendido;
    return {
      original: String(texto ?? ""), corrigido, pergunta: saida.pergunta, palavras: corrigido ? corrigido.split(" ").length : 0,
      intencao, campos: comCidadeDaConta(ctx, camposDe(saida), conversa), interpretacao: saida, tipos: saida.intencoes.map((item) => item.tipo),
    };
  }

  /*
   * V5 (D6): bairro dito sem cidade ("no Centro") usa a cidade da conta,
   * quando a pessoa tem conta com cidade e sessão ativa. Sem cidade
   * conhecida, o Seu Zé pergunta (Centro sozinho pede cidade).
   */
  function comCidadeDaConta(ctx, campos, conversa) {
    if (conversa !== "cliente" || !campos.bairro || campos.regiao) return campos;
    const pedido = atual(ctx);
    if (pedido && pedido.regiao && model.emAndamento(pedido) && pedido.estado === "draft") return campos;
    const conta = contaCliente(ctx);
    if (!conta || !conta.regiao || !sessaoAtivaCliente(ctx)) return campos;
    return { ...campos, regiao: conta.regiao };
  }

  function temDados(campos) {
    return Boolean(campos.categoria || campos.problemaId || campos.ambiguo || campos.servicoTermo || campos.regiao || campos.bairro
      || campos.urgencia || campos.sinal || Object.keys(campos.preferencia).length);
  }

  const NAO_PROBLEMA = ["emergencia", "cancelar", "trocar_profissional", "alterar", "status", "como_funciona", "preco",
    "novo_pedido", "humano", "nao_atendido", "saudacao", "agradecimento", "despedida", "historico", "minha_conta", "precisa_acesso",
    "comissao", "plano_pro", "ganhos", "agenda", "cadastro_profissional", "detalhes", "reordenar", "avaliar"];

  function aceitaComoProblema(analise) {
    if (NAO_PROBLEMA.includes(analise.intencao.nome)) return false;
    const { campos } = analise;
    if (!campos.servicoTermo && analise.palavras < 3) return false;
    if (analise.pergunta && !campos.servicoTermo) return false;
    return true;
  }

  function temCampoMaterial(campos) {
    return Boolean(campos.regiao || campos.categoria || campos.problemaId || campos.urgencia || Object.keys(campos.preferencia || {}).length);
  }

  // ---------- Guarda de sessão e comandos pendentes (seção 6.5) ----------

  const MOTIVO_FLOW = {
    enviar_pedido: (ctx, extra) => `Pra eu mandar o pedido ${extra.para || ""}, confirme que é você. Leva poucos segundos.`.replace("  ", " "),
    confirmar: () => "Pra confirmar o atendimento, confirme que é você. Leva poucos segundos.",
    aceitar_contraproposta: () => "Pra aceitar o novo horário, confirme que é você. Leva poucos segundos.",
    cancelar: () => "Pra cancelar, confirme que é você. Leva poucos segundos.",
    trocar_profissional: () => "Pra mudar o pedido já enviado, confirme que é você. Leva poucos segundos.",
    remarcar: () => "Pra mudar o pedido já enviado, confirme que é você. Leva poucos segundos.",
    avaliar: () => "Pra registrar sua avaliação, confirme que é você. Leva poucos segundos.",
    relatar_problema: () => "Pra registrar o que aconteceu, confirme que é você. Leva poucos segundos.",
    responder_profissional: () => "Pra eu passar sua resposta ao profissional, confirme que é você. Leva poucos segundos.",
    usar_endereco_salvo: () => "Pra usar seu endereço salvo, confirme que é você. Leva poucos segundos.",
    ver_historico: () => "Pra ver seu histórico, confirme que é você. Leva poucos segundos.",
    repetir_servico: () => "Pra repetir um serviço, confirme que é você. Leva poucos segundos.",
    mesmo_profissional: () => "Pra eu achar quem te atendeu da última vez, confirme que é você. Leva poucos segundos.",
    abrir_conta: () => "Pra abrir sua conta, confirme que é você. Leva poucos segundos.",
    editar_dados: () => "Pra mudar seus dados, confirme que é você. Leva poucos segundos.",
    excluir_dados: () => "Pra excluir seus dados, confirme que é você. Leva poucos segundos.",
    aceitar: () => "Pra aceitar o pedido, confirme que é você. Leva poucos segundos.",
    recusar: () => "Pra responder o pedido, confirme que é você. Leva poucos segundos.",
    propor_horario: () => "Pra propor outro horário, confirme que é você. Leva poucos segundos.",
    perguntar_cliente: () => "Pra eu passar sua pergunta ao cliente, confirme que é você. Leva poucos segundos.",
    concluir: () => "Pra marcar o serviço como concluído, confirme que é você. Leva poucos segundos.",
    informar_valor: () => "Pra informar o valor final, confirme que é você. Leva poucos segundos.",
    ver_endereco: () => "Pra ver o endereço do cliente, confirme que é você. Leva poucos segundos.",
    ver_ganhos: () => "Pra ver seus ganhos, confirme que é você. Leva poucos segundos.",
    editar_agenda: () => "Pra mexer na sua agenda, confirme que é você. Leva poucos segundos.",
    editar_perfil: () => "Pra mexer no seu perfil, confirme que é você. Leva poucos segundos.",
    abrir_conta_pro: () => "Pra abrir sua conta, confirme que é você. Leva poucos segundos.",
    excluir_dados_pro: () => "Pra excluir seus dados, confirme que é você. Leva poucos segundos.",
  };

  function conversaDaOperacao(operacao) {
    return contas.OPERACOES.profissional.includes(operacao) ? "profissional" : "cliente";
  }

  /*
   * Passa a operação pelo guarda único. Se negar, guarda o comando como
   * pendente (só o último vale) e abre o Flow adequado, com o motivo.
   * Devolve true quando pode seguir.
   */
  function exigir(ctx, operacao, comando, pedido = null, extra = {}) {
    const conversa = conversaDaOperacao(operacao);
    const perfil = conversa === "cliente" ? perfilCliente(ctx) : ctx.s.proMontado;
    const contaId = contasDemo.contaIdDe(perfil);
    const resultado = contas.exigirSessao(ctx.s, contaId, operacao, ctx.agoraReal, { config: ctx.config, pedido, abaId: ctx.abaId });
    if (resultado.ok) return true;
    if (resultado.motivo === "sem_permissao" || resultado.motivo === "operacao_desconhecida") {
      const texto = "Esse pedido não é desta conta, então não posso fazer isso por aqui.";
      if (conversa === "cliente") ze(ctx, texto);
      else proMsg(ctx, ctx.s.proAtivo, texto);
      return false;
    }
    ctx.s.aparelho.pendentes[contaId] = {
      comando: { ...comando }, contaId, pedidoId: pedido ? pedido.id : null, versaoPedido: pedido ? pedido.versao : null,
      estadoPedido: pedido?.estado || null,
      criadoEm: ctx.agora, proposito: resultado.motivo === "sem_conta" ? (conversa === "cliente" ? "cadastro_cliente" : "cadastro_profissional") : "acesso",
      operacao,
    };
    if (resultado.motivo === "sem_conta") {
      if (conversa === "cliente") abrirCadastroCliente(ctx, extra);
      else abrirCadastroProfissional(ctx);
      return false;
    }
    abrirAcesso(ctx, conversa, (MOTIVO_FLOW[operacao] || (() => "Confirme que é você. Leva poucos segundos."))(ctx, extra), resultado.motivo);
    return false;
  }

  function pendenteDe(ctx, contaId) {
    const pendente = ctx.s.aparelho.pendentes[contaId];
    if (!pendente) return null;
    if (ctx.agora - pendente.criadoEm > ctx.config.PENDENTE_MIN * MINUTO_MS || pendente.criadoEm > ctx.agora) return null;
    return pendente;
  }

  // ---------- Abertura de Flows (seção 6.6) ----------

  function abrirFlow(ctx, conversa, flowId, texto, botao, dadosIniciais, vinculo = null, extra = {}) {
    const perfil = conversa === "cliente" ? perfilCliente(ctx) : ctx.s.proMontado;
    const proposito = `${flowId}:${perfil}`;
    const pendente = ctx.s.aparelho.pendentes[contasDemo.contaIdDe(perfil)];
    // O token liga a autenticação à pendência desta conta. O vínculo do
    // pedido pertence ao comando e será revalidado depois de autenticar.
    const token = novoToken(ctx, "f");
    ctx.s.flowTokens[proposito] = token;
    const retomaPendente = pendente?.proposito === flowId;
    if (retomaPendente) pendente.flowToken = token;
    ctx.s.flowsAbertos[token] = { flowId, perfil, conversa, proposito, criadoEm: ctx.agora, vinculo, retomaPendente, acessoPorEmail: extra.acessoPorEmail === true, comandoValor: extra.comandoValor,
      telaInicial: extra.telaInicial || null };
    return emitir(ctx, {
      conversa,
      profissionalId: conversa === "profissional" ? ctx.s.proAtivo : null,
      tipo: "flow",
      texto,
      acoes: [{ titulo: botao, comando: { tipo: "abrir_flow" } }],
      flow: { id: flowId, token, dadosIniciais: dadosIniciais || {}, telaInicial: extra.telaInicial || null, semVolta: extra.semVolta === true },
      vinculo,
    });
  }

  const opcoesValor = (opcoes) => Object.entries(opcoes).map(([id, titulo]) => ({ id, titulo }));

  function vinculoValorValido(ctx, pedido, comando) {
    if (!pedido) return false;
    if (comando.tipo === "reabrir_divergencia") {
      const caso = ctx.s.ocorrencias[comando.ocorrenciaId];
      return caso?.status === "resolvida" && caso.pedidoId === pedido.id && (caso.versao ?? 0) === comando.versaoCaso
        && !ocorrenciasV5.financeiraDoPedido(ctx.s, pedido.id)
        && financeiroV5.fechamentoVigente(ctx.s.financeiro, pedido.id)?.id === comando.fechamentoId;
    }
    return pag().atualPara(ctx, pedido, comando);
  }

  /*
   * Contestação do valor. Quando a realização já foi confirmada e a composição
   * só aguarda regularização, o mesmo formulário abre direto na tela de
   * solicitação de revisão: o botão do cartão é o próprio "Solicitar revisão".
   */
  function abrirContestacao(ctx, conversa, pedido, comando, reabertura = null, texto = null) {
    if (!pedido) return;
    const fechamento = financeiroV5.fechamentoVigente(financeiroV5.garantir(ctx.s), pedido.id);
    if (!fechamento) return;
    const revisao = !reabertura && conversa === "cliente" && pag().aguardaSolicitacaoRevisao(ctx, pedido);
    const total = financeiroV5.formatar(fechamento.composicao.total);
    const resumo = reabertura ? `Reabrir protocolo ${reabertura.protocolo} · pedido ${pedido.id}`
      : revisao && fechamento.acordado != null ? `Pedido ${pedido.id} · combinado: ${financeiroV5.formatar(fechamento.acordado)} · valor apresentado: ${total}`
        : `Pedido ${pedido.id} · valor apresentado: ${total}`;
    const comandoValor = reabertura ? { tipo: "reabrir_divergencia", ocorrenciaId: reabertura.id, versaoCaso: reabertura.versao ?? 0, fechamentoId: fechamento.id } : comando;
    const item = pessoa(ctx, pedido.profissionalId);
    const quem = item ? capitalizar(oNome(item)) : "O profissional";
    const destino = `${quem} vai receber esta solicitação para corrigir ou justificar os valores. Depois você confere a resposta e decide se aceita.`;
    abrirFlow(ctx, conversa, "contestacao_valor", texto || resumo, reabertura ? "Informar motivo" : revisao ? "Solicitar revisão" : "Contestar valor",
      { resumo, destino, reabertura: Boolean(reabertura), motivos: opcoesValor(ocorrenciasV5.MOTIVOS_VALOR) },
      vinculoPedido(pedido, ["reserved", "completed"]), { comandoValor, ...(revisao ? { telaInicial: "revisao", semVolta: true } : {}) });
  }

  function abrirCadastroCliente(ctx, extra = {}) {
    const pedido = atual(ctx);
    const item = pedido && pedido.profissionalId ? pessoa(ctx, pedido.profissionalId) : null;
    const texto = item
      ? `Para pedir ${paraONome(item)}, preciso criar sua conta. É uma tela só e já vem preenchida.`
      : "Para isso, preciso criar sua conta. É uma tela só e já vem preenchida.";
    abrirFlow(ctx, "cliente", "cadastro_cliente", texto, "Fazer cadastro", {
      whatsapp: contasDemo.whatsappFicticio(perfilCliente(ctx)), nome: contasDemo.perfis[perfilCliente(ctx)].nomePerfil,
      regiao: (pedido && pedido.regiao) || null,
    });
  }

  function abrirCadastroProfissional(ctx, sugestao = {}) {
    const dadosDemo = ctx.s.proMontado === "prestador" ? {} : {
      whatsapp: contasDemo.whatsappFicticio(ctx.s.proMontado), nome: contasDemo.perfis[ctx.s.proMontado].nomePerfil,
    };
    abrirFlow(ctx, "profissional", "cadastro_profissional",
      "Que bom! São 4 telas rápidas: seus dados, o que você faz, onde e quando, e valor.", "Fazer cadastro", { ...dadosDemo, ...sugestao });
  }

  function abrirAcesso(ctx, conversa, texto, motivo) {
    const perfil = conversa === "cliente" ? perfilCliente(ctx) : ctx.s.proMontado;
    const conta = ctx.s.contas[contasDemo.contaIdDe(perfil)];
    const dados = {
      conta: `Conta de ${nomeDaConta(ctx, conta.id)} · WhatsApp terminado em ${contasDemo.perfis[perfil].numero}`,
      email: conta.email || "",
      bloqueadaAte: conta.bloqueadaAte && conta.bloqueadaAte > ctx.agoraReal ? clock.hora(conta.bloqueadaAte) : null,
    };
    const final = motivo === "bloqueada" ? `${texto} Muitas tentativas: dá para tentar de novo às ${dados.bloqueadaAte}.` : texto;
    // Conta de fábrica sem senha (D5): só o coordenador restaura o acesso, em Controles.
    abrirFlow(ctx, conversa, "acesso", final, "Entrar", dados, null, conta.credencial ? {} : { telaInicial: "sem_senha", semVolta: true });
  }

  // ---------- Textos ----------

  const NOME_CURTO = Object.freeze({
    torneira: "a torneira", vazamento: "o vazamento", descarga: "a descarga", entupimento: "o entupimento", registro: "o registro",
    chuveiro_vazando: "o chuveiro", tomada: "a tomada", interruptor: "o interruptor", luminaria: "a luminária",
    chuveiro_eletrico: "o chuveiro", disjuntor: "o disjuntor", ventilador: "o ventilador", prateleira: "a prateleira",
    porta: "a porta", fechadura: "a fechadura", cortina: "a cortina", tv: "o suporte de TV", movel: "o móvel", quadro: "o quadro",
    varal: "o varal",
  });

  function regiaoDe(ctx, id) {
    return ctx.catalogo.regioes[id];
  }

  /*
   * Onde é o serviço, em texto (V5, D6): "no Centro de Caxias do Sul",
   * "em Timbó, bairro Velha" ou "em Curitiba". Bairro só o que a pessoa disse.
   */
  function lugarDe(ctx, pedido) {
    const regiao = regiaoDe(ctx, pedido.regiao);
    if (!regiao) return "";
    if (pedido.bairro === "Centro") return `no Centro de ${regiao.nome}`;
    if (pedido.bairro) return `${regiao.em}, bairro ${pedido.bairro}`;
    return regiao.em;
  }

  // Recorte da rodada (ambiente RS, SC ou PR), se houver.
  function recorteDaRodada(ctx) {
    const ambiente = ctx.s.rodada && ctx.s.rodada.ambiente;
    return ambiente && ctx.catalogo.recortes[ambiente] ? ambiente : null;
  }

  const TEXTO_RECORTES = "Caxias do Sul e Serra Gaúcha, Timbó e região, e Curitiba e região";

  /*
   * Pergunta a cidade. Com recorte conhecido, lista as cinco cidades dele;
   * sem, três botões de região e depois a lista. A pessoa também pode escrever.
   */
  function perguntarCidade(ctx, texto, vinculo, recorte = recorteDaRodada(ctx)) {
    if (recorte) {
      zeLista(ctx, texto, "Ver cidades", cidadesLista(ctx, recorte), vinculo);
      return;
    }
    zeBotoes(ctx, texto, ctx.catalogo.ordemRecortes.map((id) => ({ titulo: ctx.catalogo.recortes[id].curto.slice(0, 20), comando: { tipo: "recorte", recorte: id } })), vinculo);
  }

  // "a torneira", "o chuveiro" ou "o serviço"
  function problemaCurto(ctx, pedido) {
    return NOME_CURTO[pedido.problemaId] || "o serviço";
  }

  // "para a torneira" / "para o serviço de hidráulica"
  function paraProblema(ctx, pedido) {
    if (NOME_CURTO[pedido.problemaId]) return `para ${NOME_CURTO[pedido.problemaId]}`;
    return `para o serviço de ${ctx.catalogo.categorias[pedido.categoria].minuscula}`;
  }

  function resumoProblema(ctx, pedido) {
    return ctx.catalogo.resumir(pedido.problemaId, pedido.detalhes, pedido.tipo);
  }

  function quandoPreferencia(ctx, pedido) {
    if (pedido.urgencia === "urgente") return "o horário mais cedo";
    const { dia, periodo, horario, depoisDe, antesDe } = pedido.preferencia;
    const partes = [];
    if (dia) partes.push(clock.descreverDia(dia, ctx.agora));
    if (horario) partes.push(`às ${horario}`);
    else {
      if (periodo === "noite") partes.push("à noite");
      else if (periodo && !depoisDe && !antesDe) partes.push(agenda.periodoEm(periodo));
      if (depoisDe) partes.push(`depois das ${depoisDe}`);
      if (antesDe) partes.push(`antes das ${antesDe}`);
    }
    if (!partes.length) return "os próximos dias";
    if (!dia) partes.push("nos próximos dias");
    return partes.join(" ");
  }

  function quandoTexto(ctx, pedido) {
    const texto = quandoPreferencia(ctx, pedido);
    if (texto === "o horário mais cedo") return "o quanto antes";
    return texto === "os próximos dias" ? "nos próximos dias" : texto;
  }

  // "amanhã 14:00" ou "sexta 14:00" nas linhas de opção.
  function vagaCurta(ctx, vaga) {
    return `${clock.descreverDia(vaga.dia, ctx.agora).split(",")[0]} ${vaga.hora}`;
  }

  function valores(ctx, pedido) {
    return model.calcularValores(pedido, ctx.config);
  }

  function profissionalPlural(ctx, categoria, quantidade, item) {
    const dados = ctx.catalogo.categorias[categoria];
    if (quantidade > 1) return `${quantidade} ${dados.plural}`;
    if (categoria === "hidraulica") return item && item.genero === "f" ? "1 encanadora" : "1 encanador";
    return `1 ${dados.profissional}`;
  }

  function estadoTexto(estado) {
    return {
      draft: "ainda não enviado", selected: "ainda não enviado", pending: "aguardando resposta", countered: "outro horário proposto",
      accepted: "aceito, aguardando a reserva", declined: "recusado", reserved: "confirmado", completed: "concluído", cancelled: "cancelado",
    }[estado];
  }

  function fraseStatus(ctx) {
    const pedido = atual(ctx);
    const outros = ativos(ctx).filter((item) => !pedido || item.id !== pedido.id);
    let frase;
    if (!pedido || (!pedidoComDados(pedido) && pedido.estado === "draft")) {
      frase = outros.length ? "" : "Você ainda não tem nenhum pedido. Me conta o que está acontecendo aí.";
    } else {
      const item = pessoa(ctx, pedido.profissionalId);
      switch (pedido.estado) {
        case "draft":
          frase = ["opcoes", "sem_opcoes"].includes(fluxo(ctx, pedido).etapa)
            ? "Seu pedido ainda não foi enviado. Falta escolher um profissional."
            : "Seu pedido ainda não foi enviado. Ainda falta uma informação.";
          break;
        case "selected":
          frase = `Você estava pedindo ${paraONome(item)}, mas o pedido ainda não foi enviado.`;
          break;
        case "pending":
          frase = `Seu pedido ${paraONome(item)} (${problemaCurto(ctx, pedido).replace(/^(a|o) /, "")}, ${agenda.descreverVaga(pedido.vaga, ctx.agora)}) está esperando a resposta ${item.genero === "f" ? "dela" : "dele"}. Nada está reservado ainda.`;
          break;
        case "countered":
          frase = `${capitalizar(oNome(item))} propôs outro horário: ${agenda.descreverVaga(pedido.vagaProposta, ctx.agora)}. Falta você responder.`;
          break;
        case "accepted":
          frase = `${capitalizar(oNome(item))} aceitou. ${pedido.exigeSinal && !pedido.reservaAnterior ? "O horário fica garantido após o pagamento do sinal." : "Você já pode seguir com a reserva."}`;
          break;
        case "declined":
          frase = `${capitalizar(oNome(item))} não pôde atender. Você pode escolher outra opção.`;
          break;
        case "reserved":
          frase = `Está confirmado com ${oNome(item)}, ${agenda.descreverVaga(pedido.vaga, ctx.agora)}.`;
          break;
        case "completed":
          frase = `O serviço com ${oNome(item)} foi concluído.`;
          break;
        default:
          frase = "Seu último pedido foi cancelado.";
      }
    }
    for (const outro of outros.slice(0, 2)) {
      const item = pessoa(ctx, outro.profissionalId);
      if (!item) continue;
      const vaga = outro.estado === "countered" ? outro.vagaProposta : outro.vaga;
      frase += `${frase ? " " : ""}Com ${oNome(item)}: ${estadoTexto(outro.estado)}${vaga ? `, ${agenda.descreverVaga(vaga, ctx.agora)}` : ""}.`;
    }
    return frase || "Você ainda não tem nenhum pedido. Me conta o que está acontecendo aí.";
  }

  // ---------- Etapas do cliente (seções 5.2 a 5.6) ----------

  function temQuando(pedido) {
    return pedido.urgencia === "urgente" || Object.values(pedido.preferencia).some(Boolean);
  }

  function respondeuContexto(pedido, chave) {
    const dados = catalogoPadrao.contexto[chave];
    if (chave === "alcance" && pedido.detalhes.includes("aquecendo")) return true;
    return dados ? dados.respostas.some((resposta) => pedido.detalhes.includes(resposta.id)) : true;
  }

  // Pergunta de contexto do pedido: mancha de umidade pergunta se está molhada, não a vazão (10.3).
  function contextoDoPedido(ctx, pedido) {
    const problema = ctx.catalogo.problema(pedido.problemaId);
    if (!problema || !problema.contexto) return null;
    if (problema.contexto === "vazao" && pedido.detalhes.includes("umidade")) return "umidade";
    return problema.contexto;
  }

  function proximaEtapa(ctx, pedido) {
    const estado = fluxo(ctx, pedido);
    if (estado.ambiguo && !pedido.problemaId) return "ambiguo";
    if (!pedido.categoria && !pedido.problemaId) return "problema";
    if (!pedido.problemaId) return "categoria_problema";
    const chaveContexto = contextoDoPedido(ctx, pedido);
    if (chaveContexto && !estado.contextoPerguntado && !respondeuContexto(pedido, chaveContexto)) return "contexto";
    if (!pedido.regiao && !temQuando(pedido)) return "regiao_quando";
    if (!pedido.regiao) return "regiao";
    if (!temQuando(pedido)) return "quando";
    return "buscar";
  }

  function listaServicos(ctx) {
    return ctx.catalogo.ordemCategorias.map((id) => ({
      titulo: ctx.catalogo.categorias[id].nome,
      linhas: ctx.catalogo.servicosComuns[id].map((problemaId) => {
        const problema = ctx.catalogo.problema(problemaId);
        return { titulo: problema.titulo, descricao: problema.descricao, comando: { tipo: "servico", problemaId } };
      }),
    }));
  }

  function cidadesLista(ctx, recorte) {
    return [{
      titulo: ctx.catalogo.recortes[recorte].curto,
      linhas: ctx.catalogo.regioesDoRecorte(recorte).map((id) => ({
        titulo: ctx.catalogo.regioes[id].nome,
        descricao: ctx.catalogo.regioes[id].rotulo,
        comando: { tipo: "regiao", regiao: id },
      })),
    }];
  }

  function escolhaDeProblemas(ctx, opcoes) {
    const chave = [...opcoes].sort().join("|");
    const dados = ctx.catalogo.escolhas[chave];
    const ids = opcoes.slice(0, 3);
    if (dados) return { pergunta: dados.pergunta, botoes: ids.map((id) => ({ titulo: dados.rotulos[id] || ctx.catalogo.problema(id).titulo.slice(0, 20), id })) };
    const titulos = ids.map((id) => ctx.catalogo.problema(id).titulo.toLowerCase());
    const pergunta = `É ${titulos.slice(0, -1).join(", ")} ou ${titulos[titulos.length - 1]}?`;
    return { pergunta: capitalizar(pergunta), botoes: ids.map((id) => ({ titulo: ctx.catalogo.problema(id).titulo.slice(0, 20), id })) };
  }

  function temEnderecoSalvo(ctx) {
    const conta = contaCliente(ctx);
    return Boolean(conta && conta.regiao && sessaoAtivaCliente(ctx));
  }

  function perguntar(ctx, pedido, etapa, prefixo = "") {
    const estado = fluxo(ctx, pedido);
    estado.etapa = etapa;
    const vinculo = vinculoPedido(pedido, ["draft"], { etapa });
    const comPrefixo = (texto) => `${prefixo}${texto}`;
    switch (etapa) {
      case "problema":
        // V5: se a pessoa já disse onde é, o Seu Zé confirma o lugar antes de perguntar o problema.
        if (pedido.regiao && !prefixo.includes(regiaoDe(ctx, pedido.regiao).nome)) {
          ze(ctx, comPrefixo(`Anotei: ${lugarDe(ctx, pedido)}. Me conta o que está acontecendo aí? Por exemplo: torneira pingando ou tomada sem energia.`));
          break;
        }
        if (estado.fotoPedida) ze(ctx, comPrefixo("Se puder, manda uma foto. Se preferir, me conta o que está acontecendo."));
        else ze(ctx, comPrefixo(`Me conta o que está acontecendo. Por exemplo: ${pedido.categoria ? ctx.catalogo.exemploPorCategoria[pedido.categoria] : "torneira pingando, tomada sem energia ou porta arrastando"}.`));
        break;
      case "ambiguo": {
        estado.ambiguoPerguntado = true;
        const escolha = escolhaDeProblemas(ctx, estado.ambiguo);
        zeBotoes(ctx, comPrefixo(escolha.pergunta), escolha.botoes.map((botao) => ({ titulo: botao.titulo, comando: { tipo: "ambiguo", problemaId: botao.id } })), vinculo);
        break;
      }
      case "categoria_problema": {
        const dados = ctx.catalogo.perguntaPorCategoria[pedido.categoria];
        zeBotoes(ctx, comPrefixo(dados.pergunta), dados.opcoes.map((id) => ({
          titulo: dados.rotulos[id], comando: { tipo: "ambiguo", problemaId: id },
        })), vinculo);
        break;
      }
      case "contexto": {
        estado.contextoPerguntado = true;
        const chave = contextoDoPedido(ctx, pedido);
        const dados = ctx.catalogo.contexto[chave];
        zeBotoes(ctx, comPrefixo(dados.pergunta), dados.respostas.map((resposta) => ({ titulo: resposta.titulo, comando: { tipo: "contexto", resposta: resposta.id } })), vinculo);
        break;
      }
      case "regiao_quando":
        estado.regiaoPerguntada = true;
        if (ctx.foraDaArea) {
          responderForaDaArea(ctx, ctx.foraDaArea, prefixo);
          ctx.foraDaArea = null;
          estado.etapa = "regiao";
          break;
        }
        if (temEnderecoSalvo(ctx)) {
          zeBotoes(ctx, comPrefixo(`É no endereço de sempre, ${regiaoDe(ctx, contaCliente(ctx).regiao).em}? E quando fica bom pra você?`), [
            { titulo: "Usar meu endereço", comando: { tipo: "usar_endereco" } },
          ], vinculo);
        } else {
          emitir(ctx, {
            tipo: "pedido_localizacao",
            texto: comPrefixo(pedido.bairro
              ? `É no ${pedido.bairro} de qual cidade? E quando fica bom pra você? Por exemplo: Caxias do Sul, amanhã à tarde.`
              : "Em qual cidade e bairro, e quando fica bom pra você? Por exemplo: Centro de Timbó, amanhã à tarde."),
            acoes: [{ titulo: "Enviar localização", comando: { tipo: "abrir_localizacao" } }],
            vinculo,
          });
        }
        break;
      case "regiao":
        estado.regiaoPerguntada = true;
        if (ctx.foraDaArea) {
          responderForaDaArea(ctx, ctx.foraDaArea, prefixo);
          ctx.foraDaArea = null;
          break;
        }
        if (temEnderecoSalvo(ctx)) {
          zeBotoes(ctx, comPrefixo(`É no endereço de sempre, ${regiaoDe(ctx, contaCliente(ctx).regiao).em}?`), [{ titulo: "Usar meu endereço", comando: { tipo: "usar_endereco" } }], vinculo);
        } else {
          emitir(ctx, {
            tipo: "pedido_localizacao",
            texto: comPrefixo(pedido.bairro
              ? `É no ${pedido.bairro} de qual cidade? Pode escrever o nome ou tocar em Enviar localização.`
              : "É para qual cidade? Pode escrever o nome ou tocar em Enviar localização."),
            acoes: [{ titulo: "Enviar localização", comando: { tipo: "abrir_localizacao" } }],
            vinculo,
          });
        }
        break;
      case "quando": {
        const dias = agenda.diasComVaga(pedido, contextoAgenda(ctx));
        if (!dias.length) {
          ze(ctx, comPrefixo(`Não tenho horários livres nos próximos dias ${lugarDe(ctx, pedido) || "nessa cidade"}. Quer tentar outra cidade?`));
          estado.etapa = "regiao";
          break;
        }
        const descricao = (periodos) => (periodos.length === 2 ? "Manhã e tarde" : periodos[0] === "manha" ? "Só de manhã" : "Só à tarde");
        zeLista(ctx, comPrefixo("Quando fica bom pra você?"), "Ver dias", [{
          titulo: "Dias com horário livre",
          linhas: [
            { titulo: "O quanto antes", descricao: "O primeiro horário livre", comando: { tipo: "urgencia", urgente: true } },
            ...dias.slice(0, 6).map((item) => ({ titulo: clock.rotuloDia(item.dia, ctx.agora), descricao: descricao(item.periodos), comando: { tipo: "dia", dia: item.dia } })),
          ],
        }], vinculo);
        break;
      }
      case "buscar":
        buscar(ctx, pedido, { prefixo });
        break;
      default:
        break;
    }
  }

  function avancar(ctx, pedido, prefixo = "") {
    const extra = ajustarForaDoHorario(ctx, pedido);
    const atualizado = pedidoPorId(ctx, pedido.id);
    perguntar(ctx, atualizado, proximaEtapa(ctx, atualizado), `${prefixo}${extra}`);
  }

  /*
   * Horário fora do atendimento da demonstração (10.3): explica o horário e
   * troca a preferência pelo próximo período possível, que a pessoa pode mudar.
   */
  function ajustarForaDoHorario(ctx, pedido) {
    const atualizado = pedidoPorId(ctx, pedido.id);
    if (!atualizado || atualizado.urgencia === "urgente") return "";
    const p = atualizado.preferencia;
    const minutos = (hora) => clock.minutos(hora);
    const inicio = ctx.config.PERIODOS.manha.inicio;
    const fim = ctx.config.PERIODOS.tarde.fim;
    let pedido2 = null;
    let quando = null;
    if (p.periodo === "noite" || (p.depoisDe && minutos(p.depoisDe) >= minutos(fim)) || (p.horario && minutos(p.horario) >= minutos(fim))) {
      quando = p.horario ? `às ${p.horario}` : p.depoisDe ? `depois das ${p.depoisDe}` : "à noite";
      const base = p.dia || clock.chaveDia(ctx.agora);
      pedido2 = { dia: clock.somarDias(base, 1), periodo: "manha", horario: null, depoisDe: null, antesDe: null };
    } else if ((p.horario && minutos(p.horario) < minutos(inicio)) || (p.antesDe && minutos(p.antesDe) <= minutos(inicio))) {
      quando = p.horario ? `às ${p.horario}` : `antes das ${p.antesDe}`;
      pedido2 = { dia: p.dia || null, periodo: "manha", horario: null, depoisDe: null, antesDe: null };
    }
    if (!pedido2) return "";
    salvar(ctx, model.alterar(atualizado, { preferencia: pedido2, urgencia: "normal" }).pedido);
    const novo = quandoTexto(ctx, pedidoPorId(ctx, atualizado.id));
    return `Os atendimentos vão das ${inicio} às ${fim}, então ${quando} não tenho ninguém. Vou procurar ${novo}. `;
  }

  // Monta o patch a partir dos campos extraídos. Campo já preenchido só muda com correção ou na etapa dele.
  function patchDeCampos(pedido, campos, opcoes = {}) {
    const sobrescrever = new Set(opcoes.sobrescrever || []);
    const correcao = Boolean(opcoes.correcao);
    const pode = (campo, atualValor) => atualValor === null || atualValor === undefined || atualValor === "" || correcao || sobrescrever.has(campo);
    const patch = {};
    if (campos.categoria && pode("categoria", pedido.categoria) && campos.categoria !== pedido.categoria) {
      patch.categoria = campos.categoria;
      patch.problemaId = campos.problemaId || null;
    }
    if (campos.problemaId && (pode("problemaId", pedido.problemaId) || patch.categoria)) {
      patch.problemaId = campos.problemaId;
      if (!patch.categoria && !pedido.categoria) patch.categoria = catalogoPadrao.problema(campos.problemaId).categoria;
    }
    if (campos.tipo && (pode("tipo", pedido.tipo) || patch.categoria)) patch.tipo = campos.tipo;
    if (campos.detalhes && campos.detalhes.length) {
      const juntos = [...new Set([...pedido.detalhes, ...campos.detalhes])];
      if (juntos.length !== pedido.detalhes.length) patch.detalhes = juntos.slice(0, 8);
    }
    if (campos.urgencia && pode("urgencia", pedido.urgencia)) patch.urgencia = campos.urgencia;
    if (campos.regiao && pode("regiao", pedido.regiao)) patch.regiao = campos.regiao;
    // Bairro dito pela pessoa (V5): acompanha a cidade; trocar de cidade sem dizer bairro limpa o anterior.
    if (campos.bairro) patch.bairro = campos.bairro;
    else if (patch.regiao && patch.regiao !== pedido.regiao) patch.bairro = null;
    const preferencia = {};
    const novos = campos.preferencia || {};
    for (const campo of model.CAMPOS_PREFERENCIA) {
      if (novos[campo] && pode(campo, pedido.preferencia[campo])) preferencia[campo] = novos[campo];
    }
    const mudouHorario = Object.keys(preferencia).length > 0;
    if (mudouHorario && (correcao || sobrescrever.size)) {
      if (preferencia.periodo || preferencia.horario || preferencia.depoisDe || preferencia.antesDe) {
        for (const campo of ["periodo", "horario", "depoisDe", "antesDe"]) {
          if (!preferencia[campo] && pedido.preferencia[campo]) preferencia[campo] = null;
        }
      }
    }
    if (mudouHorario) patch.preferencia = preferencia;
    if (mudouHorario && pedido.urgencia === "urgente" && !campos.urgencia && (correcao || sobrescrever.size)) patch.urgencia = "normal";
    if (mudouHorario && pedido.urgencia === null && !campos.urgencia) patch.urgencia = "normal";
    return patch;
  }

  function descreverMudanca(ctx, antes, depois, campos) {
    const partes = [];
    if (campos.some((campo) => ["dia", "periodo", "horario", "depoisDe", "antesDe"].includes(campo))) partes.push(quandoTexto(ctx, depois));
    if (campos.includes("regiao")) partes.push(regiaoDe(ctx, depois.regiao).nome);
    if (campos.includes("categoria")) partes.push(ctx.catalogo.categorias[depois.categoria].minuscula);
    if (campos.includes("urgencia") && depois.urgencia === "urgente") partes.push("o quanto antes");
    if (!partes.length) return "Certo, atualizei o pedido.";
    return `Certo, mudei para ${partes.join(" e ")}.`;
  }

  function nomeCampos(campos) {
    const nomes = [];
    const mapa = { dia: "o dia", periodo: "o período", horario: "o horário", depoisDe: "o horário", antesDe: "o horário", regiao: "a região", categoria: "o serviço", problemaId: "o serviço", tipo: "o tipo de serviço", urgencia: "a urgência", profissionalId: "o profissional" };
    for (const campo of campos) {
      const nomeCampo = mapa[campo];
      if (nomeCampo && !nomes.includes(nomeCampo)) nomes.push(nomeCampo);
    }
    if (nomes.length <= 1) return nomes[0] || "o pedido";
    return `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
  }

  // ---------- Busca e mensagem de opções (seção 5.4) ----------

  function botaoPedir(ctx, item, opcoes) {
    const primeiro = nome(item);
    const repetido = opcoes.filter((outro) => nome(pessoa(ctx, outro.profissionalId)) === primeiro).length > 1;
    const sobrenome = item.nome.split(" ").slice(-1)[0];
    const rotulo = repetido ? `${primeiro} ${sobrenome.charAt(0)}.` : primeiro;
    return `Pedir ${item.genero === "f" ? "à" : "ao"} ${rotulo}`.slice(0, LIMITES.TITULO_BOTAO);
  }

  // A amostra exibida inclui avaliações de origem e notas publicadas nesta rodada.
  function linhaAvaliacao(item, curta = true) {
    if (item.avaliacaoSimulada === null || item.avaliacaoSimulada === undefined) return item.genero === "f" ? "nova no Seu Zé" : "novo no Seu Zé";
    const nota = item.avaliacaoSimulada.toFixed(1).replace(".", ",");
    return curta ? `⭐ ${nota} (${item.avaliacoesSimuladas})` : `⭐ ${nota} em ${item.avaliacoesSimuladas} avaliações · ${item.servicosSimulados} serviços`;
  }

  function especialidadeRelevante(ctx, item, pedido) {
    const problema = pedido.problemaId && ctx.catalogo.problema(pedido.problemaId);
    if (!problema || !problema.especialidade || !item.especialidades.includes(problema.especialidade)) return "";
    return (ctx.catalogo.especialidades[problema.especialidade] || "").slice(0, 30);
  }

  const CADASTROS_HABILITADOS = / Cadastro habilitado:$/;

  /*
   * Mensagem de opções curta (10.6): cabe com a saudação em 375 x 812 e
   * mantém avaliação, experiência, horário, estimativa e verificação.
   */
  function textoOpcoes(ctx, pedido, opcoes, cabecalho) {
    const regiao = regiaoDe(ctx, pedido.regiao);
    const primeiro = pessoa(ctx, opcoes[0].profissionalId);
    const quantos = profissionalPlural(ctx, pedido.categoria, opcoes.length, primeiro);
    const quando = quandoPreferencia(ctx, pedido);
    const linhas = [];
    const personalizado = fluxo(ctx, pedido).personalizado || [];
    const onde = personalizado.includes("regiao") && !pedido.bairro ? `no seu endereço, ${regiao.em}` : lugarDe(ctx, pedido);
    const intro = cabecalho || `Achei ${quantos} ${paraProblema(ctx, pedido)}, ${onde}, ${quando === "o horário mais cedo" ? "com o horário mais cedo" : quando}.`;
    linhas.push(`${intro} Cadastro habilitado:`);
    // O dia só aparece na linha quando muda em relação ao que a primeira frase já disse.
    const mesmoDia = pedido.preferencia.dia && opcoes.every((opcao) => opcao.vaga.dia === pedido.preferencia.dia);
    const especialidades = opcoes.map((opcao) => especialidadeRelevante(ctx, pessoa(ctx, opcao.profissionalId), pedido));
    const todasIguais = especialidades.every((valor) => valor === especialidades[0]);
    opcoes.forEach((opcao, indice) => {
      const item = pessoa(ctx, opcao.profissionalId);
      const anos = item.anosExperiencia ? ` · ${item.anosExperiencia} anos` : "";
      const segunda = [mesmoDia ? opcao.vaga.hora : vagaCurta(ctx, opcao.vaga), moeda(opcao.estimativa)];
      if (especialidades[indice] && !todasIguais) segunda.push(especialidades[indice]);
      linhas.push("", `*${item.nome}* ${linhaAvaliacao(item)}${anos}`, segunda.join(" · ") + (opcao.vaga.acrescimoData || opcao.vaga.feriado === "ficticio" ? conversaNegociacao.resumoData(opcao.vaga) : ""));
    });
    linhas.push("", "Valores: estimativa de mão de obra, sem materiais. Tocar no nome envia o pedido. O sinal confirma a reserva após o aceite.");
    return linhas.join("\n");
  }

  function mensagemOpcoes(ctx, pedido, opcoes, cabecalho, retomando = false) {
    fluxo(ctx, pedido).oferta = { versao: pedido.versao, regiao: pedido.regiao, em: ctx.agora,
      opcoes: opcoes.map(({ vaga, estimativa }) => ({ vaga, estimativa })) };
    if (!retomando) registrarEvento(ctx, "oferta_exibida", pedido, { papel: "cliente" });
    const botoes = opcoes.map((opcao) => ({
      titulo: botaoPedir(ctx, pessoa(ctx, opcao.profissionalId), opcoes),
      comando: { tipo: "escolher", profissionalId: opcao.profissionalId, vaga: opcao.vaga, estimativa: opcao.estimativa },
    }));
    if (opcoes.length < 3) botoes.push({ titulo: "Outro horário", comando: { tipo: "outro_horario_cliente" } });
    return zeBotoes(ctx, textoOpcoes(ctx, pedido, opcoes, cabecalho), botoes, vinculoPedido(pedido, ["draft", "declined", "selected"], { etapa: "opcoes" }),
      { longa: true, opcoes: true });
  }

  const SAUDACAO_NOVO = "Oi! Eu sou o Seu Zé 👋";
  const SAUDACAO_CLIENTE = "Oi! Sou o Seu Zé 👋 Posso ajudar a contratar um serviço para sua casa.";
  const SAUDACAO_PROFISSIONAL = "Oi! Sou o Seu Zé 👋 Aqui você oferece serviços e acompanha seus pedidos.";

  function mesmaOpcao(opcao, comando) {
    return Boolean(opcao.vaga) && opcao.profissionalId === comando.profissionalId && opcao.vaga.inicio === comando.vaga?.inicio && opcao.estimativa === comando.estimativa;
  }

  function atualizarOpcoes(ctx, pedido, opcoes) {
    fluxo(ctx, pedido).opcoes = opcoes;
    for (const mensagem of ctx.s.mensagens) {
      if (mensagem.usada || mensagem.vinculo?.pedidoId !== pedido.id || mensagem.vinculo.versao !== pedido.versao) continue;
      for (const acao of mensagem.acoes) {
        if (acao.comando.tipo === "escolher" && !opcoes.some((o) => mesmaOpcao(o, acao.comando))) acao.substituida = true;
      }
    }
  }

  function buscar(ctx, pedidoInicial, opcoesIniciais = {}) {
    let pedido = pedidoInicial;
    let opcoes = opcoesIniciais;
    if (ctx.s.emergencia) {
      lembrarEmergencia(ctx);
      return;
    }
    const ajuste = !opcoes.retomada && ajustarForaDoHorario(ctx, pedido);
    if (ajuste) {
      pedido = pedidoPorId(ctx, pedido.id);
      opcoes = { ...opcoes, prefixo: `${opcoes.prefixo || ""}${ajuste}` };
    }
    const estado = fluxo(ctx, pedido);
    if (!opcoes.retomada && pedido.categoria && pedido.regiao) {
      registrarEvento(ctx, "pedido_qualificado", pedido, { papel: "cliente", chave: pedido.id });
    }
    if (opcoes.ordem) estado.ordem = opcoes.ordem;
    let resultado = agenda.buscar(pedido, contextoAgenda(ctx, { ordem: estado.ordem, excluir: [...estado.excluir], preferir: opcoes.preferir || estado.preferir || null }));
    // Alternativas ditas pela pessoa ("sábado de manhã ou depois das 17h"): tenta a próxima quando a primeira não tem vaga.
    const alternativas = estado.alternativas || [];
    if (!resultado.length && alternativas.length > 1 && !opcoes.intro) {
      for (const alternativa of alternativas.slice(1)) {
        const tentativa = model.alterar(pedido, { preferencia: { dia: null, periodo: null, horario: null, depoisDe: null, antesDe: null, ...alternativa } }).pedido;
        const achados = agenda.buscar(tentativa, contextoAgenda(ctx, { ordem: estado.ordem, excluir: [...estado.excluir], preferir: opcoes.preferir || estado.preferir || null }));
        if (achados.length) {
          const antes = quandoTexto(ctx, pedido);
          pedido = salvar(ctx, tentativa);
          resultado = achados;
          opcoes = { ...opcoes, prefixo: `${opcoes.prefixo || ""}Para ${antes} não achei ninguém, então fui para a outra opção que você deu. ` };
          break;
        }
      }
      estado.alternativas = [];
    }
    atualizarOpcoes(ctx, pedido, resultado);
    estado.etapa = "opcoes";
    const prefixo = opcoes.prefixo || "";
    if (!resultado.length) {
      estado.etapa = "sem_opcoes";
      if (!opcoes.retomada) registrarEvento(ctx, "sem_oferta", pedido, { papel: "cliente", motivo: ctx.lista.some((p) => p.ativo && p.categoria === pedido.categoria && p.regioes.includes(pedido.regiao)) ? "sem_vaga_compativel" : "sem_cobertura" });
      const quando = quandoTexto(ctx, pedido);
      const alternativas = agenda.alternativas(pedido, contextoAgenda(ctx, { excluir: [...estado.excluir] }));
      const inicio = `${prefixo}${opcoes.intro ? `${opcoes.intro} ` : ""}Não encontrei ninguém livre ${quando}${pedido.regiao ? ` ${lugarDe(ctx, pedido)}` : ""}.`;
      if (!alternativas.length) {
        ze(ctx, `${inicio} Nos próximos dias também não tenho horário nessa região. Se quiser, me diga outra região.`);
        return;
      }
      zeBotoes(ctx, `${inicio} Tenho estes horários livres; se preferir, escreva outro dia.`, alternativas.map((alternativa) => ({
        titulo: alternativa.titulo.slice(0, LIMITES.TITULO_BOTAO), comando: { tipo: "alternativa", dia: alternativa.dia, periodo: alternativa.periodo },
      })), vinculoPedido(pedido, ["draft", "declined"]));
      return;
    }
    let cabecalho = null;
    if (opcoes.intro) cabecalho = `${opcoes.intro}`;
    else if (opcoes.reordenado) cabecalho = { preco: "Ordenei pelo menor valor estimado:", cedo: "Ordenei pelo horário mais cedo:", avaliacao: "Ordenei pela melhor avaliação:" }[estado.ordem] || null;
    if (opcoes.saudacaoNome) {
      const intro = textoOpcoes(ctx, pedido, resultado, null).split("\n")[0];
      cabecalho = `Oi, ${primeiroNomeCliente(ctx)}! ${intro.replace(CADASTROS_HABILITADOS, "")}`;
    }
    // 7.5: personalização sempre explícita no texto.
    const preferido = estado.preferir && pessoa(ctx, estado.preferir);
    if (preferido && !opcoes.intro && !opcoes.reordenado) {
      const intro = (cabecalho || textoOpcoes(ctx, pedido, resultado, null).split("\n")[0]).replace(CADASTROS_HABILITADOS, "");
      const nota = resultado[0].profissionalId === preferido.id
        ? `${capitalizar(oNome(preferido))}, que te atendeu da última vez, está em primeiro.`
        : `${capitalizar(oNome(preferido))}, que te atendeu da última vez, não tem horário nesse período.`;
      cabecalho = `${intro} ${nota}`;
    }
    if (prefixo && !cabecalho) {
      const intro = textoOpcoes(ctx, pedido, resultado, null).split("\n")[0].replace(CADASTROS_HABILITADOS, "");
      cabecalho = `${prefixo}${intro}`;
    } else if (prefixo) cabecalho = `${prefixo}${cabecalho}`;
    mensagemOpcoes(ctx, pedido, resultado, cabecalho, opcoes.retomada);
  }

  /*
   * D12c: depois de uma busca sem oferta, a continuidade ("o conserto
   * continua em Rio dos Cedros, o que posso fazer?") mantém serviço, cidade e
   * horário e diz o que a pessoa pode fazer. A cobertura vem do cadastro.
   * Não cria pedido, reserva ou cobrança nem registra outro sem_oferta.
   */
  function orientarSemOferta(ctx, pedido, prefixo = "") {
    const estado = fluxo(ctx, pedido);
    const regiao = regiaoDe(ctx, pedido.regiao);
    const categoria = ctx.catalogo.categorias[pedido.categoria];
    const inicio = `${prefixo}Seu pedido continua ${paraProblema(ctx, pedido)}${regiao ? ` ${lugarDe(ctx, pedido)}` : ""}, ${quandoTexto(ctx, pedido)}. Ainda não enviei a ninguém e nada foi cobrado.`;
    const cobre = (id) => ctx.lista.some((item) => item.ativo !== false && item.categoria === pedido.categoria && item.regioes.includes(id));
    if (regiao && categoria && !cobre(pedido.regiao)) {
      const juntar = (lista) => (lista.length > 1 ? `${lista.slice(0, -1).join(", ")} e ${lista[lista.length - 1]}` : lista[0]);
      const outras = ctx.catalogo.regioesDoRecorte(regiao.recorte).filter((id) => id !== pedido.regiao && cobre(id)).map((id) => regiaoDe(ctx, id).nome);
      const vizinhas = outras.length ? ` Na mesma região, há profissionais de ${categoria.minuscula} cadastrados em ${juntar(outras)}, com vaga conforme a agenda.` : "";
      zeBotoes(ctx, `${inicio} Por enquanto, não tenho profissional de ${categoria.minuscula} cadastrado ${regiao.em}, então outro dia ou horário não muda o resultado.${vizinhas} Se o serviço for em outra cidade, me diga qual. Se preferir, fale com a equipe da ZeTech.`, [
        { titulo: "Falar com a equipe", comando: { tipo: "falar_equipe" } },
      ], null);
      return;
    }
    const alternativas = agenda.alternativas(pedido, contextoAgenda(ctx, { excluir: [...estado.excluir] }));
    if (alternativas.length) {
      zeBotoes(ctx, `${inicio} Não achei horário livre nesse período. Toque num destes horários ou escreva outro dia.`, alternativas.map((alternativa) => ({
        titulo: alternativa.titulo.slice(0, LIMITES.TITULO_BOTAO), comando: { tipo: "alternativa", dia: alternativa.dia, periodo: alternativa.periodo },
      })), vinculoPedido(pedido, ["draft", "declined"]));
      return;
    }
    ze(ctx, `${inicio} Nos próximos dias também não tenho horário nessa região. Você pode escrever outro dia ou outra cidade.`);
  }

  // Sem oferta, repetir o serviço ou a cidade não altera o pedido: a resposta é a orientação.
  function jaEstaAssim(ctx, pedido) {
    if (pedido.estado === "draft" && fluxo(ctx, pedido).etapa === "sem_opcoes") orientarSemOferta(ctx, pedido);
    else ze(ctx, "Isso já está assim no pedido.");
  }

  // Detalhes de um profissional, a pedido do cliente (até 6 linhas, com o botão de pedir).
  function detalhes(ctx, pedido, profissionalId) {
    const item = pessoa(ctx, profissionalId);
    const opcao = pedido ? (fluxo(ctx, pedido).opcoes || []).find((itemOpcao) => itemOpcao.profissionalId === profissionalId) : null;
    const faz = item.especialidades.map((chave) => ctx.catalogo.especialidades[chave]).filter(Boolean);
    const linhas = [
      `*${item.nome}* ${linhaAvaliacao(item, false)}`,
      `Faz: ${faz.length > 1 ? `${faz.slice(0, -1).join(", ")} e ${faz[faz.length - 1]}` : faz.join("")}`,
      `${item.anosExperiencia ? `${item.anosExperiencia} anos de experiência · ` : ""}cadastro habilitado`,
    ];
    // Perfil ampliado do Pro: só mais informação nos detalhes; nunca muda a ordem das opções.
    const perfilPro = planoPro().apresentacao(ctx, item);
    if (perfilPro) linhas.push(perfilPro);
    if (opcao) {
      linhas.push(`Para o seu pedido: ${vagaCurta(ctx, opcao.vaga)} · estimativa de ${moeda(opcao.estimativa)}`);
      linhas.push(`Por que indiquei: ${opcao.motivo}`);
      ctx.s.ultimoProfissional = item.id;
      zeBotoes(ctx, linhas.join("\n"), [{
        titulo: botaoPedir(ctx, item, fluxo(ctx, pedido).opcoes),
        comando: { tipo: "escolher", profissionalId: item.id, vaga: opcao.vaga, estimativa: opcao.estimativa },
      }], vinculoPedido(pedido, ["draft", "declined", "selected"], { etapa: "opcoes" }), { avatar: { iniciais: profissionaisPadrao.iniciais(item.nome), cor: item.cor }, longa: true });
      return;
    }
    ctx.s.ultimoProfissional = item.id;
    ze(ctx, linhas.join("\n"), { avatar: { iniciais: profissionaisPadrao.iniciais(item.nome), cor: item.cor }, longa: true });
  }

  // D1: escolher já envia o pedido, depois do guarda de sessão.
  function escolher(ctx, pedido, opcao) {
    if (ctx.s.emergencia) {
      lembrarEmergencia(ctx);
      return;
    }
    const contexto = contextoAgenda(ctx, { excetoPedidoId: pedido.id });
    const item = pessoa(ctx, opcao.profissionalId);
    if (!item || item.precoReferencia !== opcao.estimativa || !agenda.vagaLivre(opcao.vaga, contexto, pedido)) {
      zeBotoes(ctx, "Essa oferta mudou. Quer consultar os horários disponíveis?", [
        { titulo: "Ver outras opções", comando: { tipo: "ver_outras" } },
      ], vinculoPedido(pedido, [pedido.estado]));
      return;
    }
    if (pedido.estado === "selected" && !mesmaOpcao(pedido, opcao)) {
      pedido = salvar(ctx, model.verOutras(pedido));
    }
    const escolhido = pedido.estado === "selected" ? pedido : model.escolher(pedido, opcao.profissionalId, opcao.vaga, opcao.estimativa);
    if (escolhido === pedido && pedido.estado !== "selected") {
      ze(ctx, fraseStatus(ctx));
      return;
    }
    const salvo = salvar(ctx, escolhido, "cliente");
    fluxo(ctx, salvo).etapa = "escolhido";
    ctx.s.ultimoProfissional = item.id;
    const comando = { tipo: "escolher", pedidoId: salvo.id, profissionalId: opcao.profissionalId, vaga: opcao.vaga, estimativa: opcao.estimativa };
    if (!exigir(ctx, "enviar_pedido", comando, salvo, { para: paraONome(item) })) return;
    enviar(ctx, salvo);
  }

  function escolherPorTexto(ctx, pedido, escolha) {
    const opcoes = fluxo(ctx, pedido).opcoes || [];
    if (!opcoes.length) return false;
    let opcao = null;
    if (escolha.ids) opcao = opcoes.find((item) => escolha.ids.includes(item.profissionalId));
    else if (escolha.criterio === "cedo") opcao = [...opcoes].sort((a, b) => a.vaga.inicio - b.vaga.inicio)[0];
    else if (escolha.criterio === "barato") opcao = [...opcoes].sort((a, b) => a.estimativa - b.estimativa)[0];
    else if (escolha.criterio === "avaliacao") opcao = [...opcoes].sort((a, b) => (pessoa(ctx, b.profissionalId).avaliacaoSimulada || 0) - (pessoa(ctx, a.profissionalId).avaliacaoSimulada || 0))[0];
    else if (typeof escolha.indice === "number") opcao = escolha.indice === -1 ? opcoes[opcoes.length - 1] : opcoes[escolha.indice];
    if (!opcao && escolha.ids) {
      const item = pessoa(ctx, escolha.ids[0]);
      if (!item) return false;
      ze(ctx, `${capitalizar(oNome(item))} não está entre as opções para esse pedido. Pode tocar no nome de quem aparece na lista.`);
      return true;
    }
    if (!opcao) return false;
    escolher(ctx, pedido, opcao);
    return true;
  }

  // ---------- Profissional: pedido e respostas ----------

  function urgenciaTexto(pedido) {
    return pedido.urgencia === "urgente" ? "sim, o quanto antes" : "não";
  }

  function linhasDoPedido(ctx, pedido) {
    const regiao = regiaoDe(ctx, pedido.regiao);
    const problema = ctx.catalogo.problema(pedido.problemaId);
    const linhas = [
      resumoProblema(ctx, pedido),
      `Cidade: ${regiao.rotulo}${pedido.bairro ? ` · bairro ${pedido.bairro}` : ""}`,
      `Quando: ${agenda.descreverVaga(pedido.vaga, ctx.agora)}`,
      `Urgência: ${urgenciaTexto(pedido)}`,
      `Fotos: ${pedido.fotos ? pedido.fotos : "nenhuma"}`,
      `Estimativa de mão de obra: ${moeda(pedido.estimativa)}`,
    ];
    if (problema && problema.pergunta) linhas.push(`Pode ser bom confirmar: ${problema.pergunta}.`);
    return linhas;
  }

  function enviarTemplate(ctx, pedido, remarcacao = false) {
    const item = pessoa(ctx, pedido.profissionalId);
    const refs = ctx.s.fotosDoPedido[pedido.id] || [];
    const foto = refs.length ? ctx.s.fotos[refs[0]] : null;
    emitir(ctx, {
      conversa: "profissional",
      profissionalId: item.id,
      tipo: "template",
      titulo: `${remarcacao ? "Remarcação" : "Novo pedido"} de ${nomeClienteDoPedido(ctx, pedido)} 🔧`,
      cabecalho: foto ? { imagem: { src: foto.src, alt: foto.alt } } : null,
      texto: linhasDoPedido(ctx, pedido).join("\n") + (pedido.vaga.acrescimoData || pedido.vaga.feriado === "ficticio" ? conversaNegociacao.resumoData(pedido.vaga) : ""),
      rodape: "Responda em até 15 min",
      acoes: [
        { titulo: "Aceitar", comando: { tipo: "pro_aceitar" } },
        { titulo: "Outro horário", comando: { tipo: "pro_outro" } },
        { titulo: "Recusar", comando: { tipo: "pro_recusar" } },
      ],
      vinculo: vinculoPedido(pedido, ["pending"]),
      longa: true,
    });
  }

  function textoEnviado(ctx, pedido, item, saudacao = "") {
    const vaga = agenda.descreverVaga(pedido.vaga, ctx.agora);
    const foto = pedido.fotos ? "" : ` Se quiser, mande uma foto do problema para ${ela(item)} ver antes.`;
    const corpo = variar(pedido.id, [
      `pedi ${paraONome(item)}: ${vaga}. Vou te avisar quando ${ela(item)} responder.`,
      `mandei o pedido ${paraONome(item)}: ${vaga}. Vou te avisar quando ${ela(item)} responder.`,
      `seu pedido foi ${paraONome(item)}: ${vaga}. Assim que ${ela(item)} responder, te aviso.`,
    ]);
    const abertura = saudacao ? `Pronto, ${saudacao}. ${capitalizar(corpo)}` : `${variar(pedido.id, ["Pronto", "Feito", "Certo"])}, ${corpo}`;
    return `${abertura}${foto}`;
  }

  function enviar(ctx, pedido, opcoes = {}) {
    if (ctx.s.emergencia) {
      lembrarEmergencia(ctx);
      return;
    }
    if (!agenda.vagaLivre(pedido.vaga, contextoAgenda(ctx, { excetoPedidoId: pedido.id }), pedido)) {
      horarioOcupadoDuranteFlow(ctx, "cliente", pedido, pedido.vaga, "");
      return;
    }
    const enviado = model.enviar(pedido);
    if (enviado === pedido) {
      ze(ctx, fraseStatus(ctx));
      return;
    }
    const salvo = salvar(ctx, enviado, "cliente");
    fluxo(ctx, salvo).etapa = "enviado";
    const item = pessoa(ctx, salvo.profissionalId);
    ze(ctx, textoEnviado(ctx, salvo, item, opcoes.saudacao || ctx.saudacaoEnvio || ""));
    enviarTemplate(ctx, salvo);
    oferecerProximoDaFila(ctx, salvo);
  }

  function aceitarPeloProfissional(ctx, pedido) {
    if (!agenda.vagaLivre(pedido.vaga, contextoAgenda(ctx, { excetoPedidoId: pedido.id }), pedido)) {
      proMsg(ctx, pedido.profissionalId, "Essa vaga já não está disponível para o pedido. Confira os horários atuais.");
      return;
    }
    const proposta = propostasV5.vigente(ctx.s, pedido.id);
    if (proposta) {
      if (proposta.finalidade !== "horario" || proposta.autorPapel !== "cliente") {
        proMsg(ctx, pedido.profissionalId, "Já existe uma proposta em aberto. Responda na mensagem da proposta.");
        return;
      }
      if (!propostasV5.responder(ctx.s, { propostaId: proposta.id, contaId: proposta.destinatarioId, aceitar: true, em: ctx.agora }).ok) return;
      pedido = model.criarPedido(pedido.id, { ...pedido, acordoId: proposta.id });
    }
    const aceito = model.aceitar(pedido);
    if (aceito === pedido) return;
    const salvo = salvar(ctx, aceito, "profissional");
    if (proposta) registrarEvento(ctx, "proposta_respondida", salvo, { papel: "profissional", revisaoId: proposta.id, para: "aceita", valor: proposta.maoDeObra });
    const item = pessoa(ctx, salvo.profissionalId);
    proMsg(ctx, item.id, `Combinado, avisei ${oCliente(ctx, salvo)}. O serviço fica garantido quando chegar a confirmação.`);
    naConversaDe(ctx, salvo, () => {
      ctx.s.atualId = salvo.id;
      mensagemAceite(ctx, salvo);
    });
  }

  function assuntoComercial(rubrica) {
    return { materiais: "o custo dos materiais", deslocamento: "o custo do deslocamento" }[rubrica] || "a composição do preço";
  }

  function orientarNegociacao(ctx, pedido, comando) {
    const vigente = propostasV5.vigente(ctx.s, pedido.id);
    const proposta = vigente || ctx.s.propostas?.[pedido.acordoId];
    const acoes = [];
    let texto;
    if (comando.assunto === "data") {
      const vaga = proposta?.vaga || pedido.vagaProposta || pedido.vaga;
      const condicao = conversaNegociacao.resumoData(vaga);
      texto = `Horário da proposta: ${agenda.descreverVaga(vaga, ctx.agora)}.${condicao}`;
      if (vaga.feriado !== "ficticio") texto += " Não tenho confirmação de feriado local para essa data.";
    } else if (comando.assunto === "composicao") {
      const itens = proposta?.termos?.itens || {};
      const composicao = proposta?.composicao || financeiroV5.comporOrcamento(Math.round(pedido.estimativa * 100), itens, pedido.vagaProposta || pedido.vaga);
      const linhas = financeiroV5.linhasComposicao(composicao).map(l => `${l.nome}: ${moeda(l.valor / 100, true)}`);
      for (const campo of comando.rubricas || []) {
        const nome = financeiroV5.NOMES_RUBRICAS[campo];
        if (!Object.hasOwn(itens, campo)) linhas.push(`${nome}: sem valor informado`);
        else if (!itens[campo]) linhas.push(`${nome}: sem custo adicional`);
      }
      texto = `O orçamento de agora tem esta composição:\n${linhas.join("\n")}\nTotal: ${moeda(composicao.total / 100, true)}.`;
      acoes.push({ titulo: "Pedir detalhes", comando: { tipo: "perguntar_composicao", pedidoId: pedido.id,
        propostaBaseId: vigente?.id || null, rubrica: comando.rubricas?.length === 1 ? comando.rubricas[0] : null } });
    } else if (vigente?.autorPapel === "cliente") {
      texto = "Sua proposta já está com o profissional. Te aviso quando ele responder.";
    } else {
      const h = financeiroV5.preReservaDoPedido(ctx.s.financeiro || {}, pedido.id);
      fluxo(ctx, pedido).negociandoPreco = { versao: pedido.versao, propostaId: vigente?.id || null };
      texto = comando.assunto === "horario" ? "Qual valor e horário você quer sugerir ao profissional?"
        : "Quanto você gostaria de propor pela mão de obra? Você também pode sugerir outro horário.";
      if (h?.estado === "vigente") texto += " Ao enviar a proposta, a pré-reserva atual será liberada.";
    }
    if (!acoes.length) acoes.push({ titulo: "Ver outras opções", comando: { tipo: "ver_outras" } });
    acoes.push({ titulo: "Rever proposta", comando: { tipo: "rever_proposta", pedidoId: pedido.id } },
      { titulo: "Cancelar pedido", comando: { tipo: "cancelar" } });
    zeBotoes(ctx, texto, acoes, vinculoPedido(pedido, [pedido.estado]));
  }

  function mensagemAceite(ctx, pedido) {
    if (neg().retomar(ctx, pedido, "cliente") || pag().retomarSinal(ctx, pedido)) return;
    const item = pessoa(ctx, pedido.profissionalId);
    const regiao = regiaoDe(ctx, pedido.regiao);
    const vaga = agenda.descreverVaga(pedido.vaga, ctx.agora);
    const proposta = ctx.s.propostas?.[pedido.acordoId];
    const composicao = financeiroV5.comporOrcamento(Math.round(pedido.estimativa * 100), proposta?.termos?.itens, pedido.vaga);
    const preco = pedido.valorAcordado != null ? "Mão de obra combinada" : "Estimativa de mão de obra";
    const total = composicao.total !== composicao.itens.maoDeObra ? ` Total: ${moeda(composicao.total / 100, true)}.` : "";
    const sinal = pedido.exigeSinal && !pedido.reservaAnterior
      ? ` Para garantir o horário, o sinal é de ${moeda(financeiroV5.valorSinal(composicao) / 100, true)}, descontado do valor final.` : "";
    const acoes = [{ titulo: "Seguir com a reserva", comando: { tipo: "confirmar" } }];
    if (conversaNegociacao.negociavel(ctx.s, pedido)) acoes.push({ titulo: "Negociar valor", comando: { tipo: "negociar_valor" } });
    acoes.push({ titulo: "Ver outras opções", comando: { tipo: "ver_outras" } });
    zeBotoes(ctx, `${capitalizar(oNome(item))} pode te atender ${vaga}, ${lugarDe(ctx, pedido) || regiao.em}. ${preco}: ${moeda(pedido.estimativa, true)}${conversaNegociacao.resumoTermos(proposta?.termos)}.${total}${conversaNegociacao.resumoData(pedido.vaga)}${sinal} Para desistir, escreva “cancelar”.`, acoes,
      vinculoPedido(pedido, ["accepted"]), { longa: true, confirmacaoMensagem: true });
  }

  function manterReservaAnterior(ctx, pedido, por) {
    const retomado = salvar(ctx, model.desistirRemarcacao(pedido), por);
    const item = pessoa(ctx, retomado.profissionalId);
    const horario = agenda.descreverVaga(retomado.vaga, ctx.agora);
    proMsg(ctx, item.id, `A remarcação não foi adiante. O horário anterior continua confirmado: ${horario}.`);
    naConversaDe(ctx, retomado, () => {
      ctx.s.atualId = retomado.id;
      ze(ctx, `A remarcação não foi adiante. O horário anterior continua confirmado com ${oNome(item)}, ${horario}.`);
    });
  }

  function recusarPeloProfissional(ctx, pedido, comLista = true) {
    const vigente = propostasV5.vigente(ctx.s, pedido.id);
    if (vigente?.autorPapel === "cliente") propostasV5.responder(ctx.s, { propostaId: vigente.id, contaId: vigente.destinatarioId, aceitar: false, em: ctx.agora });
    if (pedido.reservaAnterior && pedido.estado === "pending") {
      manterReservaAnterior(ctx, pedido, "profissional");
      return;
    }
    const recusado = model.recusar(pedido);
    if (recusado === pedido) return;
    const salvo = salvar(ctx, recusado, "profissional");
    const item = pessoa(ctx, pedido.profissionalId);
    if (comLista) {
      proLista(ctx, item.id, `Tudo bem, avisei ${oCliente(ctx, salvo)}. Se quiser, me conta o motivo. É opcional.`, "Motivo", [{
        titulo: "Motivo da recusa",
        linhas: ["Sem agenda", "Fora da minha região", "Não faço esse serviço", "Outro"].map((motivo) => ({ titulo: motivo, comando: { tipo: "pro_motivo", motivo } })),
      }], vinculoPedido(salvo, ["declined", "draft", "selected", "pending", "countered", "accepted", "reserved"]));
    } else {
      proMsg(ctx, item.id, `Tudo bem, avisei ${oCliente(ctx, salvo)}.`);
    }
    naConversaDe(ctx, salvo, () => {
      ctx.s.atualId = salvo.id;
      const intro = variar(salvo.id, [
        `${capitalizar(oNome(item))} não vai conseguir nesse horário. Isso acontece; olha quem tem vaga:`,
        `${capitalizar(oNome(item))} não pode dessa vez. Separei outras opções:`,
        `Dessa vez ${oNome(item)} não consegue. Veja quem tem vaga:`,
      ]);
      buscar(ctx, salvo, { intro });
    });
  }

  function listaOutroHorario(ctx, pedido) {
    const item = pessoa(ctx, pedido.profissionalId);
    const vagas = agenda.vagasDoProfissional(item, contextoAgenda(ctx, { excetoPedidoId: pedido.id, municipioId: pedido.regiao }), pedido.vaga.inicio);
    if (!vagas.length) {
      proMsg(ctx, item.id, "Não encontrei outros horários livres na sua agenda nos próximos dias.");
      return;
    }
    proLista(ctx, item.id, `Qual horário você pode oferecer ${aoCliente(ctx, pedido)}?`, "Escolher horário", [{
      titulo: "Seus horários livres",
      linhas: vagas.map((vaga) => ({
        titulo: `${clock.rotuloDia(vaga.dia, ctx.agora)} às ${vaga.hora}`,
        descricao: vaga.periodo === "manha" ? "Manhã" : "Tarde",
        comando: { tipo: "pro_propor", vaga },
      })),
    }], vinculoPedido(pedido, ["pending"]));
  }

  function proporHorario(ctx, pedido, vaga) {
    if (!agenda.vagaLivre(vaga, contextoAgenda(ctx, { excetoPedidoId: pedido.id }), pedido)) {
      proMsg(ctx, pedido.profissionalId, "Esse horário não está mais livre. Escolha outro, por favor.");
      listaOutroHorario(ctx, pedido);
      return;
    }
    if (pedido.estado !== "pending") return;
    const oferta = neg().enviar(ctx, pedido, "profissional", pedido.estimativa, vaga, ctx.simulado ? "automacao" : "participante", "horario");
    if (!oferta.ok) {
      proMsg(ctx, pedido.profissionalId, "Chegamos ao limite de propostas. Confira as condições atuais do pedido.");
      return;
    }
    const proposto = model.proporHorario(pedido, vaga);
    if (proposto === pedido) return;
    const salvo = salvar(ctx, proposto, "profissional");
    registrarEvento(ctx, "proposta_enviada", salvo, { papel: "profissional", revisaoId: oferta.proposta.id, valor: oferta.proposta.maoDeObra });
    const item = pessoa(ctx, pedido.profissionalId);
    proMsg(ctx, item.id, `Enviei a proposta ${aoCliente(ctx, salvo)}. Te aviso quando ${eleCliente(ctx, salvo)} responder.`);
    naConversaDe(ctx, salvo, () => {
      ctx.s.atualId = salvo.id;
      mensagemContraproposta(ctx, salvo, pedido.vaga);
    });
  }

  function mensagemContraproposta(ctx, pedido, vagaAntes) {
    const item = pessoa(ctx, pedido.profissionalId);
    const vaga = pedido.vagaProposta;
    if (neg().retomar(ctx, pedido, "cliente") || pag().retomarSinal(ctx, pedido)) return;
    const vigente = propostasV5.vigente(ctx.s, pedido.id);
    if (!vigente && propostasV5.doPedido(ctx.s, pedido.id).length) {
      zeBotoes(ctx, "A proposta de horário já foi encerrada. Quer combinar outra condição?", [
        { titulo: "Negociar valor", comando: { tipo: "negociar_valor" } },
        { titulo: "Ver outras opções", comando: { tipo: "ver_outras" } },
        { titulo: "Cancelar", comando: { tipo: "cancelar" } },
      ], vinculoPedido(pedido, ["countered"]));
      return;
    }
    const antes = vagaAntes ? (vagaAntes.dia === vaga.dia ? `às ${vagaAntes.hora}` : agenda.descreverVaga(vagaAntes, ctx.agora)) : "no horário pedido";
    zeBotoes(ctx, `${capitalizar(oNome(item))} não consegue ${antes}, mas pode ${agenda.descreverVaga(vaga, ctx.agora)}. Estimativa de mão de obra: ${moeda(pedido.estimativa, true)}.${conversaNegociacao.resumoData(vaga)} Para desistir, escreva “cancelar”.`, [
      { titulo: "Aceitar horário", comando: { tipo: "aceitar_proposta", propostaId: vigente?.id } },
      ...(conversaNegociacao.negociavel(ctx.s, pedido) ? [{ titulo: "Negociar valor", comando: { tipo: "negociar_valor" } }] : []),
      { titulo: "Ver outras opções", comando: { tipo: "ver_outras" } },
    ], vinculoPedido(pedido, ["countered"]));
  }

  function textoConfirmado(ctx, pedido) {
    const item = pessoa(ctx, pedido.profissionalId);
    const vaga = agenda.descreverVaga(pedido.vaga, ctx.agora);
    return variar(pedido.id, [
      `Confirmado ✅ ${item.nome}, ${vaga}, no endereço combinado. Se precisar remarcar ou cancelar, é só me escrever.`,
      `Tudo certo ✅ ${item.nome} vai ${vaga} ao endereço combinado. Para remarcar ou cancelar, é só me escrever.`,
      `Combinado ✅ ${item.nome}, ${vaga}, no endereço combinado. Se precisar mudar, é só me escrever.`,
    ]);
  }

  function confirmarReserva(ctx, reservado, sinal = null) {
    const item = pessoa(ctx, reservado.profissionalId);
    fluxo(ctx, reservado).etapa = "reservado";
    const texto = textoConfirmado(ctx, reservado);
    if (sinal) zeBotoes(ctx, `${texto}\n${sinal.texto}`, [
      { titulo: "Ver recibo do sinal", comando: { tipo: "abrir_pagamento", cobrancaId: sinal.cobrancaId } },
    ], vinculoPedido(reservado, ["reserved", "completed"]), { cobrancaId: sinal.cobrancaId });
    else ze(ctx, texto);
    const regiao = regiaoDe(ctx, reservado.regiao);
    proMsg(ctx, item.id, `Confirmado ✅ ${nomeClienteDoPedido(ctx, reservado)}, ${agenda.descreverVaga(reservado.vaga, ctx.agora)}, ${lugarDe(ctx, reservado) || regiao.em}. Para ver o endereço, é só me perguntar aqui.`);
  }

  function confirmar(ctx, pedido) {
    if (ctx.s.emergencia) {
      lembrarEmergencia(ctx);
      return;
    }
    if (!exigir(ctx, "confirmar", { tipo: "confirmar", pedidoId: pedido.id }, pedido)) return;
    const proposta = propostasV5.vigente(ctx.s, pedido.id);
    if (proposta && proposta.validaAte > ctx.agora) {
      ze(ctx, "Ainda há uma proposta em aberto. Aguarde a resposta antes de confirmar o horário.");
      return;
    }
    if (!agenda.vagaLivre(pedido.vaga, contextoAgenda(ctx, { excetoPedidoId: pedido.id }), pedido)) {
      horarioOcupadoDuranteFlow(ctx, "cliente", pedido, pedido.vaga, "");
      return;
    }
    let reservado = model.confirmar(pedido);
    if (reservado === pedido) {
      ze(ctx, fraseStatus(ctx));
      return;
    }
    if (pedido.exigeSinal && !pedido.reservaAnterior) {
      pag().iniciarSinal(ctx, pedido, reservado.vaga);
      return;
    }
    if (pedido.reservaAnterior && pedido.exigeSinal && (pedido.vaga.acrescimoData || 0) !== (pedido.reservaAnterior.vaga.acrescimoData || 0)
        && ctx.s.propostas?.[pedido.acordoId]?.vaga?.inicio !== pedido.vaga.inicio) {
      const { proposta } = neg().enviar(ctx, pedido, "profissional", pedido.estimativa, pedido.vaga, "participante", "horario");
      if (!proposta || !propostasV5.responder(ctx.s, { propostaId: proposta.id, contaId: pedido.clienteId, aceitar: true, em: ctx.agora }).ok) {
        ze(ctx, "A mudança de horário e valor precisa de uma revisão. Sua reserva anterior continua confirmada.");
        return;
      }
      registrarEvento(ctx, "proposta_respondida", reservado, { papel: "cliente", revisaoId: proposta.id, para: "aceita", valor: proposta.maoDeObra });
      reservado = model.criarPedido(reservado.id, { ...reservado, acordoId: proposta.id });
    }
    confirmarReserva(ctx, salvar(ctx, reservado, "cliente"));
  }

  function aceitarProposta(ctx, pedido) {
    if (ctx.s.emergencia) {
      lembrarEmergencia(ctx);
      return;
    }
    if (!exigir(ctx, "aceitar_contraproposta", { tipo: "aceitar_proposta", pedidoId: pedido.id }, pedido)) return;
    if (!agenda.vagaLivre(pedido.vagaProposta, contextoAgenda(ctx, { excetoPedidoId: pedido.id }), pedido)) {
      ze(ctx, `O horário proposto está indisponível.${pedido.reservaAnterior ? " Sua reserva anterior continua confirmada." : ""} Peça outro horário para continuar.`);
      return;
    }
    const proposta = propostasV5.vigente(ctx.s, pedido.id);
    if (proposta) {
      if (proposta.finalidade !== "horario" || !propostasV5.responder(ctx.s, { propostaId: proposta.id, contaId: pedido.clienteId, aceitar: true, em: ctx.agora }).ok) return;
      registrarEvento(ctx, "proposta_respondida", pedido, { papel: "cliente", revisaoId: proposta.id, para: "aceita", valor: proposta.maoDeObra });
      pedido = model.criarPedido(pedido.id, { ...pedido, acordoId: proposta.id });
    } else if (propostasV5.doPedido(ctx.s, pedido.id).length) {
      mensagemContraproposta(ctx, pedido, null);
      return;
    }
    const reservado = model.aceitarProposta(pedido);
    if (reservado === pedido) {
      ze(ctx, fraseStatus(ctx));
      return;
    }
    if (pedido.exigeSinal && !pedido.reservaAnterior) {
      pag().iniciarSinal(ctx, pedido, reservado.vaga);
      return;
    }
    confirmarReserva(ctx, salvar(ctx, reservado, "cliente"));
  }

  function verOutras(ctx, pedido) {
    const antes = pedido;
    if (pedido.estado === "draft") {
      buscar(ctx, pedido);
      return;
    }
    if (enviadoAoProfissional(pedido) && !exigir(ctx, "trocar_profissional", { tipo: "ver_outras", pedidoId: pedido.id }, pedido)) return;
    if (pedido.reservaAnterior) {
      manterReservaAnterior(ctx, pedido, "cliente");
      return;
    }
    let depois = model.verOutras(pedido);
    if (depois === pedido && ["pending", "accepted"].includes(pedido.estado)) depois = model.trocarProfissional(pedido);
    if (depois === pedido) {
      ze(ctx, fraseStatus(ctx));
      return;
    }
    depois = salvar(ctx, depois, "cliente");
    const item = pessoa(ctx, antes.profissionalId);
    const estado = fluxo(ctx, depois);
    if (item && !estado.excluir.includes(item.id)) estado.excluir.push(item.id);
    if (item && enviadoAoProfissional(antes)) proMsg(ctx, item.id, `${capitalizar(oCliente(ctx, antes))} preferiu ver outras opções e cancelou este pedido. Nada a fazer por aqui.`);
    buscar(ctx, depois);
  }

  function pedirConclusao(ctx, pedido) {
    if (pag().retomarPrestador(ctx, pedido)) return;
    const item = pessoa(ctx, pedido.profissionalId);
    proBotoes(ctx, item.id, "Conseguiu finalizar o serviço?", [{ titulo: "Concluí", comando: { tipo: "pro_concluir" } }], vinculoPedido(pedido, ["reserved"]));
  }

  /*
   * V5 (D1): depois da mão de obra, os materiais discriminados (fora da base da
   * comissão). "Só mão de obra" fecha direto.
   */
  function perguntarMateriais(ctx, pedido, maoDeObra) {
    const item = pessoa(ctx, pedido.profissionalId);
    ctx.s.aguardandoValor = null;
    ctx.s.aguardandoMateriais = { pedidoId: pedido.id, maoDeObra };
    const acordo = ctx.s.propostas?.[pedido.acordoId];
    if (acordo?.termos && (Object.keys(acordo.termos.itens || {}).length || acordo.termos.diagnostico)) {
      proBotoes(ctx, item.id, `Confira o fechamento: mão de obra de ${moeda(maoDeObra)}${conversaNegociacao.resumoTermos(acordo.termos)}.`, [
        { titulo: "Enviar composição", comando: { tipo: "pro_materiais", maoDeObra, materiais: (acordo.termos.itens.materiais || 0) / 100 } },
      ], vinculoPedido(pedido, ["reserved"]));
      return;
    }
    proBotoes(ctx, item.id, `Mão de obra: ${moeda(maoDeObra)}. Teve material comprado por você, para reembolso?`, [
      { titulo: "Só mão de obra", comando: { tipo: "pro_materiais", maoDeObra, materiais: 0 } },
      { titulo: "Teve material", comando: { tipo: "pro_materiais_outro", maoDeObra } },
    ], vinculoPedido(pedido, ["reserved"]));
  }

  function perguntarValor(ctx, pedido) {
    const item = pessoa(ctx, pedido.profissionalId);
    ctx.s.aguardandoValor = pedido.id;
    proBotoes(ctx, item.id, "Qual foi o valor final da mão de obra?", [
      { titulo: `Manter ${moeda(pedido.estimativa)}`, comando: { tipo: "pro_valor_manter" } },
      { titulo: "Outro valor", comando: { tipo: "pro_valor_outro" } },
    ], vinculoPedido(pedido, ["reserved"]));
  }


  // ---------- Emergência (regras da v2, antes de qualquer interpretação) ----------

  const TEXTOS_EMERGENCIA = Object.freeze({
    gas: "Cheiro de gás pode ser perigoso. Não acenda fogo e não ligue nem desligue interruptores ou aparelhos. Saia do local com as pessoas e, já do lado de fora, ligue para o Corpo de Bombeiros (193) ou para o atendimento de emergência da distribuidora de gás.",
    fogo: "Afaste-se e afaste as pessoas do local e ligue agora para o Corpo de Bombeiros (193).",
    choque: "Não toque na pessoa enquanto ela puder estar em contato com a energia. Ligue agora para o SAMU (192) ou para o Corpo de Bombeiros (193).",
    agua_energia: "Mantenha as pessoas longe da água perto de tomadas, fios e aparelhos. Se houver risco, ligue para o Corpo de Bombeiros (193).",
    // Cheiro de queimado sem fumaça nem fogo: continua emergência (regra da v3), com orientação elétrica.
    queimado: "Cheiro de queimado pode ser fiação esquentando. Se der para fazer com segurança, desligue o disjuntor geral e não use tomadas nem aparelhos desse lugar. Se aparecer fumaça ou fogo, afaste as pessoas e ligue para o Corpo de Bombeiros (193).",
  });
  const SEGUNDA_EMERGENCIA = "Eu não faço atendimento de emergência. Quando o local estiver seguro, posso procurar um profissional para o reparo.";

  function emergencia(ctx, tipo, conversa, analise) {
    const destino = conversa === "profissional" ? ctx.s.proAtivo : null;
    const enviarTexto = (mensagem, extra) => (conversa === "profissional" ? proMsg(ctx, destino, mensagem, extra) : ze(ctx, mensagem, extra));
    if (conversa === "profissional") ctx.s.emergenciaPro = { tipo };
    else {
      const anterior = ctx.s.emergencia;
      ctx.s.emergencia = { tipo, campos: anterior ? anterior.campos : null, categoria: anterior ? anterior.categoria : null };
      const campos = analise ? analise.campos : null;
      if (campos && campos.categoria) ctx.s.emergencia.categoria = campos.categoria;
    }
    const queimado = tipo === "fogo" && analise && /\bcheiro de queimado\b/.test(analise.corrigido)
      && !/\b(fogo|chama|chamas|labareda\w*|fumaca|fumacando|fumegando|incendio|faisca\w*)\b/.test(analise.corrigido);
    enviarTexto(TEXTOS_EMERGENCIA[queimado ? "queimado" : tipo]);
    emitir(ctx, {
      conversa, profissionalId: destino, tipo: "botoes", texto: SEGUNDA_EMERGENCIA,
      acoes: [{ titulo: "Já está seguro", comando: { tipo: conversa === "profissional" ? "seguro_pro" : "seguro" } }],
      vinculo: { emergencia: conversa },
    });
  }

  function lembrarEmergencia(ctx, conversa = "cliente") {
    const destino = conversa === "profissional" ? ctx.s.proAtivo : null;
    emitir(ctx, {
      conversa, profissionalId: destino, tipo: "botoes",
      texto: "Por segurança, só sigo quando o local estiver seguro. Anotei o que você me disse. Quando estiver seguro, toque em Já está seguro.",
      acoes: [{ titulo: "Já está seguro", comando: { tipo: conversa === "profissional" ? "seguro_pro" : "seguro" } }],
      vinculo: { emergencia: conversa },
    });
  }

  // B10: guarda os dados dados durante o bloqueio, sem buscar nem agendar.
  function anotarDuranteEmergencia(ctx, analise) {
    const campos = analise.campos;
    const registro = ctx.s.emergencia;
    if (!temDados(campos)) return;
    const juntos = registro.campos ? { ...registro.campos } : { preferencia: {}, detalhes: [] };
    for (const campo of ["categoria", "problemaId", "tipo", "urgencia", "regiao"]) if (campos[campo]) juntos[campo] = campos[campo];
    if (campos.categoria && campos.categoria !== juntos.categoria) juntos.problemaId = campos.problemaId || null;
    juntos.preferencia = { ...(juntos.preferencia || {}), ...campos.preferencia };
    juntos.detalhes = [...new Set([...(juntos.detalhes || []), ...(campos.detalhes || [])])];
    registro.campos = juntos;
  }

  function liberarEmergencia(ctx) {
    const registro = ctx.s.emergencia;
    ctx.s.emergencia = null;
    const abertura = "Que bom que está tudo seguro.";
    let pedido = atual(ctx);
    const campos = registro && registro.campos ? registro.campos : (registro && registro.categoria ? { categoria: registro.categoria, preferencia: {}, detalhes: [] } : null);
    if (campos && (campos.categoria || campos.problemaId || campos.regiao || Object.keys(campos.preferencia || {}).length)) {
      if (!pedido || !model.emAndamento(pedido) || pedido.estado !== "draft") pedido = novoPedido(ctx);
      const patch = patchDeCampos(pedido, { ...campos, ambiguo: null, correcao: false, escolha: null, sinal: false, servicoTermo: true }, {});
      salvar(ctx, model.alterar(pedido, patch).pedido);
      avancar(ctx, pedidoPorId(ctx, pedido.id), `${abertura} `);
      return;
    }
    if (pedido && pedido.estado === "draft" && pedidoComDados(pedido)) {
      const etapa = fluxo(ctx, pedido).etapa;
      if (["opcoes", "sem_opcoes"].includes(etapa)) buscar(ctx, pedido, { prefixo: `${abertura} ` });
      else avancar(ctx, pedido, `${abertura} `);
      return;
    }
    if (pedido && model.ativoOuReservado(pedido) && pedido.estado !== "draft") {
      ze(ctx, `${abertura} ${fraseStatus(ctx)}`);
      return;
    }
    ze(ctx, `${abertura} Quando quiser, me conta o que precisa consertar.`);
  }

  // ---------- Entrada de texto do cliente ----------

  function contaRecorrente(ctx) {
    return Boolean(contaCliente(ctx));
  }

  // 5.8: começo com "Oi".
  function abertura(ctx) {
    if (contaRecorrente(ctx)) {
      const servicos = [["torneira", "vazamento"], ["tomada", "chuveiro_eletrico"], ["prateleira", "porta"]].flat();
      zeLista(ctx, `Oi, ${primeiroNomeCliente(ctx)}! Este é o canal para contratar serviços residenciais. Em que posso ajudar hoje?`, "Ver opções", [
        {
          titulo: "Sua conta",
          linhas: [
            { titulo: "Repetir um serviço", descricao: "Pedir de novo um serviço que você já fez", comando: { tipo: "repetir_lista" } },
            { titulo: "Minha conta", descricao: "Pedidos, histórico, dados e preferências", comando: { tipo: "minha_conta" } },
          ],
        },
        {
          titulo: "Serviços",
          linhas: servicos.map((problemaId) => {
            const problema = ctx.catalogo.problema(problemaId);
            return { titulo: problema.titulo, descricao: problema.descricao, comando: { tipo: "servico", problemaId } };
          }),
        },
      ], { servicos: true }, { tituloLista: "Opções" });
      return;
    }
    zeLista(ctx, `${SAUDACAO_CLIENTE} Me conta o que precisa, onde e quando. Exemplo: torneira pingando, no Centro, amanhã à tarde.`,
      "Ver serviços", listaServicos(ctx), { servicos: true }, { tituloLista: "Serviços" });
  }

  function saudacaoPrefixo(ctx, primeira) {
    if (!primeira) return "";
    return contaRecorrente(ctx) ? `Oi, ${primeiroNomeCliente(ctx)}! ` : `${SAUDACAO_NOVO} `;
  }

  const REFORMULACOES = {
    problema: "Não entendi bem. Me conta em poucas palavras, por exemplo: a descarga não para de correr.",
    ambiguo: "Pode tocar numa das opções ou me dizer em poucas palavras o que acontece.",
    categoria_problema: "Me diz em poucas palavras o que precisa. Por exemplo: torneira pingando.",
    contexto: "Pode tocar numa das opções.",
    regiao_quando: "Me diz a cidade e quando fica bom. Por exemplo: Timbó, sexta de manhã.",
    regiao: "Pode me dizer a cidade? Por exemplo: Curitiba.",
    quando: "Quando fica bom? Por exemplo: amanhã à tarde, ou o quanto antes.",
    opcoes: "Pode tocar no nome de quem você prefere, ou escrever, por exemplo: a primeira.",
    sem_opcoes: "Pode tocar num dos horários ou escrever outro dia, por exemplo: sexta de manhã.",
    selected: "Quer continuar o pedido? Toque em Continuar ou me diga o que mudar.",
    accepted: "Quer seguir com a reserva ou negociar o valor?",
    countered: "O novo horário serve? Você pode aceitar, negociar ou ver outras opções.",
    declined: "Qual outra opção você prefere? Pode escrever o nome.",
    pos_servico: "Deu tudo certo com o serviço? Responda deu certo ou tive um problema.",
    avaliacao: "Que nota você dá, de 1 a 5? Por exemplo: 5.",
  };

  function ultimaDoZe(ctx, conversa = "cliente") {
    for (let i = ctx.s.mensagens.length - 1; i >= 0; i -= 1) {
      const mensagem = ctx.s.mensagens[i];
      if (mensagem.conversa === conversa && mensagem.autor === "ze" && (conversa !== "cliente" || mensagem.perfil === perfilCliente(ctx))) return mensagem;
    }
    return null;
  }

  function naoEntendido(ctx) {
    const pedido = atual(ctx);
    ctx.s.naoEntendidos += 1;
    let chave = "problema";
    if (pedido && pedido.estado === "draft") chave = fluxo(ctx, pedido).etapa;
    else if (pedido) chave = fluxo(ctx, pedido).avaliando ? "avaliacao" : (pedido.estado === "completed" ? "pos_servico" : pedido.estado);
    const segunda = ctx.s.naoEntendidos >= 2;
    if (segunda && pedido) {
      ctx.s.naoEntendidos = 0;
      if (pedido.estado === "draft" && chave === "categoria_problema") {
        const generico = ctx.catalogo.genericoDaCategoria[pedido.categoria];
        salvar(ctx, model.alterar(pedido, { problemaId: generico }).pedido);
        avancar(ctx, pedidoPorId(ctx, pedido.id), "Tudo bem, o profissional vê os detalhes com você. ");
        return;
      }
      if (pedido.estado === "draft" && !["opcoes", "sem_opcoes", "escolhido", "enviado", "problema"].includes(chave)) {
        perguntar(ctx, pedido, chave);
        return;
      }
      if ((pedido.estado === "draft" || pedido.estado === "declined") && fluxo(ctx, pedido).opcoes.length) {
        mensagemOpcoes(ctx, pedido, fluxo(ctx, pedido).opcoes);
        return;
      }
      if (reenviarInterativa(ctx, pedido)) return;
    }
    if (segunda && (!pedido || (pedido.estado === "draft" && chave === "problema"))) {
      ctx.s.naoEntendidos = 0;
      zeBotoes(ctx, "Ainda não consegui entender. Você pode escolher na lista de serviços ou escrever do seu jeito, por exemplo: torneira pingando no Centro, amanhã à tarde.", [
        { titulo: "Ver serviços", comando: { tipo: "ver_servicos" } },
        { titulo: "Falar com a equipe", comando: { tipo: "falar_equipe" } },
      ], null);
      return;
    }
    let texto = REFORMULACOES[chave] || `Não entendi bem. ${fraseStatus(ctx)}`;
    if (["pending", "reserved", "cancelled", "completed"].includes(chave) && !REFORMULACOES[chave]) texto = `${fraseStatus(ctx)} Se precisar mudar algo, é só me escrever.`;
    const ultima = ultimaDoZe(ctx);
    if (ultima && ultima.texto === texto) texto = `Desculpe, ainda não entendi. ${texto}`;
    ze(ctx, texto);
  }

  function reenviarInterativa(ctx, pedido) {
    if (pedido.estado === "selected") {
      mensagemRascunho(ctx, pedido);
      return true;
    }
    if (pedido.estado === "accepted") {
      mensagemAceite(ctx, pedido);
      return true;
    }
    if (pedido.estado === "countered") {
      mensagemContraproposta(ctx, pedido, null);
      return true;
    }
    return false;
  }

  function mensagemRascunho(ctx, pedido, prefixo = "") {
    const item = pessoa(ctx, pedido.profissionalId);
    zeBotoes(ctx, `${prefixo}Você estava pedindo ${paraONome(item)}, ${agenda.descreverVaga(pedido.vaga, ctx.agora)}.`, [
      { titulo: "Continuar", comando: { tipo: "continuar_pedido" } },
      { titulo: "Ver outras opções", comando: { tipo: "ver_outras" } },
    ], vinculoPedido(pedido, ["selected"]));
  }

  function etapaParaNlu(ctx) {
    const pedido = atual(ctx);
    if (!pedido) return "problema";
    if (pedido.estado === "draft") return fluxo(ctx, pedido).etapa;
    return pedido.estado;
  }

  function assuntoDoPedido(normal) {
    if (/\b(estorno|estornar|devolucao do pagamento)\b/.test(normal)) return "estorno";
    if (/\b(servico incompleto|servico nao (?:foi )?concluido|nao (?:terminou|concluiu) o servico)\b/.test(normal)) return "incompleto";
    if (/\b(contest\w*|de onde vieram|cobrou .+ mas)\b/.test(normal)) return "contestar";
    if (/\b(reclamacao|ocorrencia|protocolo)\b/.test(normal)) return "ocorrencias";
    if (/\b(nao veio|nem veio|nao apareceu|nem apareceu|nao chegou|nem chegou)\b/.test(normal)) return "falta";
    if (/\b(recibo|comprovante|ja paguei|pix expirou|pix venceu|status do pagamento)\b/.test(normal)) return "pagamento";
    return null;
  }

  function consultarPedidoV5(ctx, comando) {
    const { assunto, pedidoId, profissionalId, dia } = comando;
    const semPedido = {
      estorno: "Não encontrei um pagamento deste atendimento para pedir a devolução.",
      pagamento: "Não encontrei pagamento ou recibo para esse atendimento.",
      contestar: "Não encontrei uma cobrança ou um pedido para conferir esse valor.",
      incompleto: "Não encontrei o atendimento. Você pode consultar seus pedidos ou falar com a ZeTech.",
      falta: "Não encontrei um atendimento marcado para registrar a falta.",
      ocorrencias: "Não encontrei ocorrência ou protocolo para esse atendimento.",
    }[assunto];
    if (!semPedido) return;
    if (!contaCliente(ctx)) {
      ze(ctx, semPedido);
      return;
    }
    const operacao = assunto === "ocorrencias" ? "ver_ocorrencias" : "ver_historico";
    if (!exigir(ctx, operacao, comando)) return;
    const titular = contaIdCliente(ctx);
    const casos = ocorrenciasV5.doTitular(ctx.s, titular);
    if (assunto === "ocorrencias") {
      const lista = pedidoId ? casos.filter((caso) => caso.pedidoId === pedidoId) : casos;
      const linhas = lista.slice(0, 5).map((caso) => `${caso.protocolo} · ${ocorrenciasV5.MOTIVOS[caso.motivo]} · ${ocorrenciasV5.STATUS[caso.status]}`);
      const resolvidas = lista.filter((caso) => caso.status === "resolvida").slice(0, 10);
      for (const caso of lista.slice(0, 10).filter((o) => o.motivo === "divergencia_valor" && o.status !== "resolvida")) {
        const atendimento = pedidoPorId(ctx, caso.pedidoId);
        if (atendimento) pag().retomar(ctx, atendimento);
      }
      if (resolvidas.length) {
        zeLista(ctx, linhas.join("\n"), "Reabrir caso", [{ titulo: "Casos resolvidos", linhas: resolvidas.map((caso) => ({
          titulo: caso.protocolo, descricao: ocorrenciasV5.MOTIVOS[caso.motivo], comando: { tipo: "reabrir_caso", ocorrenciaId: caso.id },
        })) }]);
      } else ze(ctx, linhas.length ? linhas.join("\n") : semPedido);
      return;
    }
    const estados = assunto === "falta" ? ["reserved", "cancelled"] : ["reserved", "completed"];
    const financeiro = financeiroV5.garantir(ctx.s);
    const candidatos = meus(ctx).filter((pedido) => pedido.vaga && estados.includes(pedido.estado)
      && (assunto !== "estorno" || ["confirmada", "liquidada"].includes(financeiroV5.cobrancaVigente(financeiro, pedido.id)?.estado))
      && (assunto !== "contestar" || financeiroV5.fechamentoVigente(financeiro, pedido.id))
      && (!pedidoId || pedido.id === pedidoId)
      && (!profissionalId || pedido.profissionalId === profissionalId)
      && (!dia || pedido.vaga.dia === dia));
    if (!candidatos.length) {
      ze(ctx, semPedido);
      return;
    }
    if (candidatos.length > 1) {
      const linhas = candidatos.slice(-10).reverse().map((pedido) => ({
        titulo: `${pessoa(ctx, pedido.profissionalId).nome} · ${clock.rotuloDia(pedido.vaga.dia, ctx.agora)}`,
        descricao: problemaCurto(ctx, pedido), comando: { tipo: "consultar_pedido_v5", assunto, pedidoId: pedido.id },
      }));
      zeLista(ctx, "De qual atendimento você quer falar?", "Escolher atendimento", [{ titulo: "Seus atendimentos", linhas }]);
      return;
    }
    const [pedido] = candidatos;
    if (assunto === "falta") {
      if (pedido.estado === "reserved" && ctx.agora < pedido.vaga.inicio) {
        zeBotoes(ctx, `A visita está marcada para ${agenda.descreverVaga(pedido.vaga, ctx.agora)}. Ainda não passou do horário. Se precisar acompanhar o atendimento, posso chamar a equipe.`, [
          { titulo: "Falar com a equipe", comando: { tipo: "falar_equipe" } },
        ]);
        return;
      }
      const item = pessoa(ctx, pedido.profissionalId);
      const aberta = ocorrenciasV5.abrir(ctx.s, {
        pedidoId: pedido.id, autorId: titular, autorPapel: "cliente",
        partes: [contasDemo.contaIdDe(contasDemo.perfilDoProfissional(item.id))],
        motivo: "falta_profissional", acaoEsperada: "contato", em: ctx.agora,
      });
      if (!aberta.existente) {
        registrarEvento(ctx, "ocorrencia_aberta", pedido, { papel: "cliente", protocolo: aberta.ocorrencia.protocolo, motivo: "falta_profissional" });
        proMsg(ctx, item.id, `O cliente informou que a visita não aconteceu. A equipe vai verificar o protocolo ${aberta.ocorrencia.protocolo}.`);
      }
      ze(ctx, `Registrei a falta no protocolo ${aberta.ocorrencia.protocolo}. A equipe da ZeTech vai conferir e te responder por aqui.`);
      return;
    }
    const fechamento = financeiroV5.fechamentoVigente(financeiro, pedido.id);
    if (assunto === "incompleto") {
      if (fechamento?.estado === "declarado") comandoCliente(ctx, { tipo: "servico_incompleto", pedidoId: pedido.id, fechamentoId: fechamento.id });
      else if (!pag().retomar(ctx, pedido)) ze(ctx, semPedido);
      return;
    }
    if (assunto === "estorno") {
      const cobranca = financeiroV5.cobrancaVigente(financeiro, pedido.id);
      if (!cobranca || !["confirmada", "liquidada"].includes(cobranca.estado)) ze(ctx, semPedido);
      else zeBotoes(ctx, `Quer pedir à equipe a análise da devolução de ${financeiroV5.formatar(cobranca.valor)} deste pagamento?`, [
        { titulo: "Solicitar análise", comando: { tipo: "solicitar_estorno", pedidoId: pedido.id, cobrancaId: cobranca.id } },
      ], vinculoPedido(pedido, ["completed"]));
      return;
    }
    if (assunto === "contestar") {
      const acordado = fechamento?.acordado ?? Math.round(pedido.estimativa * 100);
      const valor = `A estimativa de mão de obra era ${financeiroV5.formatar(acordado)}.`;
      if (["declarado", "aprovado"].includes(fechamento?.estado) && !ocorrenciasV5.financeiraDoPedido(ctx.s, pedido.id)) {
        comandoCliente(ctx, { tipo: "contestar_valor", pedidoId: pedido.id, fechamentoId: fechamento.id });
        return;
      }
      if (pag().retomar(ctx, pedido)) return;
      ze(ctx, `${valor} ${pag().frasePagamento(ctx, pedido) || "Ainda não há valor final para contestar. Se precisar, chame a equipe da ZeTech."}`);
      return;
    }
    const cobranca = financeiroV5.cobrancaVigente(financeiro, pedido.id);
    const status = pag().frasePagamento(ctx, pedido) || "Ainda não há pagamento ou recibo para esse atendimento. O valor final precisa ser informado e aprovado.";
    if (ocorrenciasV5.financeiraDoPedido(ctx.s, pedido.id) || (fechamento && financeiroV5.condicoesPendentes(fechamento))) pag().retomar(ctx, pedido);
    else if (cobranca && ["pendente", "confirmada", "liquidada"].includes(cobranca.estado)) pag().mostrarCobranca(ctx, pedido, cobranca, status);
    else ze(ctx, status);
  }

  function textoCliente(ctx, texto, opcoes = {}) {
    if (!opcoes.semEco) eco(ctx, "cliente", texto);
    let analise = analisar(ctx, texto, "cliente");
    const intencao = analise.intencao.nome;
    if (intencao === "emergencia") {
      ctx.s.iniciada = true;
      emergencia(ctx, analise.intencao.tipo, "cliente", analise);
      return;
    }
    if (ctx.s.emergencia) {
      if (intencao === "seguro") liberarEmergencia(ctx);
      else if (intencao === "cancelar") intencaoCancelar(ctx);
      else {
        anotarDuranteEmergencia(ctx, analise);
        lembrarEmergencia(ctx);
      }
      return;
    }
    const normal = analise.corrigido;
    if (["canal", "canal_cliente", "canal_prestador", "onde_cadastrar", "acesso_prestador", "cadastro_profissional", "plano_pro"].includes(intencao)) {
      ctx.s.iniciada = true;
      tratarIntencaoGlobal(ctx, analise);
      return;
    }
    if (/^(?:\s*cep\b|\s*\d{5}-?\d{3}\s*$)/i.test(texto)) {
      const resultado = locais.consultarCep(texto.replace(/^\s*cep[:\s]*/i, "").trim());
      if (resultado.estado !== "encontrado") {
        const aviso = { invalido: "O CEP precisa ter oito dígitos.", desconhecido: "Esse CEP não está na lista local.", fora: "Esse CEP fica fora das cidades da demonstração." };
        ze(ctx, `${aviso[resultado.estado]} Em qual cidade é o serviço?`);
      } else {
        zeBotoes(ctx, `Esse CEP fica em ${locais.rotulo(resultado.municipioId)}. É nessa cidade que você precisa do serviço?`, [
          { titulo: "Usar essa cidade", comando: { tipo: "cidade_cep", regiao: resultado.municipioId } },
        ]);
      }
      return;
    }
    const assunto = assuntoDoPedido(nlu.normalizar(texto)) || assuntoDoPedido(normal);
    if (assunto && !ctx.s.aguardandoRelato) {
      const profissionalId = nlu.nomesCitados(normal, ctx.lista)[0] || null;
      const dia = /\bontem\b/.test(normal) ? clock.somarDias(clock.chaveDia(ctx.agora), -1) : null;
      comandoCliente(ctx, { tipo: "consultar_pedido_v5", assunto, profissionalId, dia });
      return;
    }
    if (/\baudios?\b/.test(normal) && /\b(gravei|gravar|barulhento)\b/.test(normal)) {
      ze(ctx, "Você pode gravar pelo microfone ou escrever o que precisa. Qual fica mais fácil?");
      return;
    }
    if (intencao === "cancelar" && (!atual(ctx) || !enviadoAoProfissional(atual(ctx)))) {
      const correcao = /\besquece\s+(?:e|quis dizer)\s+(.+)$/.exec(normal);
      if (correcao) {
        analise = analisar(ctx, correcao[1], "cliente");
        if (analise.campos.problemaId) ze(ctx, `Entendi, é ${NOME_CURTO[analise.campos.problemaId] || "esse reparo"}.`);
      }
    }
    // V5: valor proposto ("consigo 150") para o pedido enviado ou aceito vira proposta versionada.
    const atualNeg = atual(ctx);
    const negociavel = conversaNegociacao.negociavel(ctx.s, atualNeg);
    const literal = nlu.lerValor(texto);
    let proposto = conversaNegociacao.valorProposto(normal, texto) ?? (negociavel && model.valorValido(literal) ? literal : null);
    const consulta = negociavel && !ctx.s.aguardandoRelato && ["consultar_composicao", "consultar_data", "negociar_valor"].includes(intencao) && nlu.consultaComercial(nlu.normalizar(texto));
    if (consulta) {
      comandoCliente(ctx, { tipo: "negociar_valor", pedidoId: atualNeg.id, assunto: consulta.tipo, rubricas: consulta.rubricas });
      return;
    }
    if (!negociavel && !ctx.s.aguardandoRelato) {
      const alternativas = /\b(\d{2,4}) (?:com|sem) .+? ou (\d{2,4})\b/.exec(normal);
      const valorCondicional = /\bse (?:eu topar|ele nao aceitar|ela nao aceitar) (?:os )?(\d{2,4})\b/.exec(normal);
      if (alternativas) {
        ze(ctx, `Você prefere propor R$ ${alternativas[1]} ou R$ ${alternativas[2]}? Primeiro me diga qual serviço você quer pedir.`);
        return;
      }
      if (proposto || valorCondicional) {
        ze(ctx, `Entendi o valor de R$ ${proposto || valorCondicional[1]}. Ainda não há um pedido aberto para enviar essa condição. Me conta qual serviço você precisa.`);
        return;
      }
      if (/\b(muda|mudar) so o dia\b/.test(normal) && /\bpreco\b/.test(normal)) {
        ze(ctx, "Ainda não há proposta ou pedido para mudar o dia. Me conta qual serviço você precisa.");
        return;
      }
    }
    const conversaPreco = negociavel && fluxo(ctx, atualNeg).negociandoPreco;
    const vigente = negociavel && propostasV5.vigente(ctx.s, atualNeg.id);
    if (conversaPreco && !proposto && !analise.campos.problemaId && !analise.pergunta
        && ["dia", "periodo", "horario", "depoisDe", "antesDe"].some(campo => analise.campos.preferencia?.[campo])
        && conversaPreco.versao === atualNeg.versao && conversaPreco.propostaId === (vigente?.id || null)) {
      proposto = vigente ? vigente.maoDeObra / 100 : atualNeg.estimativa;
    }
    if (negociavel && proposto && !["cancelar", "trocar_profissional", "humano", "novo_pedido"].includes(intencao) && !ctx.s.aguardandoRelato) {
      const preferencia = nlu.extrairPreferencia(analise.corrigido, ctx.agora, ctx.config);
      if (/^(se |.*\bou\b)/.test(analise.corrigido) || (preferencia.alternativas || []).length) {
        ze(ctx, "Qual valor e horário você quer propor? Escreva uma condição por vez. O pedido continua como está.");
        return;
      }
      const termos = conversaNegociacao.condicoes(texto);
      if (termos.incompleta || termos.itens.desconto > Math.round(proposto * 100) + (termos.itens.deslocamento || 0) + (termos.itens.adicionais || 0)) {
        ze(ctx, "Confira os valores separados. Por exemplo: mão de obra 155 e materiais 20.");
        return;
      }
      comandoCliente(ctx, {
        tipo: "propor_valor_texto", termos: Object.keys(termos.itens).length || termos.diagnostico ? termos : null, valor: proposto, pedidoId: atualNeg.id,
        preferencia, propostaBaseId: propostasV5.vigente(ctx.s, atualNeg.id)?.id || null,
      });
      return;
    }
    if (ctx.s.aguardandoRelato) {
      const pedido = pedidoPorId(ctx, ctx.s.aguardandoRelato);
      ctx.s.aguardandoRelato = null;
      if (!exigir(ctx, "relatar_problema", { tipo: "tive_problema", pedidoId: pedido.id }, pedido)) return;
      salvar(ctx, model.relatarProblema(pedido), "cliente");
      ze(ctx, "Obrigado por contar. Registrei o que aconteceu.");
      falarComEquipe(ctx, "problema");
      return;
    }
    if (!ctx.s.iniciada) {
      ctx.s.iniciada = true;
      primeiraMensagem(ctx, analise);
      return;
    }
    const relay = relayDoCliente(ctx);
    if (relay && !["cancelar", "trocar_profissional", "alterar", "status", "como_funciona", "preco", "reordenar", "novo_pedido", "humano", "nao_atendido", "minha_conta", "historico"].includes(intencao)) {
      repassarResposta(ctx, relay, texto);
      return;
    }
    if (ctx.s.confirmacao && (intencao === "sim" || intencao === "nao")) {
      resolverConfirmacao(ctx, intencao === "sim");
      return;
    }
    if (resolverPistaPorTexto(ctx, analise)) return;
    if (tratarForaDaArea(ctx, analise)) return;
    if (tratarIntencaoGlobal(ctx, analise)) return;
    porEstado(ctx, analise);
  }

  /*
   * Cidade real ou região que a demonstração não tem (C4, C7, 10.4). Sem
   * problema na mensagem, responde e mostra as quatro regiões; com problema,
   * guarda a observação para a pergunta da região.
   */
  function tratarForaDaArea(ctx, analise, primeira = false) {
    const fora = analise.interpretacao.foraDaArea;
    if (!fora || analise.campos.regiao) return false;
    if (analise.campos.categoria || analise.campos.problemaId || analise.campos.ambiguo) {
      ctx.foraDaArea = fora;
      return false;
    }
    responderForaDaArea(ctx, fora, saudacaoPrefixo(ctx, primeira));
    return true;
  }

  function textoForaDaArea(fora) {
    if (fora && fora.tipo === "cidade") return `Ainda não atendo essa cidade. Por enquanto, estou em ${TEXTO_RECORTES}.`;
    if (fora) return `Não reconheci esse lugar. Por enquanto, estou em ${TEXTO_RECORTES}.`;
    return `Por enquanto, estou em ${TEXTO_RECORTES}.`;
  }

  /*
   * Cobertura por cidade (V5, D6): diz que serviços têm alguém cadastrado em
   * cada cidade citada, sem prometer vaga. Sem cidade dos recortes, explica a área.
   */
  function responderCobertura(ctx, analise, prefixo = "") {
    const citadas = [...new Set(locais.citados(analise.original).map((item) => item.id))].filter((id) => ctx.catalogo.regioes[id]);
    if (!citadas.length) {
      responderForaDaArea(ctx, analise.interpretacao.foraDaArea, prefixo);
      return;
    }
    const juntar = (lista) => (lista.length > 1 ? `${lista.slice(0, -1).join(", ")} e ${lista[lista.length - 1]}` : lista[0]);
    const frases = citadas.map((id) => {
      const areas = ctx.catalogo.ordemCategorias.filter((categoria) => ctx.lista.some((item) => item.ativo !== false && item.categoria === categoria && item.regioes.includes(id)));
      const nome = ctx.catalogo.regioes[id].nome;
      if (!areas.length) return `em ${nome}, por enquanto, ninguém cadastrado`;
      return `em ${nome}, ${juntar(areas.map((categoria) => ctx.catalogo.categorias[categoria].minuscula))}`;
    });
    ze(ctx, `${prefixo}Hoje tenho profissionais assim: ${frases.join("; ")}. A vaga depende da agenda de cada um. Me conta o que precisa e quando, que eu procuro.`);
  }

  function responderForaDaArea(ctx, fora, prefixo = "") {
    const pedido = atual(ctx);
    const vinculo = pedido && pedido.estado === "draft" ? vinculoPedido(pedido, ["draft"], { etapa: "regiao" }) : null;
    if (pedido && pedido.estado === "draft" && pedidoComDados(pedido) && !pedido.regiao) fluxo(ctx, pedido).etapa = "regiao";
    perguntarCidade(ctx, `${prefixo}${textoForaDaArea(fora)} É para alguma dessas?`, vinculo);
  }

  function primeiraMensagem(ctx, analise) {
    const intencao = analise.intencao.nome;
    const saida = analise.interpretacao;
    if (["saudacao", "agradecimento", "despedida", "desconhecido", "sim", "nao", "nao_sei", "seguro", "pular_foto", "escolha", "status"].includes(intencao)
      && !temDados(analise.campos) && !saida.referencias.profissionalAnterior && !saida.foraDaArea) {
      if (intencao === "desconhecido" && analise.palavras >= 2 && !analise.pergunta) {
        const pedido = novoPedido(ctx);
        fluxo(ctx, pedido).fotoPedida = true;
        perguntar(ctx, pedido, "problema", saudacaoPrefixo(ctx, true));
        return;
      }
      if (intencao === "status" && ativos(ctx).length) {
        ze(ctx, `${saudacaoPrefixo(ctx, true)}${fraseStatus(ctx)}`);
        return;
      }
      abertura(ctx);
      return;
    }
    if (tratarForaDaArea(ctx, analise, true)) return;
    if (tratarIntencaoGlobal(ctx, analise, true)) return;
    const pedido = novoPedido(ctx);
    receberProblema(ctx, pedido, analise, true);
  }

  // Leva em conta o que a conta lembra (região e período), só com sessão ativa (seção 7.5).
  function personalizar(ctx, pedido, campos, saida, patch) {
    const estado = fluxo(ctx, pedido);
    const conta = contaCliente(ctx);
    const ativa = sessaoAtivaCliente(ctx);
    if (saida.referencias.enderecoSalvo && ativa && conta.regiao && !campos.regiao) {
      patch.regiao = conta.regiao;
      if (!estado.personalizado.includes("regiao")) estado.personalizado.push("regiao");
    } else if (ativa && conta.lembrarPreferencias && conta.regiao && !campos.regiao && !pedido.regiao) {
      patch.regiao = conta.regiao;
      if (!estado.personalizado.includes("regiao")) estado.personalizado.push("regiao");
    }
    const temQuandoNovo = Object.keys(campos.preferencia || {}).length || campos.urgencia === "urgente";
    if (ativa && conta.lembrarPreferencias && conta.preferencias.periodo && !temQuandoNovo && !temQuando(pedido)) {
      patch.preferencia = { ...(patch.preferencia || {}), periodo: conta.preferencias.periodo };
      patch.urgencia = patch.urgencia || "normal";
      if (!estado.personalizado.includes("periodo")) estado.personalizado.push("periodo");
    }
    const anterior = saida.referencias.profissionalAnterior;
    if (ativa && typeof anterior === "string") estado.preferir = anterior;
  }

  /*
   * Duas necessidades na mesma mensagem (C1). Uma necessidade de área ainda
   * ambígua ("chuveiro") recebe primeiro a pergunta de pista; depois seguem
   * os dois pedidos, ou um só quando as duas são da mesma área.
   */
  function oferecerDuasNecessidades(ctx, saida) {
    const ambiguidades = saida.ambiguidades.filter((item) => item.campo === "problema");
    let proxima = 0;
    const itens = saida.pedidos.slice(0, 2).map((item, indice) => {
      const campos = { ...camposDe(saida, indice), ambiguo: null };
      if (!campos.problemaId && !campos.categoria && ambiguidades[proxima]) {
        campos.ambiguo = [...ambiguidades[proxima].opcoes];
        proxima += 1;
      }
      return campos;
    });
    ctx.s.fila = itens;
    oferecerFila(ctx);
  }

  function pendenteDePista(fila) {
    return (fila || []).findIndex((item) => !item.categoria && item.ambiguo && item.ambiguo.length);
  }

  function perguntarPistaFila(ctx, indice) {
    const item = ctx.s.fila[indice];
    const chave = [...item.ambiguo].sort().join("|");
    const dados = ctx.catalogo.escolhas[chave];
    const escolha = escolhaDeProblemas(ctx, item.ambiguo);
    const pergunta = (dados && dados.pista) || escolha.pergunta;
    zeBotoes(ctx, `São dois serviços. Antes de procurar: ${pergunta.charAt(0).toLowerCase()}${pergunta.slice(1)}`, escolha.botoes.map((botao) => ({
      titulo: botao.titulo, comando: { tipo: "pista_fila", indice, problemaId: botao.id },
    })), { fila: true });
  }

  // Resposta escrita à pergunta de pista ("sai fria", "tá vazando").
  function resolverPistaPorTexto(ctx, analise) {
    const indice = pendenteDePista(ctx.s.fila);
    if (indice < 0) return false;
    const opcoes = ctx.s.fila[indice].ambiguo;
    const texto = analise.corrigido;
    let escolhido = analise.campos.problemaId && opcoes.includes(analise.campos.problemaId) ? analise.campos.problemaId : null;
    if (!escolhido && opcoes.includes("chuveiro_eletrico") && /\b(fri\w*|gelad\w*|esquent\w*|aquec\w*|queim\w*|resistencia|desarm\w*|morn\w*)\b/.test(texto)) escolhido = "chuveiro_eletrico";
    if (!escolhido && opcoes.includes("chuveiro_vazando") && /\b(vaz\w*|ping\w*|gotej\w*|escorr\w*|molh\w*)\b/.test(texto)) escolhido = "chuveiro_vazando";
    if (!escolhido) return false;
    comandoCliente(ctx, { tipo: "pista_fila", indice, problemaId: escolhido });
    return true;
  }

  function oferecerFila(ctx) {
    const pendente = pendenteDePista(ctx.s.fila);
    if (pendente >= 0) {
      perguntarPistaFila(ctx, pendente);
      return;
    }
    const itens = (ctx.s.fila || []).filter((item) => item.categoria);
    if (itens.length < 2) {
      ctx.s.fila = [];
      if (itens.length) comecarComCampos(ctx, itens[0]);
      else naoEntendido(ctx);
      return;
    }
    const [a, b] = itens;
    if (a.categoria === b.categoria) {
      ctx.s.fila = [];
      const extra = b.problemaId ? [`mais:${b.problemaId}`] : [];
      comecarComCampos(ctx, { ...a, detalhes: [...new Set([...(a.detalhes || []), ...extra])].slice(0, 8) }, "Os dois são da mesma área; um profissional resolve na mesma visita. ");
      return;
    }
    ctx.s.fila = itens;
    const profissional = (categoria) => ctx.catalogo.categorias[categoria].profissional;
    const nomeA = NOME_CURTO[a.problemaId] || "o primeiro";
    const nomeB = NOME_CURTO[b.problemaId] || "o segundo";
    zeBotoes(ctx, `São dois serviços: ${nomeA} é com ${profissional(a.categoria)} e ${nomeB} com ${profissional(b.categoria)}. Começo por qual?`, itens.map((item, indice) => ({
      titulo: capitalizar((NOME_CURTO[item.problemaId] || `Serviço ${indice + 1}`).replace(/^(a|o) /, "")).slice(0, 20),
      comando: { tipo: "comecar_por", indice },
    })), { fila: true });
  }

  function oferecerProximoDaFila(ctx, pedidoEnviado) {
    if (!ctx.s.fila || !ctx.s.fila.length) return;
    const proximo = ctx.s.fila[0];
    const base = { ...proximo, regiao: proximo.regiao || pedidoEnviado.regiao, preferencia: Object.keys(proximo.preferencia || {}).length ? proximo.preferencia : { ...pedidoEnviado.preferencia } };
    ctx.s.fila = [base];
    const regiao = base.regiao ? ` ${regiaoDe(ctx, base.regiao).em}` : "";
    const quando = Object.values(base.preferencia).some(Boolean) ? `, ${quandoTexto(ctx, { urgencia: base.urgencia, preferencia: { dia: null, periodo: null, horario: null, depoisDe: null, antesDe: null, ...base.preferencia } })}` : "";
    zeBotoes(ctx, `Quer que eu procure também alguém ${NOME_CURTO[base.problemaId] ? `para ${NOME_CURTO[base.problemaId]}` : "para o outro serviço"}${regiao}${quando}?`, [
      { titulo: "Procurar agora", comando: { tipo: "fila_agora" } },
      { titulo: "Depois", comando: { tipo: "fila_depois" } },
    ], { fila: true });
  }

  function comecarComCampos(ctx, campos, prefixo = "") {
    const pedido = novoPedido(ctx);
    const patch = patchDeCampos(pedido, campos, {});
    salvar(ctx, model.alterar(pedido, patch).pedido);
    avancar(ctx, pedidoPorId(ctx, pedido.id), prefixo);
  }

  function aplicarSinalContexto(ctx, pedido, prefixoAtual) {
    const atualizado = pedidoPorId(ctx, pedido.id);
    const estado = fluxo(ctx, atualizado);
    // Tomada ou interruptor esquentando: orientação conservadora e horário mais cedo (10.3).
    if (atualizado.detalhes.includes("aquecendo") && !estado.avisoAquecendo) {
      estado.avisoAquecendo = true;
      if (atualizado.urgencia !== "urgente") salvar(ctx, model.alterar(atualizado, { urgencia: "urgente" }).pedido);
      return `${prefixoAtual}Se der para fazer com segurança, desligue o disjuntor desse circuito e não use esse ponto até o profissional ver. Vou procurar o horário mais cedo. `;
    }
    if (atualizado.detalhes.includes("sem_parar") && atualizado.urgencia === "urgente" && !estado.avisoRegistro) {
      estado.avisoRegistro = true;
      return `${prefixoAtual}Se der para fazer com segurança, feche o registro de água desse ponto. Vou procurar o horário mais cedo. `;
    }
    if (atualizado.urgencia === "urgente") return prefixoAtual;
    if (atualizado.detalhes.includes("sem_parar")) {
      estado.avisoRegistro = true;
      salvar(ctx, model.alterar(atualizado, { urgencia: "urgente" }).pedido);
      return `${prefixoAtual}Se der para fazer com segurança, feche o registro de água desse ponto. Vou procurar o horário mais cedo. `;
    }
    if (atualizado.detalhes.includes("casa_toda")) {
      salvar(ctx, model.alterar(atualizado, { urgencia: "urgente" }).pedido);
      return `${prefixoAtual}Vou procurar o horário mais cedo. Enquanto isso, não mexa no quadro de luz nem na fiação. `;
    }
    return prefixoAtual;
  }

  function receberProblema(ctx, pedido, analise, primeira, prefixoExtra = "") {
    const { campos } = analise;
    const saida = analise.interpretacao;
    if (saida.pedidos.length > 1 && !(ctx.s.fila && ctx.s.fila.length)) {
      if (primeira && !contaRecorrente(ctx)) ze(ctx, SAUDACAO_NOVO);
      oferecerDuasNecessidades(ctx, saida);
      ctx.s.pedidos = ctx.s.pedidos.filter((item) => item.id !== pedido.id);
      ctx.s.atualId = null;
      return;
    }
    const estado = fluxo(ctx, pedido);
    if (campos.alternativas) estado.alternativas = campos.alternativas;
    const patch = patchDeCampos(pedido, campos, { sobrescrever: estado.etapa === "problema" ? ["categoria", "problemaId", "tipo"] : [] });
    if (campos.ambiguo && !campos.problemaId && saida.confiancaProblema < ctx.config.CONFIANCA_MINIMA) {
      estado.ambiguo = campos.ambiguo;
      if (!patch.categoria && campos.categoria) patch.categoria = campos.categoria;
    }
    personalizar(ctx, pedido, campos, saida, patch);
    const urgenteAntes = pedido.urgencia === "urgente";
    const atualizado = salvar(ctx, model.alterar(pedido, patch).pedido);
    ctx.s.naoEntendidos = 0;
    let prefixo = `${saudacaoPrefixo(ctx, primeira)}${prefixoExtra}`;
    if (atualizado.urgencia === "urgente" && !urgenteAntes) prefixo += "Vou procurar o horário mais cedo possível. ";
    prefixo = aplicarSinalContexto(ctx, atualizado, prefixo);
    const referencias = saida.referencias;
    const precisaAcesso = analise.tipos.includes("precisa_acesso");
    if (precisaAcesso) {
      if (referencias.enderecoSalvo && !referencias.profissionalAnterior) pedirAcessoParaReferencia(ctx, "usar_endereco_salvo", { tipo: "usar_endereco", pedidoId: atualizado.id }, atualizado, prefixo);
      else if (referencias.profissionalAnterior) pedirAcessoParaReferencia(ctx, "mesmo_profissional", { tipo: "mesmo_profissional", pedidoId: atualizado.id }, atualizado, prefixo);
      else pedirAcessoParaReferencia(ctx, "ver_historico", { tipo: "historico" }, atualizado, prefixo);
      return;
    }
    if (estado.preferir && !exigir(ctx, "mesmo_profissional", { tipo: "mesmo_profissional", pedidoId: atualizado.id }, null)) return;
    const final = pedidoPorId(ctx, atualizado.id);
    const proxima = proximaEtapa(ctx, final);
    if (proxima === "buscar" && primeira && !contaRecorrente(ctx)) {
      ze(ctx, prefixo.trim());
      buscar(ctx, final);
      return;
    }
    if (proxima === "buscar" && primeira && contaRecorrente(ctx) && prefixo === `Oi, ${primeiroNomeCliente(ctx)}! `) {
      buscar(ctx, final, { saudacaoNome: true });
      return;
    }
    avancar(ctx, final, prefixo);
  }

  // Referência a dado da conta sem sessão: sem conta, explica; com conta, pede acesso.
  function pedirAcessoParaReferencia(ctx, operacao, comando, pedido, prefixo) {
    if (!contaCliente(ctx)) {
      ze(ctx, `${prefixo}Ainda não tenho seu endereço nem seu histórico, porque você ainda não tem conta aqui. Ela é criada no primeiro pedido.`);
      avancar(ctx, pedido);
      return;
    }
    if (prefixo) ze(ctx, prefixo.trim());
    exigir(ctx, operacao, comando, null);
  }

  function tratarIntencaoGlobal(ctx, analise, primeira = false) {
    const intencao = analise.intencao.nome;
    const saida = analise.interpretacao;
    const prefixo = saudacaoPrefixo(ctx, primeira);
    switch (intencao) {
      case "cancelar":
        intencaoCancelar(ctx);
        return true;
      case "trocar_profissional":
        intencaoTrocar(ctx);
        return true;
      case "alterar":
        intencaoAlterar(ctx, analise);
        return true;
      case "status":
        ze(ctx, `${prefixo}${fraseStatus(ctx)}`);
        return true;
      case "como_funciona":
        ze(ctx, `${prefixo}Você me conta o que precisa, eu indico até 3 profissionais com horário na sua região e você toca no nome para pedir.`);
        ze(ctx, "O profissional aceita e você confirma. Pedir não tem custo para você; o valor do serviço você combina com o profissional.");
        retomar(ctx, true);
        return true;
      case "preco":
        intencaoPreco(ctx, prefixo, analise);
        return true;
      case "comissao":
        ze(ctx, `${prefixo}O Seu Zé fica com ${ctx.config.PERCENTUAL_COMISSAO}% do valor final do serviço após os descontos. Os materiais ficam fora dessa conta. Pedir não tem custo para você.`);
        return true;
      case "plano_pro":
        indicarPrestadores(ctx, `O Plano Pro é para profissionais. Custa ${moeda(ctx.config.PLANO_PRO_MENSAL)} por mês e inclui agenda em lote, perfil ampliado e indicadores. Para assinar, abra Seu Zé | Prestadores.`);
        return true;
      case "acesso_prestador":
        indicarPrestadores(ctx, "Sua conta de trabalho fica em Seu Zé | Prestadores. Abra o canal e escolha Já tenho conta para entrar.");
        return true;
      case "canal_prestador":
        indicarPrestadores(ctx, "Aqui é o Seu Zé, para quem precisa de um serviço. Em Seu Zé | Prestadores você pode se cadastrar ou entrar na sua conta.");
        return true;
      case "onde_cadastrar":
        indicarPrestadores(ctx, "Para contratar, você cria sua conta aqui no primeiro pedido. Para oferecer serviços, abra Seu Zé | Prestadores e escolha Quero me cadastrar.");
        return true;
      case "canal_cliente":
        ze(ctx, "Sim, você pode pedir por aqui no Seu Zé. Conte o que precisa em casa, a cidade e o melhor horário.");
        return true;
      case "canal":
        indicarPrestadores(ctx, "Você pode pedir seu serviço aqui nesta página do Seu Zé. A conversa imita o WhatsApp e funciona no navegador. Para oferecer serviços, abra Seu Zé | Prestadores.");
        return true;
      case "reordenar":
        intencaoReordenar(ctx, analise);
        return true;
      case "detalhes":
        return intencaoDetalhes(ctx, analise);
      case "novo_pedido":
        intencaoNovo(ctx, analise);
        return true;
      case "humano":
        if (prefixo) ze(ctx, prefixo.trim());
        falarComEquipe(ctx);
        return true;
      case "nao_atendido": {
        const item = ctx.catalogo.naoAtendidos.find((servico) => servico.nome === analise.intencao.servico);
        const inicio = item && item.frase ? `${item.frase} ` : (analise.intencao.servico ? `${capitalizar(analise.intencao.servico)} eu não faço. ` : "");
        ze(ctx, `${prefixo}${inicio}Por enquanto atendo hidráulica, eletricidade e pequenos reparos.`);
        return true;
      }
      case "pergunta":
        responderPergunta(ctx, analise, prefixo);
        return true;
      case "historico":
        if (!exigirReferencia(ctx, "ver_historico", { tipo: "historico" })) return true;
        responderHistorico(ctx, saida, prefixo);
        return true;
      case "minha_conta":
        comandoCliente(ctx, { tipo: "minha_conta" });
        return true;
      case "precisa_acesso": {
        if (temDados(analise.campos)) return false;
        const referencias = saida.referencias;
        const operacao = referencias.pedidoAnterior ? "ver_historico" : referencias.profissionalAnterior ? "mesmo_profissional" : "usar_endereco_salvo";
        const comando = operacao === "ver_historico" ? { tipo: "historico" } : operacao === "mesmo_profissional" ? { tipo: "mesmo_profissional" } : { tipo: "usar_endereco" };
        exigirReferencia(ctx, operacao, comando, prefixo);
        return true;
      }
      case "avaliar": {
        const anterior = saida.referencias.profissionalAnterior;
        const conta = contaCliente(ctx);
        const alvo = conta && repositorio.historico(ctx.s.pedidos, conta).find((item) => item.estado === "completed" && item.avaliacao === null
          && (!anterior || anterior === true || item.profissionalId === anterior));
        if (!exigirReferencia(ctx, "avaliar", { tipo: "avaliar_lista" }, prefixo)) return true;
        if (!alvo) {
          ze(ctx, `${prefixo}Não encontrei serviço concluído sem avaliação na sua conta.`);
          return true;
        }
        ctx.s.atualId = alvo.id;
        comandoCliente(ctx, { tipo: "deu_certo" });
        return true;
      }
      case "cadastro_profissional": {
        const sugestao = sugestaoCadastroPro(ctx, analise);
        const regiao = sugestao.regioes[0] && ctx.catalogo.regioes[sugestao.regioes[0]];
        const periodo = sugestao.periodos[0] === "manha" ? " de manhã" : sugestao.periodos[0] === "tarde" ? " à tarde" : "";
        const local = regiao ? ` em ${regiao.nome}${periodo}` : "";
        indicarPrestadores(ctx, `${prefixo}Aqui você contrata serviços. Quer oferecer os seus${local}? Abra Seu Zé | Prestadores para fazer cadastro ou entrar.`);
        return true;
      }
      case "saudacao": {
        const pedido = atual(ctx);
        if (pedido && pedido.estado === "draft" && pedidoComDados(pedido)) {
          ze(ctx, "Oi! Vamos continuar.");
          retomar(ctx, true);
        } else if (ativos(ctx).length) {
          ze(ctx, `Oi! ${fraseStatus(ctx)}`);
        } else {
          abertura(ctx);
        }
        return true;
      }
      case "agradecimento":
        ze(ctx, agradecimentoNoContexto(ctx));
        return true;
      case "despedida":
        ze(ctx, "Até logo! Se precisar, é só chamar.");
        return true;
      default:
        return false;
    }
  }

  // "Obrigado" no meio do atendimento: resposta curta, coerente com o estado (10.2).
  function agradecimentoNoContexto(ctx) {
    const pedido = atual(ctx);
    const item = pedido && pedido.profissionalId ? pessoa(ctx, pedido.profissionalId) : null;
    if (pedido && item && ["pending", "countered"].includes(pedido.estado)) return `Por nada! Te aviso aqui quando ${oNome(item)} responder.`;
    if (pedido && item && pedido.estado === "accepted") return "Por nada! Você pode conferir as condições e seguir com a reserva.";
    if (pedido && item && pedido.estado === "reserved") return `Por nada! Está tudo certo com ${oNome(item)}, ${agenda.descreverVaga(pedido.vaga, ctx.agora)}.`;
    if (pedido && pedido.estado === "draft" && ["opcoes", "sem_opcoes"].includes(fluxo(ctx, pedido).etapa)) return "Por nada! Quando quiser, é só tocar no nome de quem você prefere.";
    if (pedido && pedido.estado === "draft" && pedidoComDados(pedido)) return "Por nada! Vamos continuar quando você quiser.";
    return "Por nada! Se precisar, é só chamar.";
  }

  // Perguntas gerais (10.2): resposta curta e honesta, depois volta ao ponto da conversa.
  function responderPergunta(ctx, analise, prefixo = "") {
    const saida = analise.interpretacao;
    const pedido = atual(ctx);
    const comOpcoes = pedido && ["draft", "declined"].includes(pedido.estado) && fluxo(ctx, pedido).opcoes.length > 0;
    switch (saida.assunto) {
      case "confianca":
        ze(ctx, `${prefixo}Indico pela área, região, horário e avaliações de clientes. A equipe da ZeTech analisa o cadastro antes de liberar pedidos. A demonstração não verifica identidade nem antecedentes.`);
        break;
      case "tempo":
        ze(ctx, `${prefixo}Peço que o profissional responda em até 15 minutos. Depois do aceite e da confirmação do sinal, o horário fica reservado.`);
        break;
      case "pagamento":
        ze(ctx, `${prefixo}Consulta e orçamento são gratuitos. O sinal confirma o horário e é abatido do valor final. Depois do serviço, você confere o fechamento e paga o saldo aqui na conversa, por Pix ou cartão.`);
        break;
      case "cobertura":
        responderCobertura(ctx, analise, prefixo);
        return;
      case "recomendacao":
        responderRecomendacao(ctx, analise, pedido, prefixo);
        return;
      default:
        naoEntendido(ctx);
        return;
    }
    if (comOpcoes) {
      ze(ctx, "Quando quiser, é só tocar no nome de quem você prefere.");
      return;
    }
    retomar(ctx, true);
  }

  // "Ela é boa?", "qual você recomenda?": dados de quem foi citado, sem eleger um melhor.
  function responderRecomendacao(ctx, analise, pedido, prefixo) {
    const opcoes = pedido ? fluxo(ctx, pedido).opcoes || [] : [];
    const escolha = analise.campos.escolha;
    const citadoId = (escolha && escolha.ids && escolha.ids[0]) || analise.interpretacao.referencias.pronome || null;
    const citado = citadoId ? pessoa(ctx, citadoId) : null;
    if (citado) {
      const opcao = opcoes.find((item) => item.profissionalId === citado.id);
      const avaliacao = citado.avaliacaoSimulada ? `tem ⭐ ${citado.avaliacaoSimulada.toFixed(1).replace(".", ",")} em ${citado.avaliacoesSimuladas} avaliações · ${citado.servicosSimulados} serviços` : "é nova no Seu Zé";
      const anos = citado.anosExperiencia ? `, ${citado.anosExperiencia} anos de experiência` : "";
      const paraVoce = opcao ? ` Para o seu pedido: ${vagaCurta(ctx, opcao.vaga)}, estimativa de ${moeda(opcao.estimativa)}.` : "";
      ctx.s.ultimoProfissional = citado.id;
      ze(ctx, `${prefixo}${capitalizar(oNome(citado))} ${avaliacao}${anos}.${paraVoce}`);
      return;
    }
    if (opcoes.length) {
      const porHorario = [...opcoes].sort((a, b) => a.vaga.inicio - b.vaga.inicio)[0];
      const porNota = [...opcoes].sort((a, b) => (pessoa(ctx, b.profissionalId).avaliacaoSimulada || 0) - (pessoa(ctx, a.profissionalId).avaliacaoSimulada || 0))[0];
      const cedo = pessoa(ctx, porHorario.profissionalId);
      const nota = pessoa(ctx, porNota.profissionalId);
      const fim = cedo.id === nota.id
        ? `${capitalizar(oNome(cedo))} tem o horário mais cedo e a melhor avaliação.`
        : `Se o horário pesa mais, ${oNome(cedo)} vai mais cedo; se a avaliação pesa mais, ${oNome(nota)} tem a nota mais alta.`;
      ze(ctx, `${prefixo}Não escolho por você: a lista segue o horário mais perto do que você pediu e as avaliações. ${fim}`);
      return;
    }
    ze(ctx, `${prefixo}Quando eu mostrar as opções, conto a avaliação, a experiência e o horário de cada um, e você escolhe.`);
    retomar(ctx, true);
  }

  // Encaminhamento para atendimento humano: a equipe da ZeTech (simulada nesta demonstração).
  function falarComEquipe(ctx, motivo = "geral") {
    ze(ctx, "Vou chamar a equipe da ZeTech.");
    const texto = {
      geral: "Oi! Aqui é da equipe ZeTech. O Seu Zé me chamou. Me conta em uma frase o que precisa consertar e em qual região, que eu ajudo a seguir com o pedido.",
      problema: `Oi, ${primeiroNomeCliente(ctx)}. Sinto muito pelo problema. Vamos conferir o que aconteceu e responder por aqui.`,
    }[motivo];
    ze(ctx, `*Equipe ZeTech*\n${texto}`, { equipe: true });
  }

  // Referência à conta: sem conta explica em uma frase; com conta, passa pelo guarda.
  function exigirReferencia(ctx, operacao, comando, prefixo = "") {
    if (!contaCliente(ctx)) {
      ze(ctx, `${prefixo}Você ainda não tem conta aqui, então não tenho histórico nem endereço salvo. A conta é criada no primeiro pedido, numa tela só.`);
      return false;
    }
    if (prefixo && !contas.sessaoAtiva(contaCliente(ctx), ctx.agoraReal, ctx.config, ctx.abaId)) ze(ctx, prefixo.trim());
    return exigir(ctx, operacao, comando, null);
  }

  function descreverHistorico(ctx, pedido) {
    const item = pessoa(ctx, pedido.profissionalId);
    const dias = clock.diferencaDias(clock.chaveDia(pedido.atualizadoEm || ctx.agora), clock.chaveDia(ctx.agora));
    const quando = dias <= 0 ? "hoje" : dias === 1 ? "ontem" : `há ${dias} dias`;
    const problema = (NOME_CURTO[pedido.problemaId] || "o serviço").replace(/^(a|o) /, "");
    const quem = pedido.profissionalRemovido || !item ? "profissional removido" : item.nome;
    if (pedido.estado === "cancelled") return `${capitalizar(problema)} com ${quem}, ${quando}: cancelado.`;
    const nota = pedido.avaliacao ? `, avaliado com ${pedido.avaliacao}` : ", sem avaliação";
    return `${capitalizar(problema)} com ${quem}, ${quando}: valor final ${moeda(pedido.valorFinal)}${nota}.`;
  }

  function responderHistorico(ctx, saida, prefixo = "") {
    const conta = contaCliente(ctx);
    const lista = repositorio.historico(ctx.s.pedidos, conta).filter((item) => item.estado === "completed");
    if (!lista.length) {
      ze(ctx, `${prefixo}Você ainda não tem serviço concluído por aqui.`);
      return;
    }
    const alvo = (saida && typeof saida.referencias.pedidoAnterior === "string" && lista.find((item) => item.id === saida.referencias.pedidoAnterior)) || lista[0];
    const item = pessoa(ctx, alvo.profissionalId);
    zeBotoes(ctx, `${prefixo}${alvo === lista[0] ? "Seu último serviço foi: " : ""}${descreverHistorico(ctx, alvo)}`, [
      { titulo: "Pedir de novo", comando: { tipo: "repetir", pedidoAnteriorId: alvo.id } },
    ], null);
    if (item) ctx.s.ultimoProfissional = item.id;
  }

  // Volta à pergunta pendente depois de uma intenção global.
  function retomar(ctx, repetir = false) {
    const pedido = atual(ctx);
    if (!pedido || !pedidoComDados(pedido) || !model.ativoOuReservado(pedido)) return;
    if (pedido.estado === "draft") {
      const etapa = fluxo(ctx, pedido).etapa;
      if (["opcoes", "sem_opcoes"].includes(etapa)) {
        if (fluxo(ctx, pedido).opcoes.length) mensagemOpcoes(ctx, pedido, fluxo(ctx, pedido).opcoes);
        else orientarSemOferta(ctx, pedido);
        return;
      }
      if (["escolhido", "enviado"].includes(etapa)) return;
      perguntar(ctx, pedido, etapa);
      return;
    }
    if (repetir) return;
    ze(ctx, fraseStatus(ctx));
  }

  function respostaContexto(texto, chave) {
    if (chave === "vazao") {
      if (/\b(sem parar|escorr\w*|jorr\w*|muito|direto|nao para)\b/.test(texto)) return "sem_parar";
      if (/\b(ping\w*|gota\w*|gotinha|pouco|so pingando)\b/.test(texto)) return "pingando";
    }
    if (chave === "alcance") {
      if (/\b(casa toda|casa inteira|tudo|toda|todos|varios|vario|mais lugares)\b/.test(texto)) return "casa_toda";
      if (/\b(so|um|nesse|neste|esse|este|apenas|somente|ali)\b/.test(texto)) return "um_ponto";
    }
    return null;
  }

  function porEstado(ctx, analise) {
    const intencao = analise.intencao.nome;
    let pedido = atual(ctx);
    if (!pedido || !model.ativoOuReservado(pedido)) {
      if (pedido && pedido.estado === "completed" && fluxo(ctx, pedido).avaliando) {
        if (avaliarPorTexto(ctx, pedido, analise)) return;
      }
      if (pedido && pedido.estado === "completed" && fluxo(ctx, pedido).etapa === "pos_servico") {
        if (/\b(deu certo|tudo certo|deu tudo certo|ficou bom|ficou otimo|sim)\b/.test(analise.corrigido)) {
          comandoCliente(ctx, { tipo: "deu_certo" });
          return;
        }
        if (/\b(problema|nao deu|deu errado|ruim|nao ficou)\b/.test(analise.corrigido)) {
          comandoCliente(ctx, { tipo: "tive_problema" });
          return;
        }
      }
      if (aceitaComoProblema(analise) && (analise.campos.servicoTermo || temDados(analise.campos))) {
        pedido = novoPedido(ctx);
        receberProblema(ctx, pedido, analise, false);
        return;
      }
      if (intencao === "desconhecido" && analise.palavras >= 2 && !analise.pergunta) {
        pedido = novoPedido(ctx);
        fluxo(ctx, pedido).fotoPedida = true;
        perguntar(ctx, pedido, "problema");
        return;
      }
      naoEntendido(ctx);
      return;
    }
    const estado = fluxo(ctx, pedido);
    if (pedido.estado === "draft" && !pedidoComDados(pedido)) {
      if (aceitaComoProblema(analise) || analise.campos.categoria || analise.campos.ambiguo) {
        receberProblema(ctx, pedido, analise, false);
        return;
      }
      if (temDados(analise.campos)) {
        salvar(ctx, model.alterar(pedido, patchDeCampos(pedido, analise.campos)).pedido);
        ze(ctx, "Anotado. E qual é o problema? Me conta o que está acontecendo.");
        return;
      }
      naoEntendido(ctx);
      return;
    }
    if (analise.interpretacao.trocaImplicita && pedido.estado === "draft") {
      confirmarTrocaDeServico(ctx, pedido, analise);
      return;
    }
    if (analise.interpretacao.mudancaDeAssunto) {
      mudarDeAssunto(ctx, pedido, analise);
      return;
    }
    if (estado.aguardandoAlteracao && temDados(analise.campos)) {
      estado.aguardandoAlteracao = false;
      alterarPedido(ctx, pedido, analise.campos);
      return;
    }
    switch (pedido.estado) {
      case "draft":
        etapaDraft(ctx, pedido, analise);
        return;
      case "selected":
        if (intencao === "sim") comandoCliente(ctx, { tipo: "continuar_pedido" });
        else if (intencao === "nao" || /\bver outr/.test(analise.corrigido)) verOutras(ctx, pedido);
        else if (analise.campos.escolha && escolherPorTexto(ctx, pedido, analise.campos.escolha)) return;
        else if (temCampoMaterial(analise.campos)) alterarPedido(ctx, pedido, analise.campos);
        else naoEntendido(ctx);
        return;
      case "pending": {
        if (temCampoMaterial(analise.campos) && analise.campos.correcao) {
          alterarPedido(ctx, pedido, analise.campos);
          return;
        }
        if (aceitaComoProblema(analise) && analise.campos.problemaId && analise.campos.problemaId !== pedido.problemaId) {
          intencaoNovo(ctx, analise);
          return;
        }
        const item = pessoa(ctx, pedido.profissionalId);
        ze(ctx, `Ainda estou esperando a resposta ${daONome(item)}. Te aviso aqui assim que ${ela(item)} responder.`);
        return;
      }
      case "countered":
        if (intencao === "sim") aceitarProposta(ctx, pedido);
        else if (intencao === "nao" || /\bver outr/.test(analise.corrigido)) verOutras(ctx, pedido);
        else if (temCampoMaterial(analise.campos)) alterarPedido(ctx, pedido, analise.campos);
        else naoEntendido(ctx);
        return;
      case "accepted":
        if (intencao === "sim") confirmar(ctx, pedido);
        else if (intencao === "nao") {
          zeBotoes(ctx, "Sem problema. Quer ver outras opções ou cancelar?", [
            { titulo: "Ver outras opções", comando: { tipo: "ver_outras" } },
            { titulo: "Cancelar", comando: { tipo: "cancelar" } },
          ], vinculoPedido(pedido, ["accepted"]));
        } else if (temCampoMaterial(analise.campos)) alterarPedido(ctx, pedido, analise.campos);
        else naoEntendido(ctx);
        return;
      case "declined":
        if (analise.campos.escolha && escolherPorTexto(ctx, pedido, analise.campos.escolha)) return;
        if (temCampoMaterial(analise.campos)) alterarPedido(ctx, pedido, analise.campos);
        else naoEntendido(ctx);
        return;
      case "reserved":
        if (temCampoMaterial(analise.campos) && (analise.campos.correcao || intencao === "alterar")) {
          alterarPedido(ctx, pedido, analise.campos);
          return;
        }
        if (aceitaComoProblema(analise) && analise.campos.categoria) {
          intencaoNovo(ctx, analise);
          return;
        }
        ze(ctx, `${fraseStatus(ctx)} Se precisar remarcar ou cancelar, é só me escrever.`);
        return;
      default:
        naoEntendido(ctx);
    }
  }

  // "esquece o chuveiro, agora é a tomada": troca o problema do rascunho com confirmação curta.
  function mudarDeAssunto(ctx, pedido, analise) {
    const campos = analise.campos;
    if (pedido.estado !== "draft") {
      intencaoNovo(ctx, analise);
      return;
    }
    // O rascunho anterior sai; o novo herda região e "quando" só se a mensagem não trouxer os seus.
    const antes = NOME_CURTO[pedido.problemaId] || "o pedido anterior";
    salvar(ctx, model.cancelar(pedido));
    const herdado = {};
    if (!campos.regiao && pedido.regiao) herdado.regiao = pedido.regiao;
    if (!Object.keys(campos.preferencia).length && !campos.urgencia) {
      herdado.preferencia = { ...pedido.preferencia };
      herdado.urgencia = pedido.urgencia;
    }
    const novo = novoPedido(ctx, herdado);
    fluxo(ctx, novo).personalizado = [...fluxo(ctx, pedido).personalizado];
    const agora = NOME_CURTO[campos.problemaId];
    receberProblema(ctx, novo, analise, false, `Certo, deixei ${antes} de lado${agora && agora !== antes ? `; agora é ${agora}` : ""}. `);
  }

  /*
   * D12c: outra área citada sem "esquece", "em vez de" ou "na verdade" não
   * substitui o rascunho em silêncio. Guarda só os campos estruturados e
   * pergunta. Nada é enviado, reservado ou cobrado até a resposta.
   */
  function confirmarTrocaDeServico(ctx, pedido, analise) {
    const campos = analise.campos;
    const token = novoToken(ctx);
    ctx.s.confirmacao = { tipo: "trocar_servico", token, pedidoId: pedido.id, versao: pedido.versao, estado: pedido.estado, campos };
    const novo = NOME_CURTO[campos.problemaId] || `o serviço de ${ctx.catalogo.categorias[campos.categoria].minuscula}`;
    const lugar = pedido.regiao ? ` ${lugarDe(ctx, pedido)}` : "";
    zeBotoes(ctx, `Seu pedido atual é ${paraProblema(ctx, pedido)}${lugar}. Você quer trocar para ${novo} ou manter o pedido atual?`, [
      { titulo: "Trocar o serviço", comando: { tipo: "confirmacao", aceitar: true } },
      { titulo: "Manter o atual", comando: { tipo: "confirmacao", aceitar: false } },
    ], vinculoPedido(pedido, [pedido.estado], { confirmacao: token }));
  }

  // Troca confirmada: mesmo caminho de "esquece a torneira, agora é a cortina", a partir dos campos guardados.
  function trocarServicoConfirmado(ctx, pedido, campos) {
    const referencias = { profissionalAnterior: null, enderecoSalvo: false, pedidoAnterior: null, pronome: null };
    mudarDeAssunto(ctx, pedido, { campos, interpretacao: { pedidos: [{}], referencias, confiancaProblema: campos.problemaId ? 1 : 0 }, tipos: [] });
  }

  function etapaDraft(ctx, pedido, analise) {
    const estado = fluxo(ctx, pedido);
    const etapa = estado.etapa;
    const intencao = analise.intencao.nome;
    const { campos } = analise;

    if (etapa === "opcoes" || etapa === "sem_opcoes" || etapa === "escolhido") {
      if (campos.escolha && escolherPorTexto(ctx, pedido, campos.escolha)) return;
      if (temCampoMaterial(campos)) {
        alterarPedido(ctx, pedido, campos);
        return;
      }
      if (/\boutro horario\b/.test(analise.corrigido)) {
        comandoCliente(ctx, { tipo: "outro_horario_cliente" });
        return;
      }
      if (intencao === "sim" && estado.opcoes.length) {
        mensagemOpcoes(ctx, pedido, estado.opcoes);
        return;
      }
      // D12c: "e agora?", "o que posso fazer?" depois da busca sem oferta.
      if (etapa === "sem_opcoes") {
        orientarSemOferta(ctx, pedido);
        return;
      }
      naoEntendido(ctx);
      return;
    }
    coletar(ctx, pedido, analise, etapa);
  }

  function coletar(ctx, pedido, analise, etapa) {
    const estado = fluxo(ctx, pedido);
    const { campos } = analise;
    if (campos.alternativas) estado.alternativas = campos.alternativas;
    const intencao = analise.intencao.nome;
    const texto = analise.corrigido;
    const correcao = campos.correcao || intencao === "alterar";
    let sobrescrever = [];
    let respondeu = false;

    switch (etapa) {
      case "problema":
        if (aceitaComoProblema(analise) || campos.categoria || campos.ambiguo) {
          receberProblema(ctx, pedido, analise, false);
          return;
        }
        break;
      case "ambiguo":
      case "categoria_problema": {
        const escolhido = campos.problemaId
          || (estado.ambiguo || []).find((id) => nlu.contem(texto, (NOME_CURTO[id] || "").replace(/^(a|o) /, "")));
        if (escolhido) {
          comandoCliente(ctx, { tipo: "ambiguo", problemaId: escolhido, campos }, true);
          return;
        }
        if (campos.ambiguo && etapa === "categoria_problema") {
          estado.ambiguo = campos.ambiguo;
          perguntar(ctx, pedido, "ambiguo");
          return;
        }
        break;
      }
      case "contexto": {
        const chave = ctx.catalogo.problema(pedido.problemaId).contexto;
        const resposta = respostaContexto(texto, chave);
        if (resposta) {
          comandoCliente(ctx, { tipo: "contexto", resposta, campos }, true);
          return;
        }
        // Resposta livre: a pergunta é opcional, segue sem ela.
        respondeu = true;
        break;
      }
      case "regiao_quando":
      case "regiao":
      case "quando":
        if (campos.urgencia === "urgente") {
          salvar(ctx, model.alterar(pedido, { urgencia: "urgente" }).pedido);
          respondeu = true;
        }
        if (campos.regiao) sobrescrever.push("regiao");
        if (Object.keys(campos.preferencia).length || campos.urgencia === "normal" || /\b(qualquer|tanto faz|nao tenho preferencia|sem preferencia)\b/.test(texto)) {
          sobrescrever = [...sobrescrever, "dia", "periodo", "horario", "depoisDe", "antesDe"];
          respondeu = true;
          if (!Object.keys(campos.preferencia).length && !campos.urgencia && !temQuando(pedido)) salvar(ctx, model.alterar(pedido, { urgencia: "normal" }).pedido);
        }
        if (campos.regiao) respondeu = true;
        if (etapa === "regiao" && !campos.regiao && !temDados(campos) && intencao !== "nao_sei") {
          perguntarCidade(ctx, `Por enquanto, estou em ${TEXTO_RECORTES}. É para alguma dessas?`, vinculoPedido(pedido, ["draft"], { etapa: "regiao" }));
          return;
        }
        break;
      default:
        break;
    }

    const extras = aplicarExtras(ctx, pedido.id, campos, correcao, sobrescrever);
    if (!respondeu && !extras) {
      naoEntendido(ctx);
      return;
    }
    ctx.s.naoEntendidos = 0;
    const atualizado = pedidoPorId(ctx, pedido.id);
    if (!temQuando(atualizado) && /\b(qualquer|tanto faz)\b/.test(texto)) salvar(ctx, model.alterar(atualizado, { urgencia: "normal", preferencia: {} }).pedido);
    avancar(ctx, pedidoPorId(ctx, pedido.id), aplicarSinalContexto(ctx, pedidoPorId(ctx, pedido.id), ""));
  }

  // Aplica os campos extras de uma mensagem. Devolve true se algo mudou.
  function aplicarExtras(ctx, pedidoId, campos, correcao, sobrescrever) {
    const pedido = pedidoPorId(ctx, pedidoId);
    const patch = patchDeCampos(pedido, campos, { correcao, sobrescrever });
    if (!Object.keys(patch).length) return false;
    const resultado = model.alterar(pedido, patch);
    if (resultado.efeito === "sem_mudanca") return false;
    salvar(ctx, resultado.pedido);
    return true;
  }

  // ---------- Alterações ----------

  function intencaoAlterar(ctx, analise) {
    const pedido = atual(ctx);
    if (!pedido || (!pedidoComDados(pedido) && pedido.estado === "draft")) {
      if (temDados(analise.campos)) {
        const novo = pedido || novoPedido(ctx);
        receberProblema(ctx, novo, analise, false);
        return;
      }
      ze(ctx, "Você ainda não tem nenhum pedido. Me conta o que está acontecendo aí.");
      return;
    }
    if (model.FINAIS.includes(pedido.estado)) {
      zeBotoes(ctx, `${pedido.estado === "completed" ? "Esse pedido já foi concluído" : "Esse pedido foi cancelado"} e não dá para mudar. Quer abrir um novo pedido?`, [
        { titulo: "Abrir novo pedido", comando: { tipo: "novo_depois" } },
        { titulo: "Agora não", comando: { tipo: "agora_nao" } },
      ], null);
      return;
    }
    if (!temCampoMaterial(analise.campos)) {
      fluxo(ctx, pedido).aguardandoAlteracao = true;
      ze(ctx, pedido.estado === "draft" ? "O que você quer mudar? Pode escrever, por exemplo: sexta de manhã ou muda pra Zona Norte." : "Para quando você quer mudar? Pode escrever, por exemplo: sexta de manhã.");
      return;
    }
    if (pedido.estado === "draft" && !["opcoes", "sem_opcoes", "escolhido"].includes(fluxo(ctx, pedido).etapa)) {
      const mudou = aplicarExtras(ctx, pedido.id, analise.campos, true, []);
      const prefixo = mudou ? `${descreverMudanca(ctx, pedido, pedidoPorId(ctx, pedido.id), model.camposAlterados(pedido, pedidoPorId(ctx, pedido.id)).materiais)} ` : "";
      avancar(ctx, pedidoPorId(ctx, pedido.id), prefixo);
      return;
    }
    alterarPedido(ctx, pedido, analise.campos);
  }

  function camposParaComando(campos) {
    return { categoria: campos.categoria || null, regiao: campos.regiao || null, urgencia: campos.urgencia || null, preferencia: { ...(campos.preferencia || {}) } };
  }

  function alterarPedido(ctx, pedido, campos) {
    const patch = patchDeCampos(pedido, campos, { correcao: true });
    if (!Object.keys(patch).length) {
      jaEstaAssim(ctx, pedido);
      return;
    }
    if (enviadoAoProfissional(pedido) && !exigir(ctx, "remarcar", { tipo: "alterar_campos", pedidoId: pedido.id, campos: camposParaComando(campos) }, pedido)) return;
    if (pedido.reservaAnterior && model.camposAlterados(pedido, model.aplicarPatch(pedido, patch)).materiais.length) {
      zeBotoes(ctx, "Já existe uma remarcação em andamento. Para mudar de novo, mantenha primeiro o horário confirmado.", [
        { titulo: "Manter horário anterior", comando: { tipo: "ver_outras" } },
      ], vinculoPedido(pedido, ["pending", "countered", "accepted"]));
      return;
    }
    const resultado = model.alterar(pedido, patch);
    const item = pessoa(ctx, pedido.profissionalId);
    switch (resultado.efeito) {
      case "sem_mudanca":
        jaEstaAssim(ctx, pedido);
        return;
      case "bloqueado":
        intencaoAlterar(ctx, { campos: { preferencia: {} } });
        return;
      case "nao_material":
        salvar(ctx, resultado.pedido);
        ze(ctx, "Certo, atualizei o pedido.");
        return;
      case "atualizado": {
        const salvo = salvar(ctx, resultado.pedido);
        const etapa = fluxo(ctx, pedido).etapa;
        const frase = `${descreverMudanca(ctx, pedido, salvo, resultado.campos)} `;
        if (["opcoes", "sem_opcoes", "escolhido"].includes(etapa)) buscar(ctx, salvo, { prefixo: frase });
        else avancar(ctx, salvo, frase);
        return;
      }
      case "desfez_escolha": {
        const salvo = salvar(ctx, resultado.pedido);
        buscar(ctx, salvo, { prefixo: `${descreverMudanca(ctx, pedido, salvo, resultado.campos)} ` });
        return;
      }
      case "invalidou": {
        const salvo = salvar(ctx, resultado.pedido, "cliente");
        proMsg(ctx, item.id, `${capitalizar(oCliente(ctx, pedido))} mudou ${nomeCampos(resultado.campos)} e cancelou este pedido. Nada a fazer por aqui.`);
        buscar(ctx, salvo, { preferir: item.id, prefixo: `Como você mudou ${nomeCampos(resultado.campos)}, cancelei o pedido ${paraONome(item)} e busquei de novo. ` });
        return;
      }
      case "requer_confirmacao": {
        const token = novoToken(ctx);
        ctx.s.confirmacao = { tipo: "alterar", token, pedidoId: pedido.id, versao: pedido.versao, estado: pedido.estado, patch, campos: resultado.campos };
        const texto = model.soHorario(resultado.campos)
          ? "Quer pedir o novo horário? O horário atual fica confirmado até você confirmar a mudança."
          : `Mudar isso cancela a confirmação atual com ${oNome(item)} e preciso pedir de novo. Quer continuar?`;
        zeBotoes(ctx, texto, [
          { titulo: "Sim, mudar", comando: { tipo: "confirmacao", aceitar: true } },
          { titulo: "Manter como está", comando: { tipo: "confirmacao", aceitar: false } },
        ], vinculoPedido(pedido, ["reserved"], { confirmacao: token }));
        return;
      }
      default:
        ze(ctx, fraseStatus(ctx));
    }
  }

  function aplicarAlteracaoReservada(ctx, confirmacao) {
    const pedido = pedidoPorId(ctx, confirmacao.pedidoId);
    const item = pessoa(ctx, pedido.profissionalId);
    let vagaMesmo = null;
    if (model.soHorario(confirmacao.campos)) {
      vagaMesmo = agenda.vagaParaPreferencia(item, model.aplicarPatch(pedido, confirmacao.patch), contextoAgenda(ctx, { excetoPedidoId: pedido.id }));
      if (!vagaMesmo) {
        ze(ctx, `Não encontrei vaga no período novo. O atendimento continua confirmado ${agenda.descreverVaga(pedido.vaga, ctx.agora)}.`);
        return;
      }
    }
    const resultado = model.alterarReservado(pedido, confirmacao.patch, vagaMesmo);
    if (resultado.efeito === "sem_mudanca") {
      ze(ctx, fraseStatus(ctx));
      return;
    }
    if (resultado.efeito !== "remarcacao" && financeiroV5.preReservaConfirmada(ctx.s.financeiro || {}, pedido.id)) {
      ze(ctx, "Esse pedido tem um sinal confirmado. Para mudar o serviço ou contratar outra pessoa, cancele o pedido e solicite um novo.");
      return;
    }
    if (resultado.efeito === "remarcacao") {
      const proposta = neg().enviar(ctx, pedido, "cliente", pedido.estimativa, vagaMesmo, "participante", "horario");
      if (!proposta.ok) {
        ze(ctx, "Chegamos ao limite de propostas. O horário anterior continua confirmado.");
        return;
      }
    }
    const salvo = salvar(ctx, resultado.pedido, "cliente");
    if (resultado.efeito === "remarcacao") {
      ze(ctx, `Certo. Pedi ${paraONome(item)} remarcar para ${agenda.descreverVaga(salvo.vaga, ctx.agora)}. O horário anterior continua confirmado até você confirmar o novo horário.`);
      proMsg(ctx, item.id, `${capitalizar(oCliente(ctx, pedido))} pediu para remarcar o atendimento.`);
      enviarTemplate(ctx, salvo, true);
      return;
    }
    proMsg(ctx, item.id, `${capitalizar(oCliente(ctx, pedido))} mudou o pedido e cancelou o atendimento confirmado. Nada a fazer por aqui.`);
    buscar(ctx, salvo, { preferir: item.id, prefixo: `Certo, cancelei a confirmação com ${oNome(item)} e busquei de novo. ` });
  }

  // ---------- Cancelar, trocar, preço, reordenar, detalhes, novo pedido ----------

  function intencaoCancelar(ctx) {
    const lista = ativos(ctx);
    if (!lista.length) {
      const pedido = atual(ctx);
      if (pedido && pedido.estado === "draft") salvar(ctx, model.cancelar(pedido));
      ctx.s.fila = [];
      ze(ctx, "Tudo bem, deixei para lá. Se precisar, é só chamar.");
      return;
    }
    if (lista.length > 1) {
      zeLista(ctx, "Você tem mais de um pedido. Qual deles quer cancelar?", "Escolher pedido", [{
        titulo: "Seus pedidos",
        linhas: lista.slice(0, 10).map((pedido) => {
          const item = pessoa(ctx, pedido.profissionalId);
          const categoria = ctx.catalogo.categorias[pedido.categoria];
          const titulo = item ? `${capitalizar((NOME_CURTO[pedido.problemaId] || categoria.nome).replace(/^(a|o) /, ""))}, ${nome(item)}` : categoria.nome;
          const quando = pedido.vaga ? `${clock.rotuloDia(pedido.vaga.dia, ctx.agora)} ${pedido.vaga.hora} · ` : "";
          return { titulo: titulo.slice(0, 24), descricao: `${quando}${estadoTexto(pedido.estado)}`.slice(0, 72), comando: { tipo: "cancelar_pedido", pedidoId: pedido.id, versao: pedido.versao } };
        }),
      }], null);
      return;
    }
    pedirCancelamento(ctx, lista[0]);
  }

  function pedirCancelamento(ctx, pedido) {
    if (enviadoAoProfissional(pedido)) {
      const token = novoToken(ctx);
      ctx.s.confirmacao = { tipo: "cancelar", token, pedidoId: pedido.id, versao: pedido.versao, estado: pedido.estado };
      const item = pessoa(ctx, pedido.profissionalId);
      const texto = pedido.estado === "reserved"
        ? `Quer mesmo cancelar o atendimento com ${oNome(item)}, ${agenda.descreverVaga(pedido.vaga, ctx.agora)}?`
        : `Quer mesmo cancelar o pedido ${paraONome(item)}?`;
      zeBotoes(ctx, texto, [
        { titulo: "Sim, cancelar", comando: { tipo: "confirmacao", aceitar: true } },
        { titulo: "Não", comando: { tipo: "confirmacao", aceitar: false } },
      ], vinculoPedido(pedido, [pedido.estado], { confirmacao: token }));
      return;
    }
    executarCancelamento(ctx, pedido);
  }

  function executarCancelamento(ctx, pedido) {
    if (enviadoAoProfissional(pedido) && !exigir(ctx, "cancelar", { tipo: "cancelar_confirmado", pedidoId: pedido.id, versao: pedido.versao }, pedido)) return;
    if (financeiroV5.preReservaConfirmada(ctx.s.financeiro || {}, pedido.id) && (pedido.reservaAnterior?.vaga || pedido.vaga)?.inicio <= ctx.agora) {
      registrarCancelamentoEmAnalise(ctx, pedido, "cliente", pedido.clienteId);
      falarComEquipe(ctx, "problema");
      return;
    }
    const cancelado = model.cancelar(pedido);
    if (cancelado === pedido) {
      ze(ctx, fraseStatus(ctx));
      return;
    }
    salvar(ctx, cancelado, "cliente");
    const item = pessoa(ctx, pedido.profissionalId);
    if (item && enviadoAoProfissional(pedido)) {
      proMsg(ctx, item.id, pedido.estado === "reserved"
        ? `${capitalizar(oCliente(ctx, pedido))} cancelou o atendimento de ${agenda.descreverVaga(pedido.vaga, ctx.agora)}. O horário voltou a ficar livre.`
        : `${capitalizar(oCliente(ctx, pedido))} cancelou o pedido. Nada a fazer por aqui.`);
      ze(ctx, `Pronto, cancelei o pedido com ${oNome(item)}${pedido.estado === "reserved" ? " e o horário foi liberado" : ""}. Se precisar, é só chamar.`);
    } else {
      ze(ctx, "Tudo bem, cancelei. Se precisar, é só chamar.");
    }
    delete ctx.s.relays[pedido.id];
  }

  function registrarCancelamentoEmAnalise(ctx, pedido, papel, autorId) {
    const outro = papel === "cliente" ? contasDemo.contaIdDe(contasDemo.perfilDoProfissional(pedido.profissionalId)) : pedido.clienteId;
    const { ocorrencia, existente } = ocorrenciasV5.abrir(ctx.s, { pedidoId: pedido.id, autorId, autorPapel: papel, partes: [outro],
      motivo: "outro", acaoEsperada: "contato", em: ctx.agora });
    if (!existente) registrarEvento(ctx, "ocorrencia_aberta", pedido, { papel, motivo: "cancelamento_apos_inicio", protocolo: ocorrencia.protocolo });
    return ocorrencia.protocolo;
  }

  function intencaoTrocar(ctx) {
    const pedido = atual(ctx);
    if (!pedido || !pedido.profissionalId || model.FINAIS.includes(pedido.estado)) {
      if (pedido && pedido.estado === "draft" && fluxo(ctx, pedido).opcoes.length) {
        mensagemOpcoes(ctx, pedido, fluxo(ctx, pedido).opcoes, "Você ainda não pediu para ninguém. Estas são as opções:");
        return;
      }
      ze(ctx, "Você ainda não escolheu um profissional.");
      retomar(ctx, true);
      return;
    }
    const item = pessoa(ctx, pedido.profissionalId);
    if (pedido.estado === "reserved") {
      const token = novoToken(ctx);
      ctx.s.confirmacao = { tipo: "trocar", token, pedidoId: pedido.id, versao: pedido.versao, estado: pedido.estado };
      zeBotoes(ctx, `Mudar isso cancela a confirmação atual com ${oNome(item)} e preciso pedir de novo. Quer continuar?`, [
        { titulo: "Sim, mudar", comando: { tipo: "confirmacao", aceitar: true } },
        { titulo: "Manter como está", comando: { tipo: "confirmacao", aceitar: false } },
      ], vinculoPedido(pedido, ["reserved"], { confirmacao: token }));
      return;
    }
    trocar(ctx, pedido);
  }

  function trocar(ctx, pedido, forcar = false) {
    if (enviadoAoProfissional(pedido) && !exigir(ctx, "trocar_profissional", { tipo: "trocar_confirmado", pedidoId: pedido.id, forcar }, pedido)) return;
    if (pedido.reservaAnterior) {
      manterReservaAnterior(ctx, pedido, "cliente");
      return;
    }
    if (financeiroV5.preReservaConfirmada(ctx.s.financeiro || {}, pedido.id)) {
      ze(ctx, "O sinal pertence a este pedido. Para contratar outra pessoa, cancele o pedido e solicite um novo.");
      return;
    }
    const item = pessoa(ctx, pedido.profissionalId);
    const trocado = model.trocarProfissional(pedido, forcar);
    if (trocado === pedido) {
      ze(ctx, fraseStatus(ctx));
      return;
    }
    const salvo = salvar(ctx, trocado, "cliente");
    const estado = fluxo(ctx, salvo);
    if (!estado.excluir.includes(item.id)) estado.excluir.push(item.id);
    if (enviadoAoProfissional(pedido)) {
      proMsg(ctx, item.id, pedido.estado === "reserved"
        ? `${capitalizar(oCliente(ctx, pedido))} escolheu outro profissional e cancelou o atendimento confirmado.`
        : `${capitalizar(oCliente(ctx, pedido))} escolheu outro profissional e cancelou este pedido. Nada a fazer por aqui.`);
      buscar(ctx, salvo, { prefixo: `Certo, cancelei o pedido ${paraONome(item)}. ` });
      return;
    }
    buscar(ctx, salvo);
  }

  // Faixa das estimativas dos profissionais que fazem o serviço, nos dados da demonstração (10.2).
  function faixaDoServico(ctx, problemaId, categoria) {
    const problema = problemaId ? ctx.catalogo.problema(problemaId) : null;
    const area = (problema && problema.categoria) || categoria;
    if (!area) return null;
    let lista = ctx.lista.filter((item) => item.categoria === area && !item.inativo);
    const especialistas = problema && problema.especialidade ? lista.filter((item) => item.especialidades.includes(problema.especialidade)) : [];
    if (especialistas.length >= 2) lista = especialistas;
    const precos = lista.map((item) => item.precoReferencia).filter((valor) => typeof valor === "number");
    if (!precos.length) return null;
    return { menor: Math.min(...precos), maior: Math.max(...precos) };
  }

  function intencaoPreco(ctx, prefixo = "", analise = null) {
    const pedido = atual(ctx);
    if (pedido && pedido.profissionalId && pedido.estimativa && !model.FINAIS.includes(pedido.estado)) {
      const item = pessoa(ctx, pedido.profissionalId);
      ze(ctx, `${prefixo}A estimativa de mão de obra ${daONome(item)} é ${moeda(pedido.estimativa)}, sem materiais. O valor final você combina com ${ela(item)}. Pedir não tem custo para você.`);
      return;
    }
    if (pedido && pedido.estado === "draft" && fluxo(ctx, pedido).etapa === "opcoes" && fluxo(ctx, pedido).opcoes.length) {
      const precos = fluxo(ctx, pedido).opcoes.map((opcao) => opcao.estimativa);
      const menor = Math.min(...precos);
      const maior = Math.max(...precos);
      ze(ctx, `${prefixo}${menor === maior ? `A estimativa de mão de obra é ${moeda(menor)}` : `Nas opções, as estimativas de mão de obra vão de ${moeda(menor)} a ${moeda(maior)}`}, sem materiais. O valor final você combina com o profissional.`);
      return;
    }
    const campos = analise ? analise.campos : {};
    const problemaId = campos.problemaId || (pedido && pedido.problemaId) || null;
    const categoria = campos.categoria || (pedido && pedido.categoria) || null;
    const faixa = faixaDoServico(ctx, problemaId, categoria);
    if (faixa) {
      const nome = problemaId && NOME_CURTO[problemaId] ? NOME_CURTO[problemaId].replace(/^(a|o) /, "") : ctx.catalogo.categorias[categoria || ctx.catalogo.problema(problemaId).categoria].minuscula;
      const valor = faixa.menor === faixa.maior ? `a estimativa de mão de obra é ${moeda(faixa.menor)}` : `as estimativas de mão de obra vão de ${moeda(faixa.menor)} a ${moeda(faixa.maior)}`;
      ze(ctx, `${prefixo}Para ${nome}, ${valor}, sem materiais. O valor final você combina com o profissional.`);
      if (pedido && pedido.estado === "draft" && pedidoComDados(pedido)) {
        retomar(ctx, true);
        return;
      }
      if (problemaId) {
        zeBotoes(ctx, `Quer que eu procure alguém ${paraProblema(ctx, { problemaId, categoria })}?`, [
          { titulo: "Procurar agora", comando: { tipo: "servico", problemaId } },
          { titulo: "Agora não", comando: { tipo: "fila_depois" } },
        ], null);
      }
      return;
    }
    ze(ctx, `${prefixo}Pedir pelo Seu Zé não tem custo para você. O valor do serviço você combina com o profissional; nas opções eu mostro uma estimativa de mão de obra de cada um.`);
    retomar(ctx, true);
  }

  function intencaoReordenar(ctx, analise) {
    const pedido = atual(ctx);
    const criterio = (analise.campos.escolha && analise.campos.escolha.criterio) || "barato";
    const ordem = { barato: "preco", cedo: "cedo", avaliacao: "avaliacao" }[criterio] || "preco";
    const etapa = pedido && pedido.estado === "draft" ? fluxo(ctx, pedido).etapa : null;
    if (pedido && (etapa === "opcoes" || pedido.estado === "declined" || pedido.estado === "selected")) {
      const base = pedido.estado === "selected" ? salvar(ctx, model.verOutras(pedido)) : pedido;
      buscar(ctx, base, { ordem, reordenado: true });
      return;
    }
    if (criterio === "barato") {
      intencaoPreco(ctx);
      return;
    }
    retomar(ctx);
  }

  function intencaoDetalhes(ctx, analise) {
    const pedido = atual(ctx);
    const opcoes = pedido ? fluxo(ctx, pedido).opcoes || [] : [];
    const escolha = analise.campos.escolha || {};
    let id = escolha.ids ? escolha.ids[0] : analise.interpretacao.referencias.pronome;
    if (!id && escolha.criterio === "experiencia" && opcoes.length) {
      id = [...opcoes].sort((a, b) => (pessoa(ctx, b.profissionalId).anosExperiencia || 0) - (pessoa(ctx, a.profissionalId).anosExperiencia || 0))[0].profissionalId;
    }
    if (!id || !pessoa(ctx, id)) return false;
    detalhes(ctx, pedido && opcoes.some((opcao) => opcao.profissionalId === id) ? pedido : null, id);
    return true;
  }

  function intencaoNovo(ctx, analise) {
    const pedido = atual(ctx);
    if (pedido && pedido.estado === "draft" && pedidoComDados(pedido)) {
      const token = novoToken(ctx);
      ctx.s.confirmacao = { tipo: "novo", token, pedidoId: pedido.id, versao: pedido.versao, estado: pedido.estado, campos: analise.campos };
      zeBotoes(ctx, "É um pedido novo ou quer mudar o atual?", [
        { titulo: "Pedido novo", comando: { tipo: "confirmacao", aceitar: true } },
        { titulo: "Mudar o atual", comando: { tipo: "confirmacao", aceitar: false } },
      ], vinculoPedido(pedido, [pedido.estado], { confirmacao: token }));
      return;
    }
    abrirNovo(ctx, analise.campos, pedido && enviadoAoProfissional(pedido) ? pedido : null);
  }

  // Um pedido novo não cancela os já enviados (só um rascunho é substituído).
  function abrirNovo(ctx, campos, emAndamento, substituiuRascunho = false) {
    let prefixo;
    if (substituiuRascunho) prefixo = "Certo, deixei o rascunho anterior de lado. ";
    else if (emAndamento) {
      const item = pessoa(ctx, emAndamento.profissionalId);
      prefixo = `Certo, vamos abrir outro pedido; o ${emAndamento.estado === "reserved" ? "atendimento" : "pedido"} com ${oNome(item)} continua. `;
    } else prefixo = "Certo, vamos abrir um pedido novo. ";
    if (campos && (campos.categoria || campos.ambiguo || campos.problemaId)) {
      const novo = novoPedido(ctx);
      const patch = patchDeCampos(novo, campos, {});
      if (campos.ambiguo && !campos.problemaId) fluxo(ctx, novo).ambiguo = campos.ambiguo;
      salvar(ctx, model.alterar(novo, patch).pedido);
      avancar(ctx, pedidoPorId(ctx, novo.id), prefixo);
      return;
    }
    const novo = novoPedido(ctx);
    perguntar(ctx, novo, "problema", prefixo);
  }

  function resolverConfirmacao(ctx, aceitar) {
    const confirmacao = ctx.s.confirmacao;
    ctx.s.confirmacao = null;
    if (!confirmacao) {
      ze(ctx, fraseStatus(ctx));
      return;
    }
    const pedido = pedidoPorId(ctx, confirmacao.pedidoId);
    if (!pedido || pedido.clienteId !== contaIdCliente(ctx) || pedido.versao !== confirmacao.versao || pedido.estado !== confirmacao.estado) {
      ze(ctx, `${VENCIDA} ${fraseStatus(ctx)}`);
      return;
    }
    switch (confirmacao.tipo) {
      case "cancelar":
        if (aceitar) executarCancelamento(ctx, pedido);
        else ze(ctx, `Tudo certo, mantive o pedido. ${fraseStatus(ctx)}`);
        return;
      case "alterar":
        if (aceitar) {
          const patch = Object.fromEntries(Object.entries(confirmacao.patch).filter(([campo]) =>
            ["regiao", "urgencia", "categoria", "problemaId", "tipo", "preferencia"].includes(campo)));
          if (!exigir(ctx, "remarcar", { tipo: "alterar_reservado", pedidoId: pedido.id, versao: pedido.versao, patch }, pedido)) return;
          aplicarAlteracaoReservada(ctx, confirmacao);
        } else ze(ctx, `Tudo bem, mantive como está. ${fraseStatus(ctx)}`);
        return;
      case "trocar":
        if (aceitar) trocar(ctx, pedido, true);
        else ze(ctx, `Tudo bem, mantive como está. ${fraseStatus(ctx)}`);
        return;
      case "trocar_servico":
        if (aceitar) trocarServicoConfirmado(ctx, pedido, confirmacao.campos);
        else {
          ze(ctx, `Tudo bem, mantive o pedido ${paraProblema(ctx, pedido)}${pedido.regiao ? ` ${lugarDe(ctx, pedido)}` : ""}.`);
          retomar(ctx, true);
        }
        return;
      case "novo":
        if (aceitar) {
          salvar(ctx, model.cancelar(pedido));
          abrirNovo(ctx, confirmacao.campos, null, true);
        } else {
          fluxo(ctx, pedido).aguardandoAlteracao = true;
          ze(ctx, "O que você quer mudar? Pode escrever, por exemplo: sexta de manhã ou muda pra Zona Norte.");
        }
        return;
      default:
        ze(ctx, fraseStatus(ctx));
    }
  }

  // ---------- Perguntas do profissional ao cliente ----------

  function relayDoCliente(ctx) {
    const id = contaIdCliente(ctx);
    const pedidoId = Object.keys(ctx.s.relays).find((chave) => {
      const pedido = pedidoPorId(ctx, chave);
      return pedido && pedido.clienteId === id && model.ativoOuReservado(pedido);
    });
    return pedidoId ? { pedidoId, ...ctx.s.relays[pedidoId] } : null;
  }

  function repassarResposta(ctx, relay, texto) {
    const pedido = pedidoPorId(ctx, relay.pedidoId);
    if (!exigir(ctx, "responder_profissional", { tipo: "responder_profissional_memoria", pedidoId: pedido.id }, pedido)) {
      ctx.s.respostaPendente = { pedidoId: pedido.id, texto };
      return;
    }
    entregarResposta(ctx, pedido, texto);
  }

  function entregarResposta(ctx, pedido, texto) {
    delete ctx.s.relays[pedido.id];
    const item = pessoa(ctx, pedido.profissionalId);
    ze(ctx, `Passei sua resposta ${paraONome(item)}.`);
    proMsg(ctx, item.id, `O cliente respondeu: ${texto}`);
  }

  function avaliarPorTexto(ctx, pedido, analise) {
    const texto = analise.corrigido;
    const mapa = { excelente: 5, otimo: 5, bom: 4, regular: 3, ruim: 2, pessimo: 1 };
    let nota = analise.interpretacao.nota;
    if (!nota && /\bmuito ruim\b/.test(texto)) nota = 1;
    if (!nota) for (const [palavra, valor] of Object.entries(mapa)) if (new RegExp(`\\b${palavra}\\b`).test(texto)) nota = valor;
    if (!nota) {
      const numero = /\b([1-5])\b/.exec(texto);
      if (numero) nota = Number(numero[1]);
    }
    if (!nota) return false;
    comandoCliente(ctx, { tipo: "avaliar", nota });
    return true;
  }

  const NOMES_NOTA = { 5: "Excelente", 4: "Bom", 3: "Regular", 2: "Ruim", 1: "Muito ruim" };

  // ---------- Comandos do cliente (botões, listas e comandos pendentes) ----------

  function comandoCliente(ctx, comando, silencioso = false) {
    if (comando.pedidoId) {
      if (pedidoPorId(ctx, comando.pedidoId)?.clienteId !== contaIdCliente(ctx)) return;
      ctx.s.atualId = comando.pedidoId;
    }
    const pedido = atual(ctx);
    const bloqueados = ["escolher", "confirmar", "aceitar_proposta", "alternativa", "dia", "continuar_pedido", "fila_agora", "comecar_por", "repetir", "propor_valor_texto", "proposta_cliente"];
    if (ctx.s.emergencia && bloqueados.includes(comando.tipo)) {
      lembrarEmergencia(ctx);
      return;
    }
    switch (comando.tipo) {
      case "servico": {
        let alvo = pedido;
        if (!alvo || !model.emAndamento(alvo) || alvo.estado !== "draft" || pedidoComDados(alvo)) alvo = novoPedido(ctx);
        const problema = ctx.catalogo.problema(comando.problemaId);
        salvar(ctx, model.alterar(alvo, { categoria: problema.categoria, problemaId: problema.id, tipo: problema.tipo }).pedido);
        ctx.s.iniciada = true;
        const patch = {};
        personalizar(ctx, pedidoPorId(ctx, alvo.id), { preferencia: {} }, { referencias: { enderecoSalvo: false, profissionalAnterior: null } }, patch);
        if (Object.keys(patch).length) salvar(ctx, model.alterar(pedidoPorId(ctx, alvo.id), patch).pedido);
        avancar(ctx, pedidoPorId(ctx, alvo.id));
        return;
      }
      case "comecar_por": {
        const fila = ctx.s.fila || [];
        const escolhido = fila[comando.indice];
        if (!escolhido) {
          ze(ctx, VENCIDA);
          return;
        }
        ctx.s.fila = fila.filter((_, indice) => indice !== comando.indice);
        comecarComCampos(ctx, escolhido);
        return;
      }
      case "fila_agora": {
        const proximo = (ctx.s.fila || [])[0];
        ctx.s.fila = [];
        if (!proximo) {
          ze(ctx, VENCIDA);
          return;
        }
        comecarComCampos(ctx, proximo);
        return;
      }
      case "fila_depois":
        ze(ctx, "Tudo bem. Quando quiser, é só me pedir.");
        return;
      case "ambiguo": {
        if (!pedido) return;
        const problema = ctx.catalogo.problema(comando.problemaId);
        const estado = fluxo(ctx, pedido);
        estado.ambiguo = null;
        const patch = { categoria: problema.categoria, problemaId: problema.id, tipo: pedido.tipo || problema.tipo };
        salvar(ctx, model.alterar(pedido, patch).pedido);
        if (comando.campos) aplicarExtras(ctx, pedido.id, { ...comando.campos, categoria: null, problemaId: null, ambiguo: null }, false, []);
        avancar(ctx, pedidoPorId(ctx, pedido.id), aplicarSinalContexto(ctx, pedidoPorId(ctx, pedido.id), ""));
        return;
      }
      case "contexto": {
        if (!pedido) return;
        const estado = fluxo(ctx, pedido);
        estado.contextoPerguntado = true;
        salvar(ctx, model.alterar(pedido, { detalhes: [...new Set([...pedido.detalhes, comando.resposta])] }).pedido);
        if (comando.campos) aplicarExtras(ctx, pedido.id, { ...comando.campos, categoria: null, problemaId: null, ambiguo: null, detalhes: [] }, false, []);
        avancar(ctx, pedidoPorId(ctx, pedido.id), aplicarSinalContexto(ctx, pedidoPorId(ctx, pedido.id), ""));
        return;
      }
      case "urgencia": {
        if (!pedido) return;
        const resultado = model.alterar(pedido, { urgencia: comando.urgente ? "urgente" : "normal" });
        salvar(ctx, resultado.pedido);
        avancarOuBuscar(ctx, pedido, comando.urgente ? "Vou procurar o horário mais cedo possível. " : "");
        return;
      }
      case "recorte":
        zeLista(ctx, "Qual cidade?", "Ver cidades", cidadesLista(ctx, comando.recorte), pedido ? vinculoPedido(pedido, ["draft"], { etapa: "regiao" }) : null);
        return;
      case "regiao":
        if (!pedido) return;
        salvar(ctx, model.alterar(pedido, { regiao: comando.regiao, bairro: comando.regiao === pedido.regiao ? pedido.bairro : (pedido.bairro === "Centro" ? "Centro" : null) }).pedido);
        avancarOuBuscar(ctx, pedido);
        return;
      case "usar_endereco": {
        if (!pedido) return;
        if (!exigir(ctx, "usar_endereco_salvo", { tipo: "usar_endereco", pedidoId: pedido.id }, null)) return;
        const conta = contaCliente(ctx);
        const estado = fluxo(ctx, pedido);
        if (!estado.personalizado.includes("regiao")) estado.personalizado.push("regiao");
        salvar(ctx, model.alterar(pedido, { regiao: conta.regiao }).pedido);
        avancarOuBuscar(ctx, pedido);
        return;
      }
      case "dia": {
        if (!pedido) return;
        salvar(ctx, model.alterar(pedido, { preferencia: { dia: comando.dia }, urgencia: "normal" }).pedido);
        avancarOuBuscar(ctx, pedido);
        return;
      }
      case "alternativa": {
        if (!pedido) return;
        let atualizado = model.alterar(pedido, { preferencia: { dia: comando.dia, periodo: comando.periodo, horario: null, depoisDe: null, antesDe: null }, urgencia: "normal" }).pedido;
        if (atualizado.estado === "declined") atualizado = model.verOutras(atualizado);
        buscar(ctx, salvar(ctx, atualizado));
        return;
      }
      case "outro_horario_cliente": {
        if (!pedido) return;
        const limpo = salvar(ctx, model.alterar(pedido, { preferencia: { dia: null, periodo: null, horario: null, depoisDe: null, antesDe: null }, urgencia: null }).pedido);
        perguntar(ctx, limpo, "quando");
        return;
      }
      case "escolher": {
        if (!pedido) return;
        escolher(ctx, pedido, comando);
        return;
      }
      case "continuar_pedido":
        if (!pedido || pedido.estado !== "selected") {
          ze(ctx, fraseStatus(ctx));
          return;
        }
        escolher(ctx, pedido, { profissionalId: pedido.profissionalId, vaga: pedido.vaga, estimativa: pedido.estimativa });
        return;
      case "ver_outras":
        if (pedido) verOutras(ctx, pedido);
        return;
      case "confirmar":
        if (pedido) confirmar(ctx, pedido);
        return;
      case "aceitar_proposta":
        if (pedido) aceitarProposta(ctx, pedido);
        return;
      case "trocar":
        intencaoTrocar(ctx);
        return;
      case "trocar_confirmado":
        if (pedido) trocar(ctx, pedido, Boolean(comando.forcar));
        return;
      case "cancelar":
        if (pedido) pedirCancelamento(ctx, pedido);
        return;
      case "cancelar_confirmado":
        if (pedido && pedido.versao === comando.versao) executarCancelamento(ctx, pedido);
        else ze(ctx, `${VENCIDA} ${fraseStatus(ctx)}`);
        return;
      case "cancelar_pedido": {
        const alvo = pedidoPorId(ctx, comando.pedidoId);
        if (!alvo || alvo.versao !== comando.versao || !model.ativoOuReservado(alvo) || alvo.clienteId !== contaIdCliente(ctx)) {
          ze(ctx, `${VENCIDA} ${fraseStatus(ctx)}`);
          return;
        }
        pedirCancelamento(ctx, alvo);
        return;
      }
      case "alterar_campos":
        if (pedido) alterarPedido(ctx, pedido, { ...comando.campos, preferencia: { ...(comando.campos.preferencia || {}) } });
        return;
      case "alterar_reservado":
        if (pedido && pedido.versao === comando.versao) {
          const campos = model.camposAlterados(pedido, model.aplicarPatch(pedido, comando.patch)).materiais;
          aplicarAlteracaoReservada(ctx, { pedidoId: pedido.id, patch: comando.patch, campos });
        } else ze(ctx, `${VENCIDA} ${fraseStatus(ctx)}`);
        return;
      case "confirmacao":
        resolverConfirmacao(ctx, comando.aceitar);
        return;
      case "solicitar_estorno": {
        if (!pedido || pedido.id !== comando.pedidoId || !exigir(ctx, "ver_ocorrencias", comando, pedido)) return;
        const fin = financeiroV5.garantir(ctx.s);
        const cobranca = fin.cobrancas[comando.cobrancaId];
        if (!cobranca || cobranca.objetoId !== pedido.id || cobranca.pagadorId !== contaIdCliente(ctx)) return;
        const r = financeiroV5.solicitarEstorno(fin, { cobrancaId: cobranca.id, solicitanteId: pedido.clienteId, motivo: "pedido_cliente", em: ctx.agora });
        if (!r.ok) return;
        if (!r.existente) registrarEvento(ctx, "devolucao_pedida", pedido, { papel: "cliente", estornoId: r.estorno.id,
          cobrancaId: cobranca.id, transacaoId: cobranca.transacaoId, obrigacaoId: cobranca.obrigacaoId, valor: r.estorno.valor, para: "em_analise" });
        const caso = ocorrenciasV5.abrir(ctx.s, { pedidoId: pedido.id, autorId: pedido.clienteId, autorPapel: "cliente",
          partes: [contasDemo.contaIdDe(contasDemo.perfilDoProfissional(pedido.profissionalId))], motivo: "devolucao", bloqueios: { repasse: true }, em: ctx.agora });
        financeiroV5.bloquearRepasse(fin, pedido.id, true, "devolucao");
        ze(ctx, `Pedido de devolução em análise. Protocolo ${caso.ocorrencia.protocolo}.`);
        if (!caso.existente) registrarEvento(ctx, "ocorrencia_aberta", pedido, { papel: "cliente", protocolo: caso.ocorrencia.protocolo, motivo: "devolucao" });
        return;
      }
      case "reabrir_caso": {
        if (!exigir(ctx, "ver_ocorrencias", comando)) return;
        const caso = ocorrenciasV5.doTitular(ctx.s, contaIdCliente(ctx)).find((item) => item.id === comando.ocorrenciaId);
        if (caso?.status === "resolvida" && caso.motivo === "divergencia_valor") {
          abrirContestacao(ctx, "cliente", pedidoPorId(ctx, caso.pedidoId), comando, caso);
          return;
        }
        if (caso && pag().reabrirCaso(ctx, pedidoPorId(ctx, caso.pedidoId), caso, "cliente", contaIdCliente(ctx), "problema_persistente")) {
          ze(ctx, `Reabri o caso ${caso.protocolo}. A equipe vai conferir o que ficou pendente.`);
        }
        return;
      }
      case "cidade_cep":
        localizacao(ctx, { modo: "regiao", regiao: comando.regiao });
        return;
      case "consultar_pedido_v5":
        consultarPedidoV5(ctx, comando);
        return;
      case "negociar_valor":
        if (conversaNegociacao.negociavel(ctx.s, pedido)) orientarNegociacao(ctx, pedido, comando);
        return;
      case "rever_proposta":
        if (pedido) delete fluxo(ctx, pedido).negociandoPreco;
        if (pedido && !neg().retomar(ctx, pedido, "cliente") && !pag().retomarSinal(ctx, pedido) && !reenviarInterativa(ctx, pedido)) ze(ctx, fraseStatus(ctx));
        return;
      case "perguntar_composicao":
        if (!conversaNegociacao.negociavel(ctx.s, pedido) || (propostasV5.vigente(ctx.s, pedido.id)?.id || null) !== comando.propostaBaseId
            || !exigir(ctx, "propor_valor_cliente", comando, pedido)) return;
        proBotoes(ctx, pedido.profissionalId, `${nomeClienteDoPedido(ctx, pedido)} quer entender ${assuntoComercial(comando.rubrica)} no pedido ${pedido.id}. O que gostaria de explicar?`, [
          { titulo: "Responder à dúvida", comando: { tipo: "pro_esclarecer", pedidoId: pedido.id, propostaBaseId: comando.propostaBaseId } },
        ], vinculoPedido(pedido, [pedido.estado]));
        ze(ctx, "Passei sua dúvida ao profissional. Te aviso quando responder.");
        return;
      case "propor_valor_texto":
        if (!pedido || pedido.id !== comando.pedidoId || !exigir(ctx, "propor_valor_cliente", comando, pedido)) return;
        neg().clientePropoe(ctx, pedido, comando);
        return;
      case "proposta_cliente":
        if (!pedido || (pedido.estado === "reserved" && ctx.s.aparelho.perspectiva !== "cliente") || !exigir(ctx, "propor_valor_cliente", { ...comando, pedidoId: pedido.id }, pedido)) return;
        neg().clienteResponde(ctx, pedido, comando);
        return;
      case "descartar_proposta":
        ze(ctx, "Descartei a proposta. As condições do pedido continuam as mesmas.");
        if (pedido) {
          delete fluxo(ctx, pedido).negociandoPreco;
          reenviarInterativa(ctx, pedido);
        }
        return;
      case "seguir_estimativa":
        if (pedido?.estado === "accepted") mensagemAceite(ctx, pedido);
        else if (pedido?.estado === "countered") mensagemContraproposta(ctx, pedido, null);
        else {
          ze(ctx, fraseStatus(ctx));
          if (pedido?.estado === "pending") enviarTemplate(ctx, pedido, pedido.remarcacao);
        }
        return;
      case "aprovar_valor":
      case "contestar_valor":
      case "servico_incompleto":
      case "ajuda_valor": {
        if (!pedido || ctx.s.aparelho.perspectiva !== "cliente" || !exigir(ctx, comando.tipo === "aprovar_valor" ? "aprovar_valor" : "contestar_valor", { ...comando, pedidoId: pedido.id }, pedido)) return;
        if (!pag().atualPara(ctx, pedido, comando)) {
          ze(ctx, "Esse valor foi atualizado. Confira a mensagem mais recente.");
          return;
        }
        if (comando.tipo === "aprovar_valor") pag().aprovar(ctx, pedido, comando, contaIdCliente(ctx));
        if (comando.tipo === "contestar_valor") abrirContestacao(ctx, "cliente", pedido, comando);
        if (comando.tipo === "servico_incompleto") pag().servicoIncompleto(ctx, pedido, comando, contaIdCliente(ctx));
        if (comando.tipo === "ajuda_valor") pag().encaminhar(ctx, pedido, comando, "cliente", contaIdCliente(ctx));
        return;
      }
      case "deu_certo": {
        if (!pedido || pedido.estado !== "completed") {
          ze(ctx, fraseStatus(ctx));
          return;
        }
        const item = pessoa(ctx, pedido.profissionalId);
        fluxo(ctx, pedido).avaliando = true;
        zeLista(ctx, `Que bom! Se quiser, avalie o atendimento ${item ? daONome(item) : ""}. É opcional.`.replace("  ", " "), "Avaliar", [{
          titulo: "Sua nota",
          linhas: [5, 4, 3, 2, 1].map((nota) => ({ titulo: `${nota} ${NOMES_NOTA[nota]}`, descricao: "⭐".repeat(nota), comando: { tipo: "avaliar", nota } })),
        }], vinculoPedido(pedido, ["completed"]));
        return;
      }
      case "tive_problema":
        if (!pedido) return;
        ctx.s.aguardandoRelato = pedido.id;
        ze(ctx, "Sinto muito. Me conta o que aconteceu que eu passo para a equipe da ZeTech.");
        return;
      case "pista_fila": {
        const fila = ctx.s.fila || [];
        const item = fila[comando.indice];
        const problema = ctx.catalogo.problema(comando.problemaId);
        if (!item || !problema) {
          ze(ctx, VENCIDA);
          return;
        }
        fila[comando.indice] = { ...item, problemaId: problema.id, categoria: problema.categoria, tipo: item.tipo || problema.tipo, ambiguo: null };
        ctx.s.fila = fila;
        oferecerFila(ctx);
        return;
      }
      case "ver_servicos":
        zeLista(ctx, "Estes são os serviços mais pedidos. Se o seu não estiver aqui, me conta com suas palavras.", "Ver serviços", listaServicos(ctx), { servicos: true }, { tituloLista: "Serviços" });
        return;
      case "falar_equipe":
        falarComEquipe(ctx);
        return;
      case "avaliar": {
        if (!pedido) return;
        if (!exigir(ctx, "avaliar", { tipo: "avaliar", nota: comando.nota, pedidoId: pedido.id }, pedido)) return;
        const avaliado = model.avaliar(pedido, comando.nota);
        if (avaliado === pedido) {
          ze(ctx, pedido.avaliacao ? "Você já avaliou este atendimento. Obrigado!" : fraseStatus(ctx));
          return;
        }
        salvar(ctx, model.comEvento(avaliado, "avaliado", ctx.agora, "cliente"));
        // V5: avaliação verificável, uma por pedido, só de atendimento concluído com valor aprovado (ou histórico de fábrica).
        const fechado = ctx.s.financeiro ? financeiroV5.fechamentoVigente(ctx.s.financeiro, pedido.id) : null;
        const elegivel = pedido.estado === "completed" && (!fechado || fechado.estado === "aprovado");
        const registro = avaliacoesV5.registrar(ctx.s, { pedidoId: pedido.id, profissionalId: pedido.profissionalId, clienteId: pedido.clienteId, nota: comando.nota, elegivel, em: ctx.agora });
        if (registro.ok) registrarEvento(ctx, "avaliacao", pedido, { papel: "cliente", chave: pedido.id, nota: comando.nota });
        fluxo(ctx, pedido).avaliando = false;
        ze(ctx, "Obrigado! 🙏 Quando precisar de outro serviço, é só mandar mensagem.");
        proMsg(ctx, pedido.profissionalId, `O cliente avaliou o atendimento: ${comando.nota} ${NOMES_NOTA[comando.nota]}.`);
        return;
      }
      case "avaliar_lista": {
        const conta = contaCliente(ctx);
        const alvo = conta && repositorio.historico(ctx.s.pedidos, conta).find((item) => item.estado === "completed" && item.avaliacao === null);
        if (!alvo) {
          ze(ctx, "Não encontrei serviço concluído sem avaliação na sua conta.");
          return;
        }
        ctx.s.atualId = alvo.id;
        comandoCliente(ctx, { tipo: "deu_certo" });
        return;
      }
      case "historico":
        if (!exigir(ctx, "ver_historico", { tipo: "historico" }, null)) return;
        responderHistorico(ctx, null);
        return;
      case "repetir_lista": {
        if (!exigirReferencia(ctx, "repetir_servico", { tipo: "repetir_lista" })) return;
        const conta = contaCliente(ctx);
        const lista = repositorio.historico(ctx.s.pedidos, conta).filter((item) => item.estado === "completed").slice(0, 10);
        if (!lista.length) {
          ze(ctx, "Você ainda não tem serviço concluído para repetir.");
          return;
        }
        zeLista(ctx, "Qual serviço você quer repetir?", "Ver serviços", [{
          titulo: "Seus serviços",
          linhas: lista.map((item) => {
            const profissional = pessoa(ctx, item.profissionalId);
            return {
              titulo: `${capitalizar((NOME_CURTO[item.problemaId] || "Serviço").replace(/^(a|o) /, ""))}${profissional ? `, ${nome(profissional)}` : ""}`.slice(0, 24),
              descricao: descreverHistorico(ctx, item).slice(0, 72),
              comando: { tipo: "repetir", pedidoAnteriorId: item.id },
            };
          }),
        }], null);
        return;
      }
      case "repetir": {
        if (!exigir(ctx, "repetir_servico", { tipo: "repetir", pedidoAnteriorId: comando.pedidoAnteriorId }, null)) return;
        const anterior = pedidoPorId(ctx, comando.pedidoAnteriorId);
        if (!anterior || anterior.clienteId !== contaIdCliente(ctx)) {
          ze(ctx, VENCIDA);
          return;
        }
        const novo = novoPedido(ctx, { categoria: anterior.categoria, problemaId: anterior.problemaId, tipo: anterior.tipo, detalhes: anterior.detalhes.filter((codigo) => codigo.startsWith("lugar:")), regiao: anterior.regiao });
        const estado = fluxo(ctx, novo);
        estado.preferir = anterior.profissionalId;
        estado.personalizado.push("regiao");
        const item = pessoa(ctx, anterior.profissionalId);
        avancar(ctx, novo, item ? `Vou procurar ${oNome(item)} primeiro, como da última vez. ` : "");
        return;
      }
      case "mesmo_profissional": {
        if (!exigir(ctx, "mesmo_profissional", { tipo: "mesmo_profissional", pedidoId: comando.pedidoId || null }, null)) return;
        const conta = contaCliente(ctx);
        const lista = repositorio.historico(ctx.s.pedidos, conta).filter((item) => item.estado === "completed");
        const alvo = pedido && pedido.estado === "draft" ? pedido : null;
        const daArea = lista.filter((item) => !alvo || !alvo.categoria || item.categoria === alvo.categoria);
        const distintos = [...new Set(daArea.map((item) => item.profissionalId))];
        if (!distintos.length) {
          ze(ctx, "Não encontrei serviço anterior dessa área na sua conta. Vou buscar as opções de sempre.");
          if (alvo) avancar(ctx, alvo);
          return;
        }
        if (distintos.length > 1) {
          zeBotoes(ctx, "Você já foi atendida por mais de uma pessoa nessa área. Qual delas?", distintos.slice(0, 3).map((id) => ({
            titulo: `Pedir ${pessoa(ctx, id).genero === "f" ? "à" : "ao"} ${nome(pessoa(ctx, id))}`.slice(0, 20), comando: { tipo: "preferir", profissionalId: id },
          })), null);
          return;
        }
        if (!alvo) {
          const anterior = lista.find((item) => item.profissionalId === distintos[0]);
          comandoCliente(ctx, { tipo: "repetir", pedidoAnteriorId: anterior.id });
          return;
        }
        fluxo(ctx, alvo).preferir = distintos[0];
        avancar(ctx, alvo);
        return;
      }
      case "preferir":
        if (pedido && pedido.estado === "draft") {
          fluxo(ctx, pedido).preferir = comando.profissionalId;
          avancar(ctx, pedido);
        }
        return;
      case "minha_conta":
        if (!exigirReferencia(ctx, "abrir_conta", { tipo: "minha_conta" })) return;
        abrirFlow(ctx, "cliente", "conta_cliente", "Aqui estão seus pedidos, histórico, dados e preferências.", "Abrir minha conta", {});
        return;
      case "responder_profissional_memoria": {
        const guardada = ctx.s.respostaPendente;
        ctx.s.respostaPendente = null;
        if (!guardada || !pedido) {
          ze(ctx, "Pode mandar de novo a resposta para o profissional?");
          return;
        }
        if (!exigir(ctx, "responder_profissional", comando, pedido)) return;
        entregarResposta(ctx, pedido, guardada.texto);
        return;
      }
      case "seguro":
        liberarEmergencia(ctx);
        return;
      case "retomar":
        retomarConversa(ctx, "cliente", true);
        return;
      case "novo_depois":
        abrirNovo(ctx, null, null);
        return;
      case "agora_nao":
        ze(ctx, "Tudo bem. Se precisar, é só chamar.");
        return;
      case "abrir_localizacao":
      case "abrir_flow":
      case "abrir_pagamento":
        return;
      default:
        ze(ctx, fraseStatus(ctx));
    }
  }

  function avancarOuBuscar(ctx, pedido, prefixo = "") {
    const atualizado = pedidoPorId(ctx, pedido.id);
    const etapa = fluxo(ctx, atualizado).etapa;
    if (["opcoes", "sem_opcoes"].includes(etapa)) {
      buscar(ctx, atualizado, { prefixo });
      return;
    }
    avancar(ctx, atualizado, prefixo);
  }

  // ---------- Validação de ações ----------

  function acaoValida(sessao, mensagem) {
    const vinculo = mensagem.vinculo;
    if (!vinculo) return true;
    if (vinculo.emergencia) {
      if (vinculo.emergencia === "profissional") return Boolean(sessao.emergenciaPro);
      const estado = mensagem.perfil && mensagem.perfil !== sessao.perfilMontado ? (sessao.conversas[mensagem.perfil] || {}) : sessao;
      return Boolean(estado.emergencia);
    }
    if (vinculo.servicos) return true;
    if (vinculo.fila) return vinculo.fila === JSON.stringify(sessao.fila);
    const pedido = sessao.pedidos.find((item) => item.id === vinculo.pedidoId);
    if (!pedido) return false;
    if (pedido.versao !== vinculo.versao) return false;
    if (!vinculo.estadosValidos?.includes(pedido.estado)) return false;
    if (mensagem.conversa === "cliente" && pedido.clienteId !== contasDemo.contaIdDe(mensagem.perfil)) return false;
    if (mensagem.conversa === "profissional" && pedido.profissionalId !== mensagem.profissionalId) return false;
    if (vinculo.etapa) {
      const etapa = sessao.fluxo[pedido.id] && sessao.fluxo[pedido.id].etapa;
      const etapasOpcoes = ["opcoes", "escolhido"];
      if (vinculo.etapa !== etapa && !(etapasOpcoes.includes(vinculo.etapa) && etapasOpcoes.includes(etapa))) return false;
    }
    if (vinculo.confirmacao && (!sessao.confirmacao || sessao.confirmacao.token !== vinculo.confirmacao)) return false;
    return true;
  }

  function flowVigente(sessao, token, aberto) {
    if (!aberto || sessao.flowTokens[aberto.proposito] !== token) return false;
    const pendente = sessao.aparelho.pendentes[contasDemo.contaIdDe(aberto.perfil)];
    if (aberto.retomaPendente || pendente?.proposito === aberto.flowId) return pendente?.flowToken === token;
    return true;
  }

  function acaoDisponivel(ctx, mensagem, acao) {
    if (!acao || acao.substituida || mensagem.usada || mensagem.historica || !acaoValida(ctx.s, mensagem)) return false;
    const comando = acao.comando;
    const aberto = mensagem.flow && ctx.s.flowsAbertos[mensagem.flow.token];
    if (mensagem.flow && !flowVigente(ctx.s, mensagem.flow.token, aberto)) return false;
    const pedido = pedidoPorId(ctx, mensagem.vinculo?.pedidoId || comando.pedidoId);
    if (comando.tipo === "cancelar_pedido") return Boolean(pedido && pedido.versao === comando.versao && pedido.clienteId === contasDemo.contaIdDe(mensagem.perfil) && model.ativoOuReservado(pedido));
    if (!pedido) return true;
    if (aberto?.comandoValor && !vinculoValorValido(ctx, pedido, aberto.comandoValor)) return false;
    const vigente = propostasV5.vigente(ctx.s, pedido.id);
    const propostaId = comando.propostaId || mensagem.propostaId;
    if (propostaId && (vigente?.id !== propostaId || vigente.validaAte <= ctx.agora)) return false;
    if (comando.tipo === "propor_valor_texto" && (vigente?.id || null) !== (comando.propostaBaseId || null)) return false;
    if (comando.tipo === "pro_contraproposta" && (vigente?.id || null) !== (comando.propostaId || null)) return false;
    if (["perguntar_composicao", "pro_esclarecer"].includes(comando.tipo) && (vigente?.id || null) !== comando.propostaBaseId) return false;
    const livre = (vaga) => agenda.vagaLivre(vaga, contextoAgenda(ctx, { excetoPedidoId: pedido.id }), pedido);
    switch (comando.tipo) {
      case "abrir_flow":
        return !aberto?.vinculo || pedido.estado !== "selected" || livre(pedido.vaga);
      case "escolher": {
        const opcoes = ctx.s.fluxo[pedido.id]?.opcoes || [];
        if (!opcoes.some((o) => mesmaOpcao(o, comando))) return false;
        if (pessoa(ctx, comando.profissionalId)?.precoReferencia !== comando.estimativa) return false;
        return livre(comando.vaga);
      }
      case "confirmar":
        return !vigente && livre(pedido.vaga);
      case "pro_aceitar":
        if (vigente && (vigente.finalidade !== "horario" || vigente.autorPapel !== "cliente")) return false;
        return livre(pedido.vaga);
      case "continuar_pedido":
        return livre(pedido.vaga);
      case "aceitar_proposta":
        return (!vigente ? !propostasV5.doPedido(ctx.s, pedido.id).length : vigente.finalidade === "horario") && livre(pedido.vagaProposta);
      case "pro_propor":
        return livre(comando.vaga);
      case "pro_proposta":
      case "proposta_cliente":
        if (vigente?.finalidade === "ajuste_execucao") return pedido.estado === "reserved" && !financeiroV5.fechamentoVigente(ctx.s.financeiro || financeiroV5.vazio(), pedido.id);
        return !(comando.aceitar || comando.acao === "aceitar") || livre(vigente?.vaga || pedido.vaga);
      case "propor_valor_texto":
      case "pro_contraproposta":
        return !comando.vaga || livre(comando.vaga);
      case "aprovar_valor":
      case "contestar_valor":
      case "servico_incompleto":
      case "ajuda_valor":
      case "pro_revisar_valor":
      case "pro_responder_mediacao":
      case "pro_ajuda_valor":
        return pag().atualPara(ctx, pedido, comando);
    }
    return true;
  }

  // A interface consulta as mesmas regras do toque sem montar conversas ou gravar o banco.
  function consultarAcoes(sessao, contexto) {
    const ctx = { s: sessao, agora: contexto.agora, config: contexto.config || configPadrao,
      catalogo: contexto.catalogo || catalogoPadrao, base: contexto.profissionais || profissionaisPadrao.lista };
    atualizarLista(ctx);
    return (mensagem, acao) => (mensagem.conversa === "cliente"
      ? mensagem.perfil === sessao.aparelho.perfilCliente
      : mensagem.profissionalId === contasDemo.profissionalIdDe(sessao.aparelho.perfilProfissional)) && acaoDisponivel(ctx, mensagem, acao);
  }

  function acao(ctx, entrada) {
    const indice = ctx.s.mensagens.findIndex((item) => item.id === entrada.mensagemId);
    if (indice < 0) return;
    const mensagem = ctx.s.mensagens[indice];
    const escolhida = mensagem.acoes.find((item) => item.id === entrada.acaoId);
    if (!escolhida || mensagem.usada) return;
    if (mensagem.conversa === "cliente" && mensagem.perfil !== perfilCliente(ctx)) return;
    if (mensagem.conversa === "profissional" && mensagem.profissionalId !== ctx.s.proAtivo) return;
    if (["aprovar_valor", "contestar_valor", "servico_incompleto", "ajuda_valor", "reabrir_caso", "pro_reabrir_caso", "pro_revisar_valor", "pro_responder_mediacao", "pro_ajuda_valor"].includes(escolhida.comando.tipo)
        && ctx.s.aparelho.perspectiva !== mensagem.conversa) return;
    if (["pro_plano", "pro_plano_acao"].includes(escolhida.comando.tipo)
        && (ctx.s.aparelho.perspectiva !== "profissional" || mensagem.profissionalId !== ctx.s.proAtivo)) return;
    if (["abrir_localizacao", "abrir_flow", "abrir_pagamento"].includes(escolhida.comando.tipo)) return;
    const conversa = mensagem.conversa;
    if (!acaoDisponivel(ctx, mensagem, escolhida)) {
      const expirada = ctx.s.propostas?.[escolhida.comando.propostaId]?.estado === "expirada";
      falarNaConversa(ctx, conversa, expirada ? "Essa proposta venceu. Consulte as condições atuais do pedido." :
        "Essa opção não está mais disponível. Veja a mensagem mais recente ou peça novas opções.");
      return;
    }
    ctx.s.mensagens[indice] = { ...mensagem, usada: true, escolhida: escolhida.id };
    ctx.saidas.push({ atualizacao: true, id: mensagem.id });
    eco(ctx, conversa, escolhida.titulo, { resposta: mensagem.id, descricaoResposta: escolhida.descricao || null });
    if (conversa === "profissional") comandoProfissional(ctx, escolhida.comando, mensagem);
    else {
      ctx.s.iniciada = true;
      if (mensagem.vinculo && mensagem.vinculo.pedidoId) ctx.s.atualId = mensagem.vinculo.pedidoId;
      comandoCliente(ctx, escolhida.comando);
    }
  }

  // ---------- Profissional ----------

  function pedidosDoProfissional(ctx, profissionalId) {
    if (!profissionalId) return [];
    return ctx.s.pedidos.filter((item) => item.profissionalId === profissionalId
      || item.profissionalAnterior === profissionalId || item.recusas.includes(profissionalId));
  }

  function pedidoDoProfissional(ctx, profissionalId) {
    const lista = pedidosDoProfissional(ctx, profissionalId).filter((item) => item.estado !== "completed" || item.profissionalId === profissionalId);
    const abertos = lista.filter((item) => item.profissionalId === profissionalId && model.ativoOuReservado(item) && item.estado !== "draft");
    if (abertos.length) return abertos[abertos.length - 1];
    return lista.length ? lista[lista.length - 1] : null;
  }

  const OPERACAO_PRO = {
    pro_esclarecer: "propor_valor",
    pro_aceitar: "aceitar", pro_recusar: "recusar", pro_outro: "propor_horario", pro_propor: "propor_horario",
    pro_concluir: "concluir", pro_valor_manter: "informar_valor", pro_valor_outro: "informar_valor", pro_proposta: "propor_valor", pro_contraproposta: "propor_valor",
    pro_revisar_valor: "informar_valor", pro_responder_mediacao: "informar_valor", pro_ajuda_valor: "abrir_ocorrencia_pro",
  };

  function comandoProfissional(ctx, comando, mensagem = {}) {
    const vinculado = comando.pedidoId || (mensagem.vinculo && mensagem.vinculo.pedidoId);
    const pedido = vinculado ? pedidoPorId(ctx, vinculado) : pedidoDoProfissional(ctx, ctx.s.proAtivo);
    const proId = ctx.s.proAtivo;
    if (["pro_revisar_valor", "pro_responder_mediacao", "pro_ajuda_valor"].includes(comando.tipo) && ctx.s.aparelho.perspectiva !== "profissional") return;
    const bloqueados = ["pro_aceitar", "pro_outro", "pro_propor", "pro_concluir", "pro_proposta", "pro_contraproposta"];
    if (ctx.s.emergenciaPro && bloqueados.includes(comando.tipo)) {
      lembrarEmergencia(ctx, "profissional");
      return;
    }
    const operacao = OPERACAO_PRO[comando.tipo];
    if (operacao) {
      if (!pedido) return;
      if (!exigir(ctx, operacao, { ...comando, pedidoId: pedido.id }, pedido)) return;
    }
    switch (comando.tipo) {
      case "pro_esclarecer":
        if (pedido.profissionalId !== proId || !conversaNegociacao.negociavel(ctx.s, pedido)
            || (propostasV5.vigente(ctx.s, pedido.id)?.id || null) !== comando.propostaBaseId) return;
        ctx.s.aguardandoContraproposta = { pedidoId: pedido.id, versao: pedido.versao, propostaId: comando.propostaBaseId, esclarecimento: true };
        proMsg(ctx, proId, "Escreva a explicação para o cliente. Para mudar valores, envie uma proposta separada.");
        return;
      case "pro_revisar_valor": {
        if (!pag().atualPara(ctx, pedido, comando)) {
          proMsg(ctx, proId, VENCIDA_PRO);
          return;
        }
        const f = ctx.s.financeiro.fechamentos[comando.fechamentoId];
        const caso = ctx.s.ocorrencias[comando.ocorrenciaId];
        const total = financeiroV5.formatar(f.composicao.total);
        const resumo = `Pedido ${pedido.id} · ${caso.protocolo}. Valor atual: ${total}.`;
        const valores = Object.fromEntries(financeiroV5.RUBRICAS.map((r) => [r, String(f.composicao.itens[r] / 100).replace(".", ",")]));
        const efeito = comando.manter ? `Você mantém ${total} e escolhe a justificativa.` : `Você ajusta os itens de ${total} e confere o novo total.`;
        const cartao = `${comando.manter ? "Justificar valor" : "Corrigir valor"} · ${resumo} ${efeito} ${capitalizar(nomeClienteDoPedido(ctx, pedido))} só recebe a revisão depois de Enviar revisão.`;
        abrirFlow(ctx, "profissional", "revisao_valor", cartao, "Abrir revisão", { ...valores, resumo, manter: comando.manter === true,
          justificativas: opcoesValor(ocorrenciasV5.JUSTIFICATIVAS) }, vinculoPedido(pedido, ["reserved", "completed"]), { comandoValor: comando });
        return;
      }
      case "pro_responder_mediacao":
        if (!pag().responderMediacao(ctx, pedido, comando, contaPro(ctx)?.id)) proMsg(ctx, proId, VENCIDA_PRO);
        return;
      case "pro_ajuda_valor":
        if (!pag().encaminhar(ctx, pedido, comando, "profissional", contaPro(ctx)?.id)) proMsg(ctx, proId, VENCIDA_PRO);
        return;
      case "pro_aceitar":
        if (pedido.estado !== "pending") {
          proMsg(ctx, proId, VENCIDA_PRO);
          return;
        }
        if (!agenda.vagaLivre(pedido.vaga, contextoAgenda(ctx, { excetoPedidoId: pedido.id }), pedido)) {
          proMsg(ctx, proId, "Esse horário não está mais livre na sua agenda. Use Outro horário para propor um novo.");
          return;
        }
        aceitarPeloProfissional(ctx, pedido);
        return;
      case "pro_recusar":
        if (pedido.estado !== "pending") {
          proMsg(ctx, proId, VENCIDA_PRO);
          return;
        }
        recusarPeloProfissional(ctx, pedido);
        return;
      case "pro_outro":
        if (pedido.estado !== "pending") {
          proMsg(ctx, proId, VENCIDA_PRO);
          return;
        }
        listaOutroHorario(ctx, pedido);
        return;
      case "pro_propor":
        proporHorario(ctx, pedido, comando.vaga);
        return;
      case "pro_motivo":
        if (pedido) salvar(ctx, model.registrarMotivo(pedido, comando.motivo));
        proMsg(ctx, proId, "Obrigado, anotei o motivo.");
        return;
      case "pro_concluir":
        if (pedido.estado !== "reserved") {
          proMsg(ctx, proId, VENCIDA_PRO);
          return;
        }
        if (ctx.agora < pedido.vaga.inicio) {
          proMsg(ctx, proId, `O atendimento está marcado para ${agenda.descreverVaga(pedido.vaga, ctx.agora)}. Depois desse horário, você pode me avisar por aqui.`);
          return;
        }
        if (!pag().retomarPrestador(ctx, pedido)) perguntarValor(ctx, pedido);
        return;
      case "pro_descartar_proposta":
        proMsg(ctx, proId, "Descartei a contraproposta. As condições do pedido continuam as mesmas.");
        return;
      case "pro_contraproposta":
        if (pedido.estado === "reserved" && ctx.s.aparelho.perspectiva !== "profissional") return;
        neg().proContrapoe(ctx, pedido, comando.valor, comando.propostaId, "participante", comando.confirmado, comando);
        return;
      case "pro_proposta":
        neg().proResponde(ctx, pedido, comando);
        return;
      case "pro_valor_manter":
        perguntarMateriais(ctx, pedido, pedido.estimativa);
        return;
      case "pro_materiais":
        if (!pedido || pedido.estado !== "reserved" || !exigir(ctx, "informar_valor", { ...comando, pedidoId: pedido.id }, pedido)) return;
        ctx.s.aguardandoMateriais = null;
        pag().declarar(ctx, pedido, { maoDeObra: comando.maoDeObra, materiais: comando.materiais || 0 });
        return;
      case "pro_materiais_outro":
        ctx.s.aguardandoMateriais = { pedidoId: pedido.id, maoDeObra: comando.maoDeObra };
        proMsg(ctx, proId, "Quanto foram os materiais, em reais? Digite só o número. Por exemplo: 40.");
        return;
      case "pro_valor_outro":
        ctx.s.aguardandoValor = pedido.id;
        proMsg(ctx, proId, "Digite o valor final da mão de obra, entre R$ 50 e R$ 2.000. Você pode incluir centavos.");
        return;
      case "pro_valor":
        if (!pedido || !exigir(ctx, "informar_valor", { ...comando, pedidoId: pedido.id }, pedido)) return;
        perguntarMateriais(ctx, pedido, comando.valor);
        return;
      case "pro_plano":
        if (!comando.saber) {
          proMsg(ctx, proId, "Tudo bem. Bom trabalho!");
          return;
        }
        if (!acessoPlano(ctx, comando)) return;
        planoPro().agir(ctx, proId, { acao: "apresentar" });
        return;
      case "pro_plano_acao":
        if (!acessoPlano(ctx, comando)) return;
        planoPro().agir(ctx, proId, comando);
        return;
      case "pro_quero_cadastro":
        iniciarCadastroProfissional(ctx);
        return;
      case "pro_acesso":
        acessarCadastroProfissional(ctx);
        return;
      case "pro_situacao_cadastro":
        responderSituacaoCadastro(ctx);
        return;
      case "pro_agenda":
        if (!exigirPro(ctx, "editar_agenda", comando)) return;
        abrirFlow(ctx, "profissional", "conta_profissional", "Sua agenda: marque os dias e períodos em que você atende.", "Abrir agenda", {}, null, { telaInicial: "agenda" });
        return;
      case "pro_protocolos": {
        if (!exigirPro(ctx, "abrir_ocorrencia_pro", comando)) return;
        const casos = ocorrenciasV5.doTitular(ctx.s, contaPro(ctx).id).slice(0, 10);
        for (const caso of casos.filter((c) => c.motivo === "divergencia_valor" && c.status !== "resolvida")) {
          const atendimento = pedidoPorId(ctx, caso.pedidoId);
          if (atendimento) pag().retomarPrestador(ctx, atendimento);
        }
        const resolvidos = casos.filter((c) => c.status === "resolvida");
        const resumo = casos.map((c) => `${c.protocolo} · ${ocorrenciasV5.MOTIVOS[c.motivo]} · ${ocorrenciasV5.STATUS[c.status]}`).join("\n");
        if (resolvidos.length) proLista(ctx, proId, resumo, "Reabrir caso", [{ titulo: "Casos resolvidos", linhas: resolvidos.map((c) => ({
          titulo: c.protocolo, comando: { tipo: "pro_reabrir_caso", ocorrenciaId: c.id },
        })) }]);
        else proMsg(ctx, proId, resumo || "Você ainda não tem protocolo de atendimento.");
        return;
      }
      case "pro_reabrir_caso": {
        if (!exigirPro(ctx, "abrir_ocorrencia_pro", comando)) return;
        const caso = ocorrenciasV5.doTitular(ctx.s, contaPro(ctx).id).find((c) => c.id === comando.ocorrenciaId);
        if (caso?.status === "resolvida" && caso.motivo === "divergencia_valor") {
          abrirContestacao(ctx, "profissional", pedidoPorId(ctx, caso.pedidoId), comando, caso);
          return;
        }
        if (caso && pag().reabrirCaso(ctx, pedidoPorId(ctx, caso.pedidoId), caso, "profissional", contaPro(ctx).id, "problema_persistente")) {
          proMsg(ctx, proId, `Reabri o protocolo ${caso.protocolo}. A equipe vai conferir o atendimento.`);
        }
        return;
      }
      case "pro_listar_avaliacoes": {
        if (!exigirPro(ctx, "contestar_avaliacao", comando)) return;
        const notas = Object.values(ctx.s.avaliacoes || {}).filter((a) => a.profissionalId === proId && a.situacao === "publicada");
        if (!notas.length) proMsg(ctx, proId, "Você ainda não tem avaliação de atendimento disponível para revisão.");
        else proLista(ctx, proId, "Qual avaliação você quer que a equipe confira?", "Escolher avaliação", [{ titulo: "Avaliações recentes", linhas: notas.slice(-10).reverse().map((a) => ({
          titulo: `Pedido ${a.pedidoId} · ${a.nota}/5`, comando: { tipo: "pro_contestar_avaliacao", pedidoId: a.pedidoId },
        })) }]);
        return;
      }
      case "pro_contestar_avaliacao": {
        if (!pedido || pedido.profissionalId !== proId || !exigir(ctx, "contestar_avaliacao", comando, pedido)) return;
        const nota = avaliacoesV5.doPedido(ctx.s, pedido.id);
        if (!nota || !avaliacoesV5.contestar(ctx.s, { avaliacaoId: nota.id, autor: contaPro(ctx).id, em: ctx.agora }).ok) return;
        const { ocorrencia } = ocorrenciasV5.abrir(ctx.s, { pedidoId: pedido.id, autorId: contaPro(ctx).id, autorPapel: "profissional",
          partes: [pedido.clienteId], motivo: "contestacao_avaliacao", em: ctx.agora });
        proMsg(ctx, proId, `A equipe vai conferir a avaliação. Protocolo ${ocorrencia.protocolo}. A nota continua visível durante a análise.`);
        registrarEvento(ctx, "ocorrencia_aberta", pedido, { papel: "profissional", protocolo: ocorrencia.protocolo, motivo: ocorrencia.motivo });
        return;
      }
      case "pro_repasses": {
        if (!exigirPro(ctx, "ver_extrato", comando)) return;
        const inicio = `${clock.chaveDia(ctx.agora).slice(0, 7)}-01`;
        const mes = (comando.mesAnterior ? clock.somarDias(inicio, -1) : inicio).slice(0, 7);
        const extrato = financeiroV5.extrato(financeiroV5.garantir(ctx.s), { profissionalId: proId, base: "repasse", mes });
        const periodo = comando.mesAnterior ? "No mês passado" : "Neste mês";
        proMsg(ctx, proId, extrato.repassado
          ? `${periodo}, seus repasses confirmados somaram ${financeiroV5.formatar(extrato.repassado)}.`
          : `${periodo}, você ainda não tem repasse confirmado.`);
        return;
      }
      case "pro_ganhos":
        if (!exigirPro(ctx, "ver_ganhos", comando)) return;
        responderGanhos(ctx);
        return;
      case "pro_conta":
        if (!exigirPro(ctx, "abrir_conta_pro", comando)) return;
        abrirFlow(ctx, "profissional", "conta_profissional", "Aqui estão seus pedidos, agenda, ganhos e perfil.", "Abrir minha conta", {});
        return;
      case "pro_endereco":
        if (!pedido || !exigir(ctx, "ver_endereco", { tipo: "pro_endereco", pedidoId: pedido.id }, pedido)) return;
        responderEndereco(ctx, pedido);
        return;
      case "pro_pergunta_memoria": {
        const guardada = ctx.s.perguntaPendente;
        ctx.s.perguntaPendente = null;
        if (!guardada || !pedido) {
          proMsg(ctx, proId, "Pode mandar de novo a pergunta para o cliente?");
          return;
        }
        if (!exigir(ctx, "perguntar_cliente", comando, pedido)) return;
        repassarPergunta(ctx, pedido, guardada.texto);
        return;
      }
      case "retomar":
        retomarConversa(ctx, "profissional", true);
        return;
      case "pro_conta_ganhos":
        if (!exigirPro(ctx, "ver_ganhos", comando)) return;
        abrirFlow(ctx, "profissional", "conta_profissional", "Seus ganhos do mês, serviço por serviço.", "Ver ganhos", {}, null, { telaInicial: "ganhos" });
        return;
      case "seguro_pro":
        ctx.s.emergenciaPro = null;
        proMsg(ctx, proId, "Que bom que está tudo seguro. Quando quiser, pode continuar por aqui.");
        return;
      default:
        proMsg(ctx, proId, "Pode responder pelos botões do pedido.");
    }
  }

  // Guarda das operações de conta do profissional; sem conta, explica e oferece o cadastro.
  function exigirPro(ctx, operacao, comando) {
    if (!contaPro(ctx)) {
      saudacaoProfissional(ctx);
      return false;
    }
    return exigir(ctx, operacao, comando, null);
  }

  function sugestaoCadastroPro(ctx, analise) {
    const { regiao, categoria, preferencia } = analise.campos;
    const cidade = regiao ? ctx.catalogo.regioes[regiao] : null;
    const dia = preferencia.dia ? clock.diaDaSemana(preferencia.dia) : null;
    return {
      recorte: cidade?.recorte || "",
      regioes: cidade ? [regiao] : [],
      areas: categoria ? [categoria] : [],
      dias: dia ? [String(dia)] : [],
      periodos: ["manha", "tarde"].includes(preferencia.periodo) ? [preferencia.periodo] : [],
    };
  }

  function acessoPlano(ctx, comando) {
    if (ctx.s.aparelho.perspectiva !== "profissional") return false;
    const conta = contaPro(ctx);
    if (!conta) {
      proBotoes(ctx, ctx.s.proAtivo, "O Pro é opcional e custa R$ 39,90 por mês. Você ainda não tem cadastro neste perfil. Para assinar, entre na sua conta de prestador ou faça o cadastro e aguarde a aprovação.", [
        { titulo: "Quero me cadastrar", comando: { tipo: "pro_quero_cadastro" } },
        { titulo: "Já tenho conta", comando: { tipo: "pro_acesso" } },
      ], null);
      return false;
    }
    if (!exigir(ctx, comando.acao === "cancelar" ? "cancelar_pro" : "aderir_pro", comando)) return false;
    if (conta.profissional.situacao === "aprovado" || comando.acao === "cancelar") return true;
    proMsg(ctx, ctx.s.proAtivo, `${SITUACAO_CADASTRO_PRO[conta.profissional.situacao]} O Plano Pro custa R$ 39,90 por mês e a contratação fica disponível com o cadastro habilitado.`);
    return false;
  }

  function iniciarCadastroProfissional(ctx, sugestao = {}) {
    if (contaPro(ctx)) responderSituacaoCadastro(ctx);
    else abrirCadastroProfissional(ctx, sugestao);
  }

  function acessarCadastroProfissional(ctx) {
    const conta = contaPro(ctx);
    if (conta) {
      if (exigirPro(ctx, "abrir_conta_pro", { tipo: "pro_situacao_cadastro" })) responderSituacaoCadastro(ctx);
      return;
    }
    abrirFlow(ctx, "profissional", "acesso", "Use o e-mail e a senha do seu cadastro para entrar.", "Entrar",
      { acessoPorEmail: true }, null, { acessoPorEmail: true });
  }

  const SITUACAO_CADASTRO_PRO = Object.freeze({
    em_analise: "Seu cadastro está em análise pela equipe da ZeTech. Você começa a receber pedidos compatíveis depois da aprovação.",
    aprovado: "Seu cadastro está aprovado. Você já pode receber pedidos compatíveis com seus serviços, cidades e horários.",
    pendencia: "Seu cadastro precisa de um ajuste. Confira suas cidades e o valor de referência em Minha conta e salve para enviar à análise.",
    rejeitado: "Seu cadastro não foi aprovado. Se quiser enviar de novo, revise suas cidades e o valor de referência em Minha conta e salve.",
    suspenso: "Seu cadastro está suspenso para revisão da equipe da ZeTech. Você pode acompanhar seus atendimentos em andamento.",
    inativo: "Seu cadastro está inativo. Confira sua situação com a equipe da ZeTech antes de voltar a receber pedidos.",
  });

  function responderSituacaoCadastro(ctx) {
    const conta = contaPro(ctx);
    if (!conta) return saudacaoProfissional(ctx);
    if (!contas.sessaoAtiva(conta, ctx.agoraReal, ctx.config, ctx.abaId)) return acessarCadastroProfissional(ctx);
    const mensagem = SITUACAO_CADASTRO_PRO[conta.profissional.situacao];
    proBotoes(ctx, ctx.s.proAtivo, mensagem, [
      { titulo: "Minha conta", comando: { tipo: "pro_conta" } },
    ], null);
  }

  function responderGanhos(ctx) {
    const resumo = repositorio.ganhosDoMes(ctx.s.pedidos, ctx.s.proAtivo, ctx.agora, ctx.config, ctx.s.financeiro);
    const quantos = resumo.itens.length;
    if (!quantos) {
      proMsg(ctx, ctx.s.proAtivo, "Neste mês você ainda não tem serviço concluído pelo Seu Zé.");
      return;
    }
    proBotoes(ctx, ctx.s.proAtivo, `Neste mês: ${quantos} ${quantos === 1 ? "serviço concluído" : "serviços concluídos"}, ${moeda(resumo.total, true)} de valor final. Comissão (${Math.round(ctx.config.COMISSAO * 100)}%): ${moeda(resumo.comissao, true)}. Líquido estimado: ${moeda(resumo.liquido, true)}.`, [
      { titulo: "Ver detalhes", comando: { tipo: "pro_conta_ganhos" } },
    ], null, { longa: true });
  }

  function responderEndereco(ctx, pedido) {
    const regiao = regiaoDe(ctx, pedido.regiao);
    if (pedido.estado !== "reserved") {
      proMsg(ctx, ctx.s.proAtivo, `O endereço vai para você depois que a reserva estiver confirmada. Por enquanto: ${lugarDe(ctx, pedido) || regiao.em}.`);
      return;
    }
    proMsg(ctx, ctx.s.proAtivo, `Endereço de teste: ${ctx.config.ENDERECO_DEMONSTRACAO}${pedido.bairro ? `, ${pedido.bairro}` : ""}, ${regiao.rotulo}.`);
  }

  function repassarPergunta(ctx, pedido, texto) {
    const item = pessoa(ctx, ctx.s.proAtivo);
    ctx.s.relays[pedido.id] = { profissionalId: ctx.s.proAtivo };
    proMsg(ctx, ctx.s.proAtivo, "Vou perguntar ao cliente.");
    naConversaDe(ctx, pedido, () => {
      ctx.s.atualId = pedido.id;
      ze(ctx, `${capitalizar(oNome(item))} perguntou: ${texto}`);
    });
  }

  function saudacaoProfissional(ctx) {
    const conta = contaPro(ctx);
    const proId = ctx.s.proAtivo;
    if (!conta) {
      proBotoes(ctx, proId, `${SAUDACAO_PROFISSIONAL} Para receber pedidos, faça seu cadastro.`, [
        { titulo: "Quero me cadastrar", comando: { tipo: "pro_quero_cadastro" } },
        { titulo: "Já tenho conta", comando: { tipo: "pro_acesso" } },
      ], null);
      return;
    }
    const primeiro = nomeDaConta(ctx, conta.id).split(" ")[0];
    if (conta.profissional.situacao !== "aprovado" || !conta.profissional.catalogo) {
      responderSituacaoCadastro(ctx);
      return;
    }
    const aguardando = ctx.s.pedidos.filter((item) => item.profissionalId === proId && item.estado === "pending").length;
    if (aguardando) {
      proMsg(ctx, proId, `Oi, ${primeiro}! Você tem ${aguardando} ${aguardando === 1 ? "pedido aguardando" : "pedidos aguardando"} resposta.`);
      return;
    }
    proBotoes(ctx, proId, `Oi, ${primeiro}! Tudo certo por aqui. Quer ver sua agenda ou seus ganhos?`, [
      { titulo: "Minha agenda", comando: { tipo: "pro_agenda" } },
      { titulo: "Meus ganhos", comando: { tipo: "pro_ganhos" } },
    ], null);
  }

  const PRO = {
    endereco: /\b(endereco|onde (e|fica) a casa|qual (a )?rua|que rua|numero da casa|localizacao exata|cep)\b/,
    regiao: /\b(bairro|regiao|cidade|zona|onde (e|fica))\b/,
    urgente: /\burgen\w*\b/,
    foto: /\b(tem foto|foto|fotos|imagem|imagens)\b/,
    pagamento: /\b(quanto (paga|pagam|ganho|recebo|vou receber|vou ganhar|e o servico)|comissao|taxa|pagamento|quanto fica pra mim|quanto e)\b/,
    aceitar: /^(aceito|aceitar|posso|posso sim|consigo|consigo sim|topo|fechado|bora|vou sim|pode marcar|aceito sim)\b/,
    recusar: /\b(recuso|recusar|nao posso|nao consigo|nao vou poder|nao da|nao aceito|nao tenho agenda)\b/,
    outro: /\b(outro horario|outro dia|outra hora|mais tarde|so (consigo|posso) (mais tarde|outro|em outro))\b/,
    concluir: /\b(conclui|concluido|concluida|terminei|finalizei|acabei|servico feito|ja fiz|terminado)\b/,
    saberMais: /^(saber mais|quero saber|me conta|conta mais)$/,
    agoraNao: /^(agora nao|nao obrigado|depois)$/,
  };

  function querContratarServico(normal) {
    const pedido = /\b(?:preciso|precisava|quero|queria|gostaria de|procuro|busco|estou procurando|estou precisando|vou)\s+(?:de\s+)?(?:contratar\s+|chamar\s+|encontrar\s+)?(?:um[a]?\s+)?(?:eletricista|encanador[a]?|marceneir[oa]|profissional|servico (?:de |residencial)|pessoa pra|pessoa para|alguem)\b/;
    const reparo = /\b(?:preciso|quero|queria|gostaria de|estou precisando)\s+(?:de\s+)?(?:consertar|reparar|arrumar|instalar|desentupir|montar|trocar)\b.{0,45}\b(?:chuveiro|torneira|tomada|descarga|cano|vazamento|porta|fechadura|pia|luminaria|lampada|prateleira)\b/;
    return pedido.test(normal) || reparo.test(normal);
  }

  function indicarPrestadores(ctx, texto) {
    zeBotoes(ctx, texto, [{ titulo: "Abrir Profissional", comando: { tipo: "abrir_canal", canal: "profissional" } }], null);
  }

  function textoProfissional(ctx, texto, opcoes = {}) {
    const proId = ctx.s.proAtivo;
    if (!opcoes.semEco) eco(ctx, "profissional", texto);
    const analise = analisar(ctx, texto, "profissional");
    const normal = analise.corrigido;
    const intencao = analise.intencao.nome;
    if (intencao === "emergencia") {
      emergencia(ctx, analise.intencao.tipo, "profissional", analise);
      return;
    }
    if (ctx.s.emergenciaPro) {
      if (intencao === "seguro") comandoProfissional(ctx, { tipo: "seguro_pro" });
      else lembrarEmergencia(ctx, "profissional");
      return;
    }
    const primeira = !ctx.s.proIniciada;
    ctx.s.proIniciada = true;
    const conta = contaPro(ctx);
    const duvida = ctx.s.aguardandoContraproposta;
    if (duvida?.esclarecimento) {
      const pedido = pedidoPorId(ctx, duvida.pedidoId);
      ctx.s.aguardandoContraproposta = null;
      if (!conversaNegociacao.negociavel(ctx.s, pedido) || pedido.profissionalId !== proId || pedido.versao !== duvida.versao
          || (propostasV5.vigente(ctx.s, pedido.id)?.id || null) !== duvida.propostaId) {
        proMsg(ctx, proId, "O orçamento mudou. Confira a proposta atual antes de responder.");
        return;
      }
      if (!exigir(ctx, "propor_valor", { tipo: "pro_esclarecer", pedidoId: pedido.id, propostaBaseId: duvida.propostaId }, pedido)) return;
      naConversaDe(ctx, pedido, () => ze(ctx, `${capitalizar(oNome(pessoa(ctx, proId)))} explicou sobre o pedido ${pedido.id}: ${texto}`));
      proMsg(ctx, proId, "Enviei sua explicação ao cliente.");
      return;
    }
    if (querContratarServico(normal) || intencao === "canal_cliente" || intencao === "canal") {
      const textoCanal = intencao === "canal" ? "Você está em Seu Zé | Prestadores. Aqui você atende pela página, sem precisar abrir o WhatsApp. Para pedir um serviço, abra o Seu Zé." :
        "Aqui você acompanha seu trabalho como profissional. Quer contratar alguém para sua casa? Abra o Seu Zé, o canal de clientes.";
      proBotoes(ctx, proId, textoCanal, [
        { titulo: "Abrir Cliente", comando: { tipo: "abrir_canal", canal: "cliente" } },
      ], null);
      return;
    }
    if (intencao === "acesso_prestador" || /\b(?:ja tenho (?:uma )?conta|ja (?:me cadastrei|sou cadastrad[oa])|(?:entrar|acessar|acesso) (?:na )?(?:minha |a )?conta|fazer login|esqueci (?:a |minha )?senha)\b|^(?:entrar|login)$/.test(normal)) {
      acessarCadastroProfissional(ctx);
      return;
    }
    if (/\b(?:(?:situacao|status|andamento)\b.*\bcadastro|como (?:anda|esta|ficou) (?:o |meu )?cadastro|meu cadastro$|cadastro (?:foi |esta )?aprova\w*)\b/.test(normal)) {
      responderSituacaoCadastro(ctx);
      return;
    }
    if (intencao === "canal_prestador") {
      proMsg(ctx, proId, "Sim, este é o Seu Zé | Prestadores. Aqui você oferece seus serviços e acompanha os pedidos.");
      saudacaoProfissional(ctx);
      return;
    }
    if (intencao === "onde_cadastrar" || analise.tipos.includes("cadastro_profissional") || /\b(me cadastrar|fazer (o |meu )?cadastro)\b/.test(normal) || (!conta && /\btrabalho com\b/.test(normal) && analise.campos.regiao)) {
      const sugestao = sugestaoCadastroPro(ctx, analise);
      if (!conta && sugestao.regioes.length) proMsg(ctx, proId, `Separei ${ctx.catalogo.regioes[sugestao.regioes[0]].nome} para você conferir no cadastro.`);
      iniciarCadastroProfissional(ctx, sugestao);
      return;
    }
    const acaoPro = conversaPro.PEDIDOS.find(([, padrao]) => padrao.test(normal))?.[0];
    if (acaoPro || intencao === "plano_pro") {
      comandoProfissional(ctx, !acaoPro || acaoPro === "apresentar" ? { tipo: "pro_plano", saber: true } : { tipo: "pro_plano_acao", acao: acaoPro });
      return;
    }
    if (intencao === "comissao" || (PRO.pagamento.test(normal) && !conta)) {
      proMsg(ctx, proId, `A comissão do Seu Zé é de ${ctx.config.PERCENTUAL_COMISSAO}% sobre a remuneração final aprovada, já com os descontos. Materiais ficam fora dessa conta. O Plano Pro é opcional.`);
      return;
    }
    if (/\b(?:protocolos?|ocorrencias?)\b/.test(normal)) {
      comandoProfissional(ctx, { tipo: "pro_protocolos" });
      return;
    }
    if (/contest\w*.*(?:avaliacao|nota)|revi\w*.*avaliacao/.test(nlu.normalizar(texto))) {
      comandoProfissional(ctx, { tipo: "pro_listar_avaliacoes" });
      return;
    }
    if (intencao === "como_funciona") {
      proMsg(ctx, proId, "Quando um cliente da sua região pede um serviço que você faz, eu te mando o pedido aqui. Você aceita, propõe outro horário ou recusa; o cliente confirma e o endereço chega depois da confirmação.");
      return;
    }
    if (/\b(repasse|repasses|quanto caiu)\b/.test(normal) && /\b(mes passado|este mes|neste mes|pendente)\b/.test(normal)) {
      comandoProfissional(ctx, { tipo: "pro_repasses", mesAnterior: /\bmes passado\b/.test(normal) });
      return;
    }
    if (intencao === "ganhos" || analise.tipos.includes("ganhos")) {
      comandoProfissional(ctx, { tipo: "pro_ganhos" });
      return;
    }
    if (intencao === "agenda" || analise.tipos.includes("agenda")) {
      comandoProfissional(ctx, { tipo: "pro_agenda" });
      return;
    }
    // C8: "tenho algum pedido novo?" responde com a lista ou com "nenhum", nunca com o último pedido encerrado.
    if (nlu.PADROES.pedidosNovos.test(normal) && conta && !ctx.s.aguardandoValor) {
      responderPedidosNovos(ctx);
      return;
    }
    if (intencao === "minha_conta") {
      comandoProfissional(ctx, { tipo: "pro_conta" });
      return;
    }
    const emNegociacao = ctx.s.aguardandoContraproposta;
    const pedido = emNegociacao ? pedidoPorId(ctx, emNegociacao.pedidoId) : pedidoDoProfissional(ctx, proId);
    if (intencao === "saudacao" || (primeira && !pedido)) {
      saudacaoProfissional(ctx);
      return;
    }
    if (!conta || !pedido) {
      if (!conta) saudacaoProfissional(ctx);
      else proMsg(ctx, proId, "Por aqui eu te aviso quando chegar um pedido compatível com seus serviços e regiões.");
      return;
    }
    const meu = pedido.profissionalId === proId && pedido.estado !== "cancelled";
    const sobrePedido = PRO.endereco.test(normal) || PRO.regiao.test(normal) || PRO.urgente.test(normal) || PRO.foto.test(normal);
    if (!meu || (sobrePedido && !model.ativoOuReservado(pedido))) {
      proMsg(ctx, proId, "Você não tem pedido em andamento agora. Te aviso aqui quando chegar um novo.");
      return;
    }
    if (intencao === "cancelar" && ["accepted", "countered", "reserved"].includes(pedido.estado) &&
        financeiroV5.preReservaDoPedido(ctx.s.financeiro || {}, pedido.id)) {
      if (!exigir(ctx, "aceitar_pedido", { tipo: "pro_cancelar_atendimento", pedidoId: pedido.id }, pedido)) return;
      if ((pedido.reservaAnterior?.vaga || pedido.vaga)?.inicio <= ctx.agora) {
        const protocolo = registrarCancelamentoEmAnalise(ctx, pedido, "profissional", conta.id);
        proMsg(ctx, proId, `O horário do atendimento já começou. A ZeTech vai conferir o pedido pelo protocolo ${protocolo}.`);
        return;
      }
      salvar(ctx, model.cancelar(pedido), "profissional");
      proMsg(ctx, proId, "Cancelei o atendimento e liberei o horário.");
      naConversaDe(ctx, pedido, () => ze(ctx, "O profissional cancelou o atendimento. O horário foi liberado."));
      return;
    }
    const base = ctx.s.aguardandoContraproposta;
    const negociando = base?.pedidoId === pedido.id;
    if (pedido.estado === "reserved" && /\b(propor|proponho|proposta|autorizar|autorizacao|ajuste|adicional|adicionais)\b/.test(normal)
        && !ctx.s.aguardandoValor && !ctx.s.aguardandoMateriais) {
      const termos = conversaNegociacao.condicoes(texto);
      const valor = conversaNegociacao.valorProposto(normal, texto) ?? (Object.keys(termos.itens || {}).length ? pedido.estimativa : null);
      if (!model.valorValido(valor) || termos.incompleta || /\bou\b/.test(normal)) {
        proMsg(ctx, proId, "Informe uma composição para o cliente autorizar antes do serviço adicional. Exemplo: propor mão de obra 190 e adicional 40.");
        return;
      }
      comandoProfissional(ctx, { tipo: "pro_contraproposta", pedidoId: pedido.id, valor, termos });
      return;
    }
    const vigente = propostasV5.vigente(ctx.s, pedido.id);
    const preferencia = nlu.extrairPreferencia(normal, ctx.agora, ctx.config);
    const outroHorario = negociando && vigente && vigente.id === base.propostaId && !analise.pergunta
      && ["dia", "periodo", "horario", "depoisDe", "antesDe"].some(campo => preferencia[campo]);
    const oferta = conversaNegociacao.negociavel(ctx.s, pedido)
      ? ((negociando ? nlu.lerValor(texto) : null) ?? conversaNegociacao.valorProposto(normal, texto)
        ?? (outroHorario ? vigente.maoDeObra / 100 : null)) : null;
    if (negociando || oferta != null) {
      const termos = conversaNegociacao.condicoes(texto);
      if (!model.valorValido(oferta) || termos.incompleta
          || termos.itens.desconto > Math.round(oferta * 100) + (termos.itens.deslocamento || 0) + (termos.itens.adicionais || 0) || /\bou\b/.test(normal)) {
        proMsg(ctx, proId, "Qual condição você quer enviar? Escreva uma por vez, por exemplo: mão de obra 170 e materiais 20.");
        return;
      }
      comandoProfissional(ctx, { tipo: "pro_contraproposta", valor: oferta, pedidoId: pedido.id, propostaId: negociando ? base.propostaId : vigente?.id,
        termos: Object.keys(termos.itens).length || termos.diagnostico ? termos : vigente?.termos, preferencia });
      return;
    }
    if (ctx.s.aguardandoMateriais && ctx.s.aguardandoMateriais.pedidoId === pedido.id) {
      const materiais = nlu.lerValor(texto);
      if (/^(nao|não|nenhum|sem material|so mao de obra|só mão de obra)\b/.test(normal)) {
        comandoProfissional(ctx, { tipo: "pro_materiais", maoDeObra: ctx.s.aguardandoMateriais.maoDeObra, materiais: 0, pedidoId: pedido.id });
        return;
      }
      if (!Number.isFinite(materiais) || materiais < 0 || materiais > 5000) {
        proMsg(ctx, proId, "Não entendi o valor dos materiais. Digite só o número, por exemplo: 40. Se não teve, escreva: não.");
        return;
      }
      comandoProfissional(ctx, { tipo: "pro_materiais", maoDeObra: ctx.s.aguardandoMateriais.maoDeObra, materiais, pedidoId: pedido.id });
      return;
    }
    if (ctx.s.aguardandoValor && ctx.s.aguardandoValor === pedido.id) {
      if (/^(manter|mantem|mesmo valor|o mesmo|isso|sim|pode manter|manter o valor)\b/.test(normal)) {
        comandoProfissional(ctx, { tipo: "pro_valor_manter", pedidoId: pedido.id });
        return;
      }
      const valor = nlu.lerValor(texto);
      if (!model.valorValido(valor)) {
        proMsg(ctx, proId, "Não entendi o valor. Digite só o número, entre 50 e 2000. Por exemplo: 200.");
        return;
      }
      comandoProfissional(ctx, { tipo: "pro_valor", valor, pedidoId: pedido.id });
      return;
    }
    // 7.8: perguntas que o próprio pedido responde, sem incomodar o cliente.
    if (PRO.endereco.test(normal)) {
      comandoProfissional(ctx, { tipo: "pro_endereco", pedidoId: pedido.id });
      return;
    }
    if (PRO.urgente.test(normal) && analise.pergunta) {
      proMsg(ctx, proId, `Urgência: ${urgenciaTexto(pedido)}. Quando: ${agenda.descreverVaga(pedido.vaga, ctx.agora)}.`);
      return;
    }
    if (PRO.regiao.test(normal) && analise.pergunta) {
      proMsg(ctx, proId, `É ${lugarDe(ctx, pedido)}. O endereço completo chega depois que a reserva estiver confirmada.`);
      return;
    }
    if (PRO.foto.test(normal)) {
      const refs = ctx.s.fotosDoPedido[pedido.id] || [];
      if (refs.length) {
        for (const ref of refs) {
          const foto = ctx.s.fotos[ref];
          if (foto) proMsg(ctx, proId, foto.legenda || "", { tipo: "imagem", imagem: { src: foto.src, alt: foto.alt } });
        }
      } else if (pedido.fotos) {
        proMsg(ctx, proId, `O cliente enviou ${pedido.fotos === 1 ? "1 foto" : `${pedido.fotos} fotos`}, que não ficam guardadas depois de recarregar.`);
      } else {
        proMsg(ctx, proId, "O cliente não enviou foto deste problema.");
      }
      return;
    }
    if (PRO.pagamento.test(normal)) {
      const conta2 = valores(ctx, pedido);
      proMsg(ctx, proId, `A estimativa de mão de obra deste pedido é ${moeda(pedido.estimativa)}; o valor final é você quem informa ao concluir. Com esse valor, a comissão seria ${moeda(conta2.comissao, true)} e você receberia ${moeda(conta2.liquido, true)}.`);
      return;
    }
    if (pedido.estado === "pending" && PRO.recusar.test(normal)) {
      comandoProfissional(ctx, { tipo: "pro_recusar", pedidoId: pedido.id });
      return;
    }
    if (pedido.estado === "pending" && PRO.outro.test(normal)) {
      comandoProfissional(ctx, { tipo: "pro_outro", pedidoId: pedido.id });
      return;
    }
    if (pedido.estado === "pending" && (PRO.aceitar.test(normal) || intencao === "sim") && !analise.pergunta) {
      comandoProfissional(ctx, { tipo: "pro_aceitar", pedidoId: pedido.id });
      return;
    }
    if (pedido.estado === "reserved" && PRO.concluir.test(normal)) {
      comandoProfissional(ctx, { tipo: "pro_concluir", pedidoId: pedido.id });
      return;
    }
    if (pedido.estado === "completed" && PRO.saberMais.test(normal)) {
      comandoProfissional(ctx, { tipo: "pro_plano", saber: true });
      return;
    }
    if (pedido.estado === "completed" && PRO.agoraNao.test(normal)) {
      comandoProfissional(ctx, { tipo: "pro_plano", saber: false });
      return;
    }
    if (["agradecimento", "despedida"].includes(intencao)) {
      proMsg(ctx, proId, "Por nada. Bom trabalho!");
      return;
    }
    if (analise.pergunta && model.ativoOuReservado(pedido)) {
      if (!exigir(ctx, "perguntar_cliente", { tipo: "pro_pergunta_memoria", pedidoId: pedido.id }, pedido)) {
        ctx.s.perguntaPendente = { pedidoId: pedido.id, texto };
        return;
      }
      repassarPergunta(ctx, pedido, texto);
      return;
    }
    proMsg(ctx, proId, model.ativoOuReservado(pedido)
      ? `Pode responder pelos botões do pedido ou me mandar uma pergunta para ${oCliente(ctx, pedido)}.`
      : "Nenhum pedido em andamento agora. Te aviso aqui quando chegar um novo.");
  }

  function responderPedidosNovos(ctx) {
    const proId = ctx.s.proAtivo;
    const lista = ctx.s.pedidos.filter((item) => item.profissionalId === proId && ["pending", "countered", "accepted", "reserved"].includes(item.estado));
    if (!lista.length) {
      proMsg(ctx, proId, "Nenhum pedido novo agora. Te aviso aqui quando chegar.");
      return;
    }
    const estado = { pending: "esperando sua resposta", countered: "proposta enviada", accepted: "aceito, aguardando a reserva", reserved: "confirmado" };
    const linhas = lista.slice(-5).map((item) => {
      const vaga = item.estado === "countered" ? item.vagaProposta : item.vaga;
      return `• ${nomeClienteDoPedido(ctx, item)}, ${problemaCurto(ctx, item).replace(/^(a|o) /, "")}, ${agenda.descreverVaga(vaga, ctx.agora)}: ${estado[item.estado]}`;
    });
    const pendentes = lista.filter((item) => item.estado === "pending").length;
    const inicio = pendentes ? `Você tem ${pendentes} ${pendentes === 1 ? "pedido esperando" : "pedidos esperando"} resposta.` : "Nenhum pedido novo agora. Estes estão em andamento:";
    proMsg(ctx, proId, `${inicio}\n${linhas.join("\n")}`);
  }

  // 6.7: mudanças de agenda nunca invalidam reservas em silêncio.
  function loteDeAgenda(ctx, padrao) {
    const de = clock.chaveDia(ctx.agora);
    return { dias: padrao.dias, periodos: padrao.periodos, de, ate: clock.somarDias(de, 28) };
  }

  function aplicarAgenda(ctx, ajuste) {
    const proId = ctx.s.proAtivo;
    const base = pessoa(ctx, proId);
    if (!base) return;
    const original = ctx.base.find((item) => item.id === proId) || base;
    const pessoaBase = original.cadastrado ? { ...original, agenda: agenda.agendaDeCadastro([0, 1, 2, 3, 4, 5, 6], ["manha", "tarde"]) } : original;
    const { bloqueios, afetados } = agenda.consequenciasAgenda(ctx.s.pedidos, pessoaBase, ajuste, contextoAgenda(ctx));
    ctx.s.agenda.ajustes[proId] = ajuste.de
      ? { ...ctx.s.agenda.ajustes[proId], lote: ajuste, emLote: true, semanas: 4 }
      : { ...ctx.s.agenda.ajustes[proId], dias: [...ajuste.dias], periodos: [...ajuste.periodos], inativo: false, datasEspeciais: ajuste.datasEspeciais };
    atualizarLista(ctx);
    const partes = ["Agenda atualizada."];
    for (const pedido of bloqueios) {
      partes.push(`Você tem serviço com ${nomeClienteDoPedido(ctx, pedido)} ${agenda.descreverVaga(pedido.vaga, ctx.agora)}. Para tirar esse horário, remarque ou cancele esse serviço antes; ele continua marcado.`);
    }
    if (afetados.length) partes.push(`${afetados.length === 1 ? "Um pedido em andamento estava" : `${afetados.length} pedidos em andamento estavam`} num horário que saiu; avisei o cliente.`);
    proMsg(ctx, proId, partes.join(" "));
    for (const pedido of afetados) {
      if (financeiroV5.preReservaDoPedido(ctx.s.financeiro || {}, pedido.id)?.estado !== "vigente") devolverAoCliente(ctx, pedido, base);
    }
  }

  function devolverAoCliente(ctx, pedido, item) {
    if (pedido.reservaAnterior) {
      manterReservaAnterior(ctx, pedido, "profissional");
      return;
    }
    const depois = salvar(ctx, model.trocarProfissional(pedido), "profissional");
    naConversaDe(ctx, depois, () => {
      ctx.s.atualId = depois.id;
      const estado = fluxo(ctx, depois);
      estado.etapa = "opcoes";
      const vaga = agenda.vagaParaPreferencia(item, { ...depois, preferencia: { dia: null, periodo: null, horario: null, depoisDe: null, antesDe: null }, urgencia: "urgente" }, contextoAgenda(ctx, { excetoPedidoId: depois.id }));
      const botoes = [];
      if (vaga) botoes.push({ titulo: `Pedir às ${vaga.hora}`, comando: { tipo: "escolher", profissionalId: item.id, vaga, estimativa: depois.estimativa || item.precoReferencia } });
      botoes.push({ titulo: "Ver outras opções", comando: { tipo: "ver_outras" } });
      atualizarOpcoes(ctx, depois, vaga ? [{ profissionalId: item.id, vaga, estimativa: item.precoReferencia, motivo: "Mesmo profissional, novo horário." }] : []);
      zeBotoes(ctx, `${capitalizar(oNome(item))} mudou a agenda e esse horário saiu.${vaga ? ` ${capitalizar(ela(item))} tem ${agenda.descreverVaga(vaga, ctx.agora)}, ou posso mostrar outras opções.` : " Posso mostrar outras opções."}`,
        botoes, vinculoPedido(depois, ["draft", "declined"], { etapa: "opcoes" }));
    });
  }

  // ---------- Conclusão de Flows e revalidação (seção 6.2) ----------

  const ESTADOS_DO_COMANDO = {
    escolher: ["selected", "draft", "declined"], continuar_pedido: ["selected"], confirmar: ["accepted"], aceitar_proposta: ["countered"],
    cancelar_confirmado: ["pending", "countered", "accepted", "reserved"], trocar_confirmado: ["pending", "countered", "accepted", "reserved"],
    ver_outras: ["pending", "countered", "accepted", "selected", "declined"], alterar_campos: ["pending", "countered", "accepted", "selected", "declined"],
    alterar_reservado: ["reserved"], avaliar: ["completed"], tive_problema: ["completed"], responder_profissional_memoria: ["pending", "countered", "accepted", "reserved"],
    pro_aceitar: ["pending"], pro_recusar: ["pending"], pro_outro: ["pending"], pro_propor: ["pending"], pro_concluir: ["reserved"],
    pro_valor_manter: ["reserved"], pro_valor_outro: ["reserved"], pro_valor: ["reserved"], pro_endereco: ["pending", "countered", "accepted", "reserved"],
    pro_pergunta_memoria: ["pending", "countered", "accepted", "reserved"],
    propor_valor_texto: ["pending", "accepted", "countered"], proposta_cliente: ["pending", "accepted", "countered", "reserved"],
    pro_proposta: ["pending", "accepted", "countered"], pro_contraproposta: ["pending", "accepted", "countered", "reserved"],
  };

  const ACAO_PENDENTE = {
    enviar_pedido: "mandar o pedido", confirmar: "confirmar o atendimento", aceitar_contraproposta: "aceitar o novo horário",
    cancelar: "cancelar", aceitar: "aceitar o pedido", recusar: "responder o pedido", avaliar: "registrar a avaliação",
  };

  function respostaDeFlow(ctx, conversa, texto, detalhe) {
    eco(ctx, conversa, texto, { tipo: "resposta_flow", detalhe: detalhe || "" });
  }

  function falarNaConversa(ctx, conversa, texto, extra = {}) {
    return conversa === "profissional" ? proMsg(ctx, ctx.s.proAtivo, texto, extra) : ze(ctx, texto, extra);
  }

  // Executa o comando pendente depois de cadastro ou acesso, revalidando pedido, versão e horário.
  function executarPendente(ctx, conversa, contaId, opcoes = {}) {
    const pendente = pendenteDe(ctx, contaId);
    delete ctx.s.aparelho.pendentes[contaId];
    if (!pendente) {
      if (opcoes.semPendente) opcoes.semPendente();
      return;
    }
    const comando = pendente.comando;
    const pedido = pendente.pedidoId ? pedidoPorId(ctx, pendente.pedidoId) : null;
    if (pendente.pedidoId) {
      const esperado = ESTADOS_DO_COMANDO[comando.tipo];
      const dono = conversa === "cliente" ? pedido?.clienteId === contaId : pedido?.profissionalId === ctx.s.proAtivo;
      if (!dono || !pedido || pedido.versao !== pendente.versaoPedido || (pendente.estadoPedido && pendente.estadoPedido !== pedido.estado) || (esperado && !esperado.includes(pedido.estado))) {
        falarNaConversa(ctx, conversa, `${opcoes.prefixo || ""}Enquanto você entrava, o pedido mudou. ${conversa === "cliente" ? fraseStatus(ctx) : "Veja a mensagem mais recente do pedido."}`.trim());
        return;
      }
      const vaga = comando.tipo === "escolher" ? comando.vaga : comando.tipo === "aceitar_proposta" ? pedido.vagaProposta : ["confirmar", "pro_aceitar"].includes(comando.tipo) ? pedido.vaga : null;
      if (comando.tipo === "escolher" && (pedido.estado !== "selected" || !mesmaOpcao(pedido, comando) ||
          pessoa(ctx, comando.profissionalId)?.precoReferencia !== comando.estimativa)) {
        falarNaConversa(ctx, conversa, "Essa oferta mudou. Peça novas opções para continuar.");
        return;
      }
      if (vaga && !agenda.vagaLivre(vaga, contextoAgenda(ctx, { excetoPedidoId: pedido.id }), pedido)) {
        horarioOcupadoDuranteFlow(ctx, conversa, pedido, vaga, opcoes.prefixo || "");
        return;
      }
    }
    if (conversa === "cliente") {
      ctx.saudacaoEnvio = opcoes.saudacao || "";
      comandoCliente(ctx, comando);
      ctx.saudacaoEnvio = "";
    } else {
      comandoProfissional(ctx, comando);
    }
  }

  function horarioOcupadoDuranteFlow(ctx, conversa, pedido, vaga, prefixo) {
    if (pedido.reservaAnterior) {
      falarNaConversa(ctx, conversa, `${prefixo}O novo horário está indisponível. A reserva anterior continua confirmada. Consulte o pedido para combinar outro horário.`.trim());
      return;
    }
    const item = pessoa(ctx, vaga.profissionalId);
    if (conversa === "profissional") {
      proMsg(ctx, ctx.s.proAtivo, `${prefixo}Enquanto você entrava, o horário ${agenda.descreverVaga(vaga, ctx.agora)} foi ocupado na sua agenda. Use Outro horário para propor um novo.`.trim());
      return;
    }
    const base = pedido;
    const contexto = contextoAgenda(ctx, { excetoPedidoId: pedido.id, municipioId: pedido.regiao });
    const candidata = item && ["selected", "draft", "declined"].includes(pedido.estado) && agenda.proximaVagaDepois(item, vaga, contexto);
    const proxima = agenda.vagaLivre(candidata, contexto, pedido) ? candidata : null;
    const estado = fluxo(ctx, base);
    estado.etapa = "opcoes";
    const botoes = [];
    const opcoes = [];
    if (proxima) {
      opcoes.push({ profissionalId: item.id, vaga: proxima, estimativa: base.estimativa || item.precoReferencia, motivo: "Mesmo profissional, próximo horário livre." });
      botoes.push({ titulo: `Pedir às ${proxima.hora}`, comando: { tipo: "escolher", profissionalId: item.id, vaga: proxima, estimativa: base.estimativa || item.precoReferencia } });
    }
    botoes.push({ titulo: "Ver outras opções", comando: { tipo: "ver_outras" } });
    atualizarOpcoes(ctx, base, opcoes);
    zeBotoes(ctx, `${prefixo}Enquanto você entrava, o horário das ${vaga.hora}${item ? ` ${daONome(item)}` : ""} foi ocupado.${proxima ? ` ${capitalizar(ela(item))} tem ${proxima.hora} ${clock.descreverDia(proxima.dia, ctx.agora).split(",")[0]}. Quer?` : " Posso mostrar outras opções."}`,
      botoes, vinculoPedido(base, [base.estado], { etapa: "opcoes" }));
  }

  function erroFlow(texto, campo = null) {
    return { ok: false, erro: texto.slice(0, 30), campo };
  }

  function erroEmailCadastroProfissional(ctx, email) {
    return { ...erroFlow("Este e-mail já está em uso", "email"), sugerirAcesso: Boolean(contas.profissionalPorEmail(ctx.s.contas, email)) };
  }

  // C9: o botão do Flow concluído fica marcado como usado, como uma resposta já dada.
  function concluirFlow(ctx, entrada) {
    const resultado = concluirFlowInterno(ctx, entrada);
    if (resultado && resultado.ok && resultado.aplicado) {
      const proposito = ctx.s.flowsAbertos[entrada.flowToken].proposito;
      if (ctx.s.flowTokens[proposito] === entrada.flowToken) delete ctx.s.flowTokens[proposito];
      const indice = ctx.s.mensagens.findIndex((mensagem) => mensagem.tipo === "flow" && mensagem.flow && mensagem.flow.token === entrada.flowToken);
      if (indice >= 0 && !ctx.s.mensagens[indice].usada) {
        const mensagem = ctx.s.mensagens[indice];
        ctx.s.mensagens[indice] = { ...mensagem, usada: true, escolhida: mensagem.acoes[0] ? mensagem.acoes[0].id : null };
        ctx.saidas.push({ atualizacao: true, id: mensagem.id });
      }
    }
    return resultado;
  }

  function concluirFlowInterno(ctx, entrada) {
    const token = entrada.flowToken;
    const aberto = ctx.s.flowsAbertos[token];
    if (!aberto) return { ok: false, erro: "Formulário indisponível" };
    const conversa = aberto.conversa;
    const perfilAtivo = conversa === "cliente" ? perfilCliente(ctx) : ctx.s.proMontado;
    // 1. Token mais recente para o propósito.
    if (!flowVigente(ctx.s, token, aberto)) {
      falarNaConversa(ctx, conversa, FLOW_ANTIGO);
      return { ok: true, fechar: true, aplicado: false };
    }
    // 2. A conta ligada ao Flow é a do perfil ativo.
    if (aberto.perfil !== perfilAtivo) {
      return { ok: true, fechar: true, aplicado: false };
    }
    if (aberto.vinculo && !acaoValida(ctx.s, { vinculo: aberto.vinculo, conversa, perfil: aberto.perfil, profissionalId: ctx.s.proAtivo })) {
      falarNaConversa(ctx, conversa, "O pedido mudou. Veja as opções atuais na conversa.");
      return { ok: true, fechar: true, aplicado: false };
    }
    if (aberto.comandoValor && (ctx.s.aparelho.perspectiva !== conversa || !vinculoValorValido(ctx, pedidoPorId(ctx, aberto.vinculo?.pedidoId), aberto.comandoValor))) {
      falarNaConversa(ctx, conversa, "Esse valor foi atualizado. Confira a mensagem mais recente.");
      return { ok: true, fechar: true, aplicado: false };
    }
    const definicao = definicoesFlows.porId(aberto.flowId);
    const contaId = contasDemo.contaIdDe(aberto.perfil);
    // 3. Sessão, para Flows que exigem.
    if (definicao.exigeSessao && !contas.sessaoAtiva(ctx.s.contas[contaId], ctx.agoraReal, ctx.config, ctx.abaId)) {
      delete ctx.s.flowTokens[aberto.proposito];
      abrirAcesso(ctx, conversa, "Sua sessão terminou enquanto o formulário estava aberto. Confirme que é você para continuar.", contas.estadoSessao(ctx.s.contas[contaId], ctx.agoraReal, ctx.config, ctx.abaId));
      return { ok: true, fechar: true, aplicado: false };
    }
    const resposta = entrada.resposta || {};
    const validacao = motorFlows.validarResposta(definicao, resposta, { config: ctx.config });
    if (!validacao.ok) return erroFlow(validacao.erro, validacao.campo);
    switch (aberto.flowId) {
      case "contestacao_valor":
      case "revisao_valor": {
        const pedido = pedidoPorId(ctx, aberto.vinculo.pedidoId);
        const comando = aberto.comandoValor;
        const operacao = conversa === "cliente" ? "contestar_valor" : "informar_valor";
        if (!contas.exigirSessao(ctx.s, contaId, operacao, ctx.agoraReal, { config: ctx.config, pedido, abaId: ctx.abaId }).ok) {
          return { ok: true, fechar: true, aplicado: false };
        }
        let aplicado;
        if (comando.tipo === "reabrir_divergencia") {
          aplicado = pag().reabrirCaso(ctx, pedido, ctx.s.ocorrencias[comando.ocorrenciaId], conversa, contaId, resposta.motivo);
        } else if (aberto.flowId === "contestacao_valor") {
          aplicado = pag().contestar(ctx, pedido, comando, contaId, resposta.motivo, resposta.descricao?.trim());
        } else {
          const f = ctx.s.financeiro.fechamentos[comando.fechamentoId];
          const revisao = motorFlows.comporRevisao(resposta, f.composicao, comando.manter);
          if (!revisao.ok) return erroFlow(revisao.erro, revisao.campo);
          aplicado = pag().revisar(ctx, pedido, comando, contaId, revisao.composicao.itens, resposta.justificativa);
        }
        delete ctx.s.flowTokens[aberto.proposito];
        return { ok: true, fechar: true, aplicado };
      }
      case "cadastro_cliente": {
        const cadastro = contas.cadastrarCliente(ctx.s.contas, aberto.perfil, {
          nome: resposta.nome, email: resposta.email, regiao: resposta.regiao, lembrar: resposta.lembrar === true, manterConectado: resposta.manterConectado === true,
          credencial: resposta.credencial, recuperacao: resposta.recuperacao, convidado: resposta.convidado === true,
        }, ctx.agoraReal, { config: ctx.config, abaId: ctx.abaId });
        if (!cadastro.ok) return erroFlow(cadastro.erro, cadastro.campo);
        ctx.s.contas = cadastro.contas;
        registrarEvento(ctx, "cadastro_cliente", null, { contaId, papel: "cliente", para: "ativa" });
        guardarDigitados(ctx, contaId, resposta);
        delete ctx.s.flowTokens[aberto.proposito];
        const regiao = regiaoDe(ctx, resposta.regiao);
        respostaDeFlow(ctx, "cliente", "Cadastro enviado ✓", `${resposta.nome} · ${regiao ? regiao.nome : ""}`);
        const primeiro = resposta.nome.split(" ")[0];
        executarPendente(ctx, "cliente", contaId, {
          saudacao: primeiro, prefixo: `Pronto, ${primeiro}. `,
          semPendente: () => ze(ctx, `Pronto, ${primeiro}. Sua conta está ativa. Me conta o que precisa.`),
        });
        return { ok: true, fechar: true, aplicado: true };
      }
      case "acesso": {
        const alvo = aberto.acessoPorEmail ? contas.profissionalPorEmail(ctx.s.contas, resposta.email) : null;
        const contaAcessoId = aberto.acessoPorEmail ? alvo?.id : contaId;
        const opcoesAcesso = { config: ctx.config, abaId: ctx.abaId };
        const resultado = resposta.acao === "recuperar"
          ? contas.recuperar(ctx.s.contas, contaAcessoId, { email: resposta.email, verificadorCodigo: resposta.verificadorCodigo, credencial: resposta.credencial, recuperacaoNova: resposta.recuperacao }, ctx.agoraReal, opcoesAcesso)
          : contas.conferirSenha(ctx.s.contas, contaAcessoId, { email: resposta.email, verificador: resposta.verificador, manterConectado: resposta.manterConectado === true }, ctx.agoraReal, opcoesAcesso);
        ctx.s.contas = resultado.contas;
        if (!resultado.ok) {
          const campo = resposta.acao === "recuperar" ? "codigo" : "senha";
          if (resultado.motivo === "bloqueada") return { ok: false, erro: `Tente de novo às ${clock.hora(resultado.liberaEm)}.`, campo, bloqueadoAte: clock.hora(resultado.liberaEm) };
          if (resultado.motivo === "sem_senha") return erroFlow("Conta de teste sem senha", campo);
          // Erro genérico: nunca diz se o e-mail existe ou é de outra conta.
          return erroFlow(resposta.acao === "recuperar" ? "E-mail ou código incorretos" : "E-mail ou senha incorretos", campo);
        }
        delete ctx.s.flowTokens[aberto.proposito];
        if (alvo) trocarPerfil(ctx, alvo.perfilDemo);
        registrarEvento(ctx, "acesso", null, { papel: conversa, contaId: contaAcessoId, para: "autenticado" });
        respostaDeFlow(ctx, conversa, resposta.acao === "recuperar" ? "Senha trocada ✓" : "Acesso confirmado ✓", "");
        if (alvo) {
          responderSituacaoCadastro(ctx);
          retomarConversa(ctx, "profissional", true);
          return { ok: true, fechar: true, aplicado: true };
        }
        executarPendente(ctx, conversa, contaAcessoId, {
          semPendente: () => {
            if (conversa === "cliente") {
              ze(ctx, "Pronto, acesso confirmado.");
              retomarConversa(ctx, "cliente", true);
            } else {
              responderSituacaoCadastro(ctx);
              retomarConversa(ctx, "profissional", true);
            }
          },
        });
        return { ok: true, fechar: true, aplicado: true };
      }
      case "cadastro_profissional": {
        const cadastro = contas.cadastrarProfissional(ctx.s.contas, aberto.perfil, {
          nome: resposta.nome, email: resposta.email, manterConectado: resposta.manterConectado === true,
          credencial: resposta.credencial, recuperacao: resposta.recuperacao, convidado: resposta.convidado === true,
          areas: resposta.areas, especialidades: resposta.especialidades, regioes: resposta.regioes,
          dias: resposta.dias.map(Number), periodos: resposta.periodos, valorBase: Number(resposta.valorBase),
        }, ctx.agoraReal, { config: ctx.config, abaId: ctx.abaId });
        if (!cadastro.ok) return cadastro.motivo === "email_em_uso"
          ? erroEmailCadastroProfissional(ctx, resposta.email)
          : erroFlow(cadastro.erro, cadastro.campo);
        ctx.s.contas = cadastro.contas;
        registrarEvento(ctx, "cadastro_profissional", null, { contaId, papel: "profissional", para: "em_analise" });
        guardarDigitados(ctx, contaId, resposta);
        delete ctx.s.flowTokens[aberto.proposito];
        delete ctx.s.aparelho.pendentes[contaId];
        const area = resposta.areas.map((id) => ctx.catalogo.categorias[id].nome).join(", ");
        respostaDeFlow(ctx, "profissional", "Cadastro enviado ✓", `${resposta.nome} · ${area}`);
        proMsg(ctx, ctx.s.proAtivo, `Cadastro recebido, ${resposta.nome.split(" ")[0]}. A equipe da ZeTech vai revisar seus dados antes de liberar pedidos. Para acompanhar, pergunte como está seu cadastro.`);
        return { ok: true, fechar: true, aplicado: true };
      }
      case "conta_cliente":
        return concluirContaCliente(ctx, aberto, resposta, contaId);
      case "conta_profissional":
        return concluirContaProfissional(ctx, aberto, resposta, contaId);
      default:
        return { ok: false, erro: "Formulário desconhecido" };
    }
  }

  function concluirContaCliente(ctx, aberto, resposta, contaId) {
    const conta = ctx.s.contas[contaId];
    switch (resposta.acao) {
      case "senha":
        return concluirTrocaSenha(ctx, "cliente", aberto, resposta, contaId);
      case "texto": {
        const vinculo = resposta.vinculoPedido;
        const pedido = pedidoPorId(ctx, vinculo?.pedidoId);
        const item = pedido && pessoa(ctx, pedido.profissionalId);
        const opcao = item && retomada.acoesDoPedido(pedido, nome(item), ctx.s).find((a) => a.tipo === resposta.texto);
        const mensagem = { conversa: "cliente", perfil: aberto.perfil, vinculo: { ...vinculo, estadosValidos: [vinculo?.estado] } };
        if (!opcao || !acaoDisponivel(ctx, mensagem, { comando: { tipo: opcao.tipo } })) {
          ze(ctx, "O pedido mudou. Abra Minha conta para ver as ações disponíveis.");
          return { ok: true, fechar: true, aplicado: false };
        }
        delete ctx.s.flowTokens[aberto.proposito];
        ctx.s.atualId = pedido.id;
        eco(ctx, "cliente", opcao.texto);
        if (opcao.tipo === "remarcar") {
          fluxo(ctx, pedido).aguardandoAlteracao = true;
          ze(ctx, "Para quando você quer mudar?");
        } else comandoCliente(ctx, { tipo: opcao.tipo, pedidoId: pedido.id });
        return { ok: true, fechar: true, aplicado: true };
      }
      case "dados":
        if (!exigir(ctx, "editar_dados", { tipo: "minha_conta" }, null)) return { ok: true, fechar: true };
        ctx.s.contas = contas.atualizar(ctx.s.contas, contaId, { nome: resposta.nome, regiao: resposta.regiao, dadosDigitados: true });
        guardarDigitados(ctx, contaId, resposta);
        respostaDeFlow(ctx, "cliente", "Dados atualizados ✓", `${resposta.nome} · ${regiaoDe(ctx, resposta.regiao).nome}`);
        ze(ctx, "Pronto, atualizei seus dados.");
        return { ok: true, fechar: true, aplicado: true };
      case "preferencias":
        if (!exigir(ctx, "editar_dados", { tipo: "minha_conta" }, null)) return { ok: true, fechar: true };
        ctx.s.contas = contas.atualizar(ctx.s.contas, contaId, { preferencias: { periodo: resposta.periodo || null }, lembrarPreferencias: resposta.lembrar === true });
        respostaDeFlow(ctx, "cliente", "Preferências salvas ✓", resposta.lembrar ? "Lembrar ligado" : "Lembrar desligado");
        ze(ctx, resposta.lembrar ? "Pronto. Nos próximos pedidos eu uso suas preferências, sempre avisando." : "Pronto. Não vou usar suas preferências nos próximos pedidos.");
        return { ok: true, fechar: true, aplicado: true };
      case "encerrar":
        ctx.s.contas = contas.encerrarSessao(ctx.s.contas, contaId);
        delete ctx.s.flowTokens[aberto.proposito];
        respostaDeFlow(ctx, "cliente", "Sessão encerrada ✓", "");
        ze(ctx, "Sessão encerrada. Seus pedidos e seu histórico continuam guardados. Na próxima ação da conta, eu peço seu e-mail e sua senha.");
        return { ok: true, fechar: true, aplicado: true };
      case "excluir":
        if (!exigir(ctx, "excluir_dados", { tipo: "minha_conta" }, null)) return { ok: true, fechar: true };
        excluirDados(ctx, conta);
        delete ctx.s.flowTokens[aberto.proposito];
        respostaDeFlow(ctx, "cliente", "Dados excluídos ✓", "");
        ze(ctx, "Pronto, apaguei sua conta, suas preferências e seu histórico. Os pedidos em andamento foram cancelados e os profissionais avisados.");
        return { ok: true, fechar: true, aplicado: true };
      default:
        return { ok: false, erro: "Ação desconhecida" };
    }
  }

  function concluirContaProfissional(ctx, aberto, resposta, contaId) {
    const conta = ctx.s.contas[contaId];
    switch (resposta.acao) {
      case "senha":
        return concluirTrocaSenha(ctx, "profissional", aberto, resposta, contaId);
      case "texto":
        return { ok: true, fechar: true, aplicado: false, texto: String(resposta.texto || "").slice(0, 120) };
      case "agenda": {
        if (!exigir(ctx, "editar_agenda", { tipo: "pro_agenda" }, null)) return { ok: true, fechar: true };
        const ajuste = motorFlows.validarAgenda(resposta);
        if (!ajuste.ok) return ajuste;
        const anterior = ctx.s.agenda.ajustes[conta.profissional.id];
        respostaDeFlow(ctx, "profissional", "Agenda enviada ✓", `${resposta.dias.length} dias · ${resposta.periodos.map((id) => ctx.config.PERIODOS[id].nome).join(" e ")}`);
        if (pessoa(ctx, conta.profissional.id)) {
          aplicarAgenda(ctx, ajuste);
        } else {
          ctx.s.contas = contas.atualizar(ctx.s.contas, contaId, {
            profissional: { ...conta.profissional, dias: ajuste.dias, periodos: ajuste.periodos },
          });
          ctx.s.agenda.ajustes[conta.profissional.id] = { ...ajuste };
          proMsg(ctx, ctx.s.proAtivo, "Atualizei a disponibilidade do seu cadastro.");
        }
        const especiais = ajuste.datasEspeciais || {};
        for (const classe of ["sabado", "domingo", "feriado"]) {
          const antes = anterior?.datasEspeciais?.[classe], depois = especiais[classe];
          if (antes?.modo === depois?.modo && antes?.valor === depois?.valor) continue;
          registrarEvento(ctx, "agenda_datas_especiais", null, { papel: "profissional", profissionalId: conta.profissional.id,
            classeData: classe, de: antes?.modo, para: depois?.modo || "removida", valor: depois?.modo === "acrescimo" ? depois.valor : null });
        }
        if (!anterior || String(anterior.dias) !== String(ajuste.dias) || String(anterior.periodos) !== String(ajuste.periodos)) {
          registrarEvento(ctx, "disponibilidade_alterada", null, { papel: "profissional", profissionalId: conta.profissional.id });
        }
        return { ok: true, fechar: true, aplicado: true };
      }
      case "perfil":
        if (!exigir(ctx, "editar_perfil", { tipo: "pro_conta" }, null)) return { ok: true, fechar: true };
        if (conta.profissional && !conta.profissional.catalogo) {
          ctx.s.contas = contas.atualizar(ctx.s.contas, contaId, { profissional: { ...conta.profissional, regioes: resposta.regioes, valorBase: Number(resposta.valorBase) } });
          const reenviar = ["pendencia", "rejeitado"].includes(conta.profissional.situacao);
          if (reenviar) {
            ctx.s.contas = contas.mudarSituacao(ctx.s.contas, contaId, "em_analise", { autor: "profissional", em: ctx.agora });
            registrarEvento(ctx, "cadastro_profissional", null, { papel: "profissional", contaId, de: conta.profissional.situacao, para: "em_analise" });
          }
          atualizarLista(ctx);
          proMsg(ctx, ctx.s.proAtivo, reenviar ? "Dados atualizados. Seu cadastro voltou para a análise da equipe da ZeTech." : "Pronto, atualizei suas regiões e seu valor base.");
        } else {
          proMsg(ctx, ctx.s.proAtivo, "O perfil dos profissionais de exemplo é fixo. Sua agenda você pode mudar.");
        }
        return { ok: true, fechar: true, aplicado: true };
      case "encerrar":
        ctx.s.contas = contas.encerrarSessao(ctx.s.contas, contaId);
        delete ctx.s.flowTokens[aberto.proposito];
        respostaDeFlow(ctx, "profissional", "Sessão encerrada ✓", "");
        proMsg(ctx, ctx.s.proAtivo, "Sessão encerrada. Na próxima resposta a um pedido, eu peço seu e-mail e sua senha.");
        return { ok: true, fechar: true, aplicado: true };
      case "excluir":
        if (!exigir(ctx, "excluir_dados_pro", { tipo: "pro_conta" }, null)) return { ok: true, fechar: true };
        excluirDados(ctx, conta);
        delete ctx.s.flowTokens[aberto.proposito];
        respostaDeFlow(ctx, "profissional", "Dados excluídos ✓", "");
        proMsg(ctx, ctx.s.proAtivo, "Pronto, apaguei sua conta. Os pedidos em andamento foram cancelados e os clientes avisados.");
        return { ok: true, fechar: true, aplicado: true };
      default:
        return { ok: false, erro: "Ação desconhecida" };
    }
  }

  function concluirTrocaSenha(ctx, conversa, aberto, resposta, contaId) {
    const conta = ctx.s.contas[contaId];
    const opcoes = { config: ctx.config, abaId: ctx.abaId };
    const autenticacao = contas.conferirSenha(ctx.s.contas, contaId, {
      email: conta && conta.email, verificador: resposta.verificadorAtual,
    }, ctx.agoraReal, opcoes);
    ctx.s.contas = autenticacao.contas;
    if (!autenticacao.ok) {
      if (autenticacao.motivo === "bloqueada") {
        const hora = clock.hora(autenticacao.liberaEm);
        return { ok: false, erro: `Tente novamente às ${hora}.`, campo: "senha", bloqueadoAte: hora };
      }
      if (autenticacao.motivo === "sem_senha") return erroFlow("Esta conta não tem senha", "senha");
      return erroFlow("Senha atual incorreta", "senha");
    }
    ctx.s.contas = contas.trocarSenha(autenticacao.contas, contaId, resposta.credencial, ctx.agoraReal, opcoes);
    delete ctx.s.flowTokens[aberto.proposito];
    respostaDeFlow(ctx, conversa, "Senha alterada ✓", "");
    return { ok: true, fechar: true, aplicado: true };
  }

  // 6.9: excluir cancela antes os pedidos ativos (avisando a outra parte) e marca o nome como removido nos registros dela.
  function excluirDados(ctx, conta) {
    if (!conta) return;
    const proprios = repositorio.daConta(ctx.s.pedidos, conta);
    for (const pedido of proprios) {
      if (model.ativoOuReservado(pedido) && pedido.estado !== "draft") {
        const cancelado = salvar(ctx, model.cancelar(pedido), conta.tipo);
        if (conta.tipo === "cliente" && enviadoAoProfissional(pedido)) proMsg(ctx, pedido.profissionalId, "O cliente excluiu os dados e o pedido foi cancelado.");
        if (conta.tipo === "profissional") naConversaDe(ctx, cancelado, () => ze(ctx, `${capitalizar(oNome(pessoa(ctx, pedido.profissionalId)))} saiu do Seu Zé e o pedido foi cancelado. Se quiser, me peça de novo que eu busco outras opções.`));
      }
    }
    ctx.s.pedidos = ctx.s.pedidos.map((pedido) => {
      if (conta.tipo === "cliente" && pedido.clienteId === conta.id) return model.criarPedido(pedido.id, { ...pedido, clienteId: null, clienteRemovido: true });
      if (conta.tipo === "profissional" && conta.profissional && pedido.profissionalId === conta.profissional.id) return model.criarPedido(pedido.id, { ...pedido, profissionalRemovido: true });
      return pedido;
    }).filter((pedido) => !(pedido.clienteRemovido && !pedido.profissionalId));
    if (conta.tipo === "profissional" && conta.profissional) {
      ctx.s.agenda.ajustes[conta.profissional.id] = { dias: null, periodos: null, inativo: true };
    }
    ctx.s.contas = contas.remover(ctx.s.contas, conta.id);
    delete ctx.s.aparelho.pendentes[conta.id];
    atualizarLista(ctx);
  }

  function fecharFlow(ctx, entrada) {
    const aberto = ctx.s.flowsAbertos[entrada.flowToken];
    if (!aberto || ctx.s.flowTokens[aberto.proposito] !== entrada.flowToken) return;
    if (aberto.flowId === "contestacao_valor" && aberto.telaInicial === "revisao") {
      // Fechar não envia nada: só lembra onde reabrir, sem repetir o mesmo aviso.
      const pedido = pedidoPorId(ctx, aberto.vinculo?.pedidoId);
      if (aberto.perfil !== perfilCliente(ctx) || !vinculoValorValido(ctx, pedido, aberto.comandoValor)) return;
      const item = pessoa(ctx, pedido.profissionalId);
      const texto = `A solicitação não foi enviada${item ? ` e ${oNome(item)} não foi avisad${item.genero === "f" ? "a" : "o"}` : ""}. Quando quiser, toque em Solicitar revisão.`;
      const ultima = ctx.s.mensagens.findLast((m) => m.conversa === "cliente" && m.perfil === aberto.perfil && m.autor === "ze");
      if (ultima?.texto !== texto) ze(ctx, texto);
      return;
    }
    const contaId = contasDemo.contaIdDe(aberto.perfil);
    const pendente = pendenteDe(ctx, contaId);
    if (!pendente || !["cadastro_cliente", "acesso", "cadastro_profissional"].includes(aberto.flowId)) return;
    const acaoTexto = ACAO_PENDENTE[pendente.operacao] || "continuar";
    const botao = aberto.flowId === "acesso" ? "Entrar" : "Fazer cadastro";
    falarNaConversa(ctx, aberto.conversa, `Sem isso eu não consigo ${acaoTexto}. Quando quiser, toque em ${botao}.`);
  }

  // Dados das telas dinâmicas (data_exchange simulado), sempre filtrados pela conta do Flow.
  function dadosFlow(ctx, entrada) {
    const aberto = ctx.s.flowsAbertos[entrada.flowToken];
    if (!flowVigente(ctx.s, entrada.flowToken, aberto) ||
        aberto.perfil !== (aberto.conversa === "cliente" ? perfilCliente(ctx) : ctx.s.proMontado)) return { ok: false, erro: FLOW_ANTIGO };
    if (entrada.acao === "email_cadastro" && aberto.flowId === "cadastro_profissional") {
      if (aberto.perfil !== ctx.s.proMontado || ctx.s.flowTokens[aberto.proposito] !== entrada.flowToken) {
        return { ok: false, erro: "Reabra o cadastro pela conversa para continuar." };
      }
      if (contas.emailEmUso(ctx.s.contas, entrada.dados?.email)) {
        return erroEmailCadastroProfissional(ctx, entrada.dados.email);
      }
      return { ok: true };
    }
    const conta = ctx.s.contas[contasDemo.contaIdDe(aberto.perfil)];
    if (!conta || !contas.sessaoAtiva(conta, ctx.agoraReal, ctx.config, ctx.abaId)) return { ok: false, erro: "Sessão encerrada" };
    if (entrada.acao === "previa_revisao" && aberto.flowId === "revisao_valor") {
      const comando = aberto.comandoValor;
      const pedido = pedidoPorId(ctx, aberto.vinculo?.pedidoId);
      if (ctx.s.aparelho.perspectiva !== "profissional" || !vinculoValorValido(ctx, pedido, comando)) return { ok: false, erro: FLOW_ANTIGO };
      const f = ctx.s.financeiro.fechamentos[comando.fechamentoId];
      const revisao = motorFlows.comporRevisao(entrada.dados || {}, f.composicao, comando.manter);
      if (!revisao.ok) return revisao;
      return { ok: true, linhas: [
        ...financeiroV5.linhasComposicao(revisao.composicao).map((l) => `${l.nome}: ${financeiroV5.formatar(Math.abs(l.valor))}`),
        `Total revisado: ${financeiroV5.formatar(revisao.composicao.total)}`,
        `Antes: ${financeiroV5.formatar(f.composicao.total)}`,
        `Justificativa: ${ocorrenciasV5.JUSTIFICATIVAS[entrada.dados.justificativa]}`,
      ] };
    }
    if (entrada.acao === "previa_agenda") {
      const ajuste = motorFlows.validarAgenda(entrada.dados || {});
      if (!ajuste.ok) return ajuste;
      const especiais = Object.entries(ajuste.datasEspeciais).map(([classe, regra]) => `${agenda.DATAS_ESPECIAIS[classe]} · ${
        regra.modo === "indisponivel" ? "não atende" : regra.modo === "normal" ? "preço normal" : `acréscimo de ${financeiroV5.formatar(regra.valor)}`}`);
      const item = pessoa(ctx, conta.profissional.id);
      if (!item) return { ok: true, linhas: ["Esses horários vão ficar no seu cadastro para quando ele for habilitado.", ...especiais] };
      const { bloqueios, afetados } = agenda.consequenciasAgenda(ctx.s.pedidos, ctx.base.find((p) => p.id === item.id) || item, ajuste, contextoAgenda(ctx));
      const linhas = [];
      for (const pedido of bloqueios) linhas.push(`Você tem serviço com ${nomeClienteDoPedido(ctx, pedido)} ${agenda.descreverVaga(pedido.vaga, ctx.agora)}. Esse horário continua marcado; para tirá-lo, remarque ou cancele o serviço antes.`);
      for (const pedido of afetados) linhas.push(`O pedido de ${nomeClienteDoPedido(ctx, pedido)} (${agenda.descreverVaga(pedido.estado === "countered" ? pedido.vagaProposta : pedido.vaga, ctx.agora)}) volta para o cliente, com aviso.`);
      if (!linhas.length) linhas.push("Nenhum serviço ou pedido em andamento é afetado.");
      return { ok: true, linhas: [...linhas, ...especiais] };
    }
    const dados = retomada.dadosDaConta(ctx.s, conta, { agora: ctx.agora, config: ctx.config, profissionais: ctx.lista, catalogo: ctx.catalogo });
    const digitado = ctx.s.digitados[conta.id];
    if (dados.dados) {
      const aviso = conta.convidado ? "Sua conta de convidado fica só nesta aba." :
        "O nome e o e-mail fazem parte do cadastro neste navegador. O ponto de referência some ao recarregar a página.";
      dados.dados = {
        ...dados.dados, nome: nomeDaConta(ctx, conta.id), email: conta.email || "", referencia: digitado ? digitado.referencia : "",
        whatsapp: contasDemo.whatsappFicticio(conta.perfilDemo), aviso,
      };
    }
    if (dados.perfil) {
      dados.perfil = { ...dados.perfil, nome: nomeDaConta(ctx, conta.id) };
      dados.planoResumo = conta.profissional.situacao === "aprovado" ? planoPro().resumo(ctx, conta.profissional.id) :
        SITUACAO_CADASTRO_PRO[conta.profissional.situacao];
    }
    return { ok: true, ...dados, senhaPropria: Boolean(conta.credencial) };
  }

  // ---------- Retomada depois de recarregar (seção 6.9) ----------

  function retomarConversa(ctx, conversa, semAviso = false) {
    const perfil = conversa === "cliente" ? perfilCliente(ctx) : ctx.s.proMontado;
    const conta = ctx.s.contas[contasDemo.contaIdDe(perfil)];
    const plano = retomada.planejar(ctx.s, perfil, { agora: ctx.agora, agoraReal: ctx.agoraReal, abaId: ctx.abaId, config: ctx.config });
    if (!plano.itens.length) return;
    const inicio = ctx.saidas.length;
    try {
      retomarItens(ctx, conversa, perfil, conta, plano, semAviso);
    } finally {
      for (const mensagem of ctx.saidas.slice(inicio)) if (!mensagem.atualizacao) mensagem.retomada = true;
    }
  }

  function retomarItens(ctx, conversa, perfil, conta, plano, semAviso) {
    if (!semAviso) avisoSistema(ctx, conversa, "As mensagens não ficam guardadas neste navegador. Retomei seus pedidos.");
    if (plano.modo === "precisa_acesso") {
      const quantos = plano.itens.length;
      if (!pendenteDe(ctx, conta.id)) ctx.s.aparelho.pendentes[conta.id] = { comando: { tipo: "retomar" }, contaId: conta.id, pedidoId: null, versaoPedido: null, criadoEm: ctx.agora, proposito: "acesso", operacao: "ver_historico" };
      abrirAcesso(ctx, conversa, `Você tem ${quantos === 1 ? "1 pedido" : `${quantos} pedidos`} em andamento. Confirme que é você para ver.`, contas.estadoSessao(conta, ctx.agoraReal, ctx.config, ctx.abaId));
      return;
    }
    for (const item of plano.itens) {
      const pedido = pedidoPorId(ctx, item.pedidoId);
      if (conversa === "cliente") retomarPedidoCliente(ctx, pedido, item.tipo);
      else retomarPedidoProfissional(ctx, pedido, item.tipo);
    }
  }

  function linhaFotos(pedido) {
    if (!pedido.fotos) return "";
    return ` ${pedido.fotos === 1 ? "1 foto enviada" : `${pedido.fotos} fotos enviadas`}, não guardada${pedido.fotos === 1 ? "" : "s"} no navegador.`;
  }

  function retomarPedidoCliente(ctx, pedido, tipo) {
    ctx.s.atualId = pedido.id;
    ctx.s.iniciada = true;
    for (const oferta of pedido.ofertasAnteriores || []) {
      if (ctx.s.mensagens.some((m) => m.vinculo?.pedidoId === pedido.id && m.vinculo.versao === oferta.versao && (m.opcoes || m.historica))) continue;
      const botoes = oferta.opcoes.map(({ vaga, estimativa }) => {
        const item = pessoa(ctx, vaga.profissionalId);
        return { titulo: item ? botaoPedir(ctx, item, [{ profissionalId: item.id }]) : "Prestador removido",
          comando: { tipo: "escolher", profissionalId: vaga.profissionalId, vaga, estimativa } };
      });
      const horarios = oferta.opcoes.map(({ vaga, estimativa }) => `${clock.rotuloDia(vaga.dia, ctx.agora)} às ${vaga.hora} · ${moeda(estimativa)}`);
      zeBotoes(ctx, `Oferta anterior em ${regiaoDe(ctx, oferta.regiao).nome}\n${horarios.join("\n")}`, botoes,
        { pedidoId: pedido.id, versao: oferta.versao, estadosValidos: [] }, { historica: true });
    }
    if (tipo === "busca") {
      const etapa = proximaEtapa(ctx, pedido);
      if (etapa === "buscar") buscar(ctx, pedido, { retomada: true });
      else perguntar(ctx, pedido, etapa);
      return;
    }
    if (pag().retomarSinal(ctx, pedido) || neg().retomar(ctx, pedido, "cliente") || pag().retomar(ctx, pedido)) return;
    const item = pessoa(ctx, pedido.profissionalId);
    switch (tipo) {
      case "rascunho":
        mensagemRascunho(ctx, pedido);
        return;
      case "pendente":
        ze(ctx, `Seu pedido ${paraONome(item)} (${problemaCurto(ctx, pedido).replace(/^(a|o) /, "")}, ${agenda.descreverVaga(pedido.vaga, ctx.agora)}) está esperando a resposta ${item.genero === "f" ? "dela" : "dele"}.${linhaFotos(pedido)}`);
        return;
      case "contraproposta":
        mensagemContraproposta(ctx, pedido, pedido.vaga);
        return;
      case "aceito":
        mensagemAceite(ctx, pedido);
        return;
      case "reservado":
        ze(ctx, `Você tem serviço confirmado com ${oNome(item)} ${agenda.descreverVaga(pedido.vaga, ctx.agora)}.${linhaFotos(pedido)}`);
        return;
      case "avaliar":
        fluxo(ctx, pedido).etapa = "pos_servico";
        zeBotoes(ctx, `O serviço com ${oNome(item)} foi concluído. Quer avaliar? É opcional.`, [
          { titulo: "Avaliar", comando: { tipo: "deu_certo" } },
          { titulo: "Tive um problema", comando: { tipo: "tive_problema" } },
        ], vinculoPedido(pedido, ["completed"]));
        return;
      default:
        break;
    }
  }

  function retomarPedidoProfissional(ctx, pedido, tipo) {
    if (pag().retomarPrestador(ctx, pedido) || neg().retomar(ctx, pedido, "profissional")) return;
    const cliente = nomeClienteDoPedido(ctx, pedido);
    switch (tipo) {
      case "pendente":
        enviarTemplate(ctx, pedido, pedido.remarcacao);
        return;
      case "contraproposta":
        proMsg(ctx, ctx.s.proAtivo, `Você propôs ${agenda.descreverVaga(pedido.vagaProposta, ctx.agora)} para ${cliente}. Falta o cliente responder.`);
        return;
      case "aceito":
        proMsg(ctx, ctx.s.proAtivo, `Você aceitou o pedido de ${cliente} (${agenda.descreverVaga(pedido.vaga, ctx.agora)}). O cliente vai conferir as condições da reserva.`);
        return;
      case "reservado":
        if (ctx.agora >= pedido.vaga.inicio) pedirConclusao(ctx, pedido);
        else proMsg(ctx, ctx.s.proAtivo, `Você tem serviço confirmado com ${cliente} ${agenda.descreverVaga(pedido.vaga, ctx.agora)}.`);
        return;
      default:
        break;
    }
  }

  // ---------- Imagens e localização ----------

  /*
   * Áudio (V5, D6). O áudio fica só na memória da aba (endereço blob). Com
   * transcrição de fato, o Seu Zé mostra o que entendeu e segue como se fosse
   * texto; sem transcrição, pede que a pessoa escreva. Nunca inventa o que foi dito.
   */
  function audio(ctx, entrada) {
    const conversa = entrada.conversa === "profissional" ? "profissional" : "cliente";
    const dados = entrada.audio || {};
    const transcricao = typeof entrada.transcricao === "string" ? entrada.transcricao.trim().slice(0, ctx.config.LIMITE_MENSAGEM) : "";
    eco(ctx, conversa, "", { tipo: "audio", audio: { src: dados.src || null, duracao: Number.isFinite(dados.duracao) ? Math.round(dados.duracao) : 0, transcricao: transcricao || null } });
    const responder = (texto) => (conversa === "profissional" ? proMsg(ctx, ctx.s.proAtivo, texto) : ze(ctx, texto));
    if (!transcricao) {
      responder("Recebi seu áudio, mas não consegui entender por aqui. Pode me escrever o que você disse?");
      return;
    }
    responder(`Entendi assim: “${transcricao}”. Se algo estiver diferente, me corrija por escrito.`);
    if (conversa === "profissional") textoProfissional(ctx, transcricao, { semEco: true });
    else {
      textoCliente(ctx, transcricao, { semEco: true });
      const pedido = atual(ctx);
      if (pedido && !pedido.origemPedido) salvar(ctx, model.criarPedido(pedido.id, { ...pedido, origemPedido: "audio", audios: (pedido.audios || 0) + 1 }));
    }
  }

  function imagem(ctx, entrada) {
    const dados = entrada.imagem;
    if (entrada.conversa === "profissional") {
      eco(ctx, "profissional", dados.legenda || "", { tipo: "imagem", imagem: { src: dados.src, alt: dados.alt } });
      proMsg(ctx, ctx.s.proAtivo, "Recebi a imagem. Por aqui, o cliente não recebe fotos do profissional.");
      return;
    }
    eco(ctx, "cliente", dados.legenda || "", { tipo: "imagem", imagem: { src: dados.src, alt: dados.alt } });
    ctx.s.iniciada = true;
    if (ctx.s.emergencia) {
      lembrarEmergencia(ctx);
      return;
    }
    let pedido = atual(ctx);
    if (!pedido || !model.ativoOuReservado(pedido)) pedido = novoPedido(ctx);
    if (pedido.fotos >= ctx.config.MAX_FOTOS) {
      ze(ctx, `Já recebi ${ctx.config.MAX_FOTOS} fotos, que é o máximo por pedido.`);
      return;
    }
    const ref = `foto${Object.keys(ctx.s.fotos).length + 1}`;
    ctx.s.fotos[ref] = { src: dados.src, alt: dados.alt, legenda: dados.legenda || "" };
    ctx.s.fotosDoPedido[pedido.id] = [...(ctx.s.fotosDoPedido[pedido.id] || []), ref];
    const salvo = salvar(ctx, model.alterar(pedido, { fotos: pedido.fotos + 1 }).pedido);
    const item = pessoa(ctx, salvo.profissionalId);
    if (item && enviadoAoProfissional(salvo)) {
      proMsg(ctx, item.id, "O cliente enviou uma foto.");
      proMsg(ctx, item.id, dados.legenda || "", { tipo: "imagem", imagem: { src: dados.src, alt: dados.alt } });
      ze(ctx, `Recebi a foto e mostrei ${paraONome(item)}.`);
      return;
    }
    // Não há análise do conteúdo da foto: sem descrição, o Seu Zé pede uma frase.
    if (!pedidoComDados(salvo)) {
      fluxo(ctx, salvo).fotoPedida = false;
      fluxo(ctx, salvo).etapa = "problema";
      ze(ctx, "Recebi a foto. Para eu achar o profissional certo, me conta em uma frase o que está acontecendo. Por exemplo: cano pingando embaixo da pia.");
      return;
    }
    ze(ctx, "Recebi a foto, vai junto com o pedido.");
  }

  function localizacao(ctx, entrada) {
    if (entrada.mensagemId) {
      const origem = ctx.s.mensagens.find((m) => m.id === entrada.mensagemId);
      if (!origem || origem.tipo !== "pedido_localizacao" || origem.perfil !== perfilCliente(ctx) ||
          origem.conversa !== entrada.conversa || !acaoDisponivel(ctx, origem, origem.acoes[0])) {
        ze(ctx, "Esse pedido de localização mudou. Use a mensagem mais recente.");
        return;
      }
      ctx.s.atualId = origem.vinculo.pedidoId;
    }
    if (entrada.conversa === "profissional") {
      eco(ctx, "profissional", "", { tipo: "localizacao", local: { titulo: "Localização atual", subtitulo: entrada.precisao ? `Precisão de cerca de ${entrada.precisao} m` : "" } });
      proMsg(ctx, ctx.s.proAtivo, "Sua localização não é usada por aqui: os pedidos chegam pelas cidades que você atende.");
      return;
    }
    ctx.s.iniciada = true;
    /*
     * Localização do aparelho (V5, D6): a interface já achou o município pelos
     * limites do IBGE e descartou as coordenadas. Aqui chega só o código,
     * a precisão e se é preciso confirmar (divisa ou precisão baixa).
     */
    if (entrada.modo === "atual") {
      const achado = entrada.municipioId && regiaoDe(ctx, entrada.municipioId);
      const precisao = Math.max(1, Math.round(entrada.precisao || 0));
      eco(ctx, "cliente", "", { tipo: "localizacao", local: { titulo: "Localização atual", subtitulo: achado ? `${achado.rotulo} · precisão de cerca de ${precisao} m` : `Precisão de cerca de ${precisao} m` } });
      let pedido = atual(ctx);
      if (!pedido || !model.emAndamento(pedido)) pedido = novoPedido(ctx);
      pedido = salvar(ctx, model.alterar(pedido, { localizacaoCompartilhada: true }).pedido);
      if (pedido.estado === "draft") fluxo(ctx, pedidoPorId(ctx, pedido.id)).etapa = "regiao";
      const vinculo = vinculoPedido(pedidoPorId(ctx, pedido.id), ["draft"], { etapa: "regiao" });
      if (!achado) {
        perguntarCidade(ctx, `Pela localização, você está fora das cidades que atendo por enquanto (${TEXTO_RECORTES}). É para alguma delas?`, vinculo);
        return;
      }
      if (entrada.confirmar) {
        zeBotoes(ctx, `Pela localização, parece ${achado.nome}, mas está perto da divisa ou com pouca precisão. É ${achado.em}?`, [
          { titulo: `Sim, ${achado.nome}`.slice(0, 20), comando: { tipo: "regiao", regiao: achado.id } },
          { titulo: "Outra cidade", comando: { tipo: "recorte", recorte: achado.recorte } },
        ], vinculo);
        return;
      }
      if (pedido.estado !== "draft") {
        alterarPedido(ctx, pedido, { regiao: achado.id, preferencia: {} });
        return;
      }
      salvar(ctx, model.alterar(pedido, { regiao: achado.id }).pedido);
      if (!pedidoComDados(pedidoPorId(ctx, pedido.id))) {
        ze(ctx, `Pela localização, é ${achado.em}. A localização exata não fica guardada. Me conta o que está acontecendo aí?`);
        return;
      }
      ze(ctx, `Pela localização, é ${achado.em}. A localização exata não fica guardada.`);
      avancarOuBuscar(ctx, pedidoPorId(ctx, pedido.id));
      return;
    }
    const regiao = regiaoDe(ctx, entrada.regiao);
    if (!regiao) return;
    eco(ctx, "cliente", "", { tipo: "localizacao", local: { titulo: regiao.nome, subtitulo: regiao.rotulo } });
    let pedido = atual(ctx);
    if (!pedido || !model.emAndamento(pedido)) pedido = novoPedido(ctx);
    if (pedido.estado !== "draft") {
      alterarPedido(ctx, pedido, { regiao: regiao.id, preferencia: {} });
      return;
    }
    salvar(ctx, model.alterar(pedido, { regiao: regiao.id }).pedido);
    if (!pedidoComDados(pedido)) {
      ze(ctx, `Anotei: ${regiao.nome}. Me conta o que está acontecendo aí?`);
      return;
    }
    avancarOuBuscar(ctx, pedido);
  }

  // ---------- Controles de demonstração ----------

  function pendenteMaisRecente(ctx) {
    const meusIds = new Set(meus(ctx).map((item) => item.id));
    return [...ctx.s.pedidos].reverse().find((item) => {
      if (!meusIds.has(item.id)) return false;
      const proposta = propostasV5.vigente(ctx.s, item.id);
      if (!proposta) return item.estado === "pending";
      return proposta.autorPapel === "cliente" && proposta.validaAte > ctx.agora
        && (item.estado === "pending" || conversaNegociacao.negociavel(ctx.s, item));
    }) || null;
  }

  function reservadoMaisRecente(ctx) {
    const meusIds = new Set(meus(ctx).map((item) => item.id));
    return [...ctx.s.pedidos].reverse().find((item) => item.estado === "reserved" && meusIds.has(item.id)) || null;
  }

  function marcarTemplateUsado(ctx, pedido, titulo) {
    for (let i = ctx.s.mensagens.length - 1; i >= 0; i -= 1) {
      const mensagem = ctx.s.mensagens[i];
      if (mensagem.conversa === "profissional" && mensagem.vinculo && mensagem.vinculo.pedidoId === pedido.id && !mensagem.usada
        && mensagem.acoes.some((item) => item.titulo === titulo)) {
        const acaoUsada = mensagem.acoes.find((item) => item.titulo === titulo);
        ctx.s.mensagens[i] = { ...mensagem, usada: true, escolhida: acaoUsada.id };
        ctx.saidas.push({ atualizacao: true, id: mensagem.id });
        return mensagem.id;
      }
    }
    return null;
  }

  // Resposta simulada da outra parte (o aparelho do profissional): não passa pelo guarda da perspectiva ativa.
  function simularResposta(ctx, pedidoId = null) {
    const escolhido = pedidoId ? pedidoPorId(ctx, pedidoId) : null;
    if (escolhido) {
      naConversaDe(ctx, escolhido, () => simularRespostaDe(ctx, escolhido));
      return;
    }
    simularRespostaDe(ctx, null);
  }

  function simularRespostaDe(ctx, escolhido) {
    // V5: proposta aberta para o profissional ausente é respondida pela política do modo individual.
    const alvo = escolhido || pendenteMaisRecente(ctx);
    if (alvo && neg().simular(ctx, alvo)) return;
    const vigente = alvo && propostasV5.vigente(ctx.s, alvo.id);
    const pendente = alvo?.estado === "pending" && (!vigente || vigente.autorPapel === "cliente") ? alvo : null;
    if (pendente) {
      const item = pessoa(ctx, pendente.profissionalId);
      ctx.s.atualId = pendente.id;
      const ecoPro = (titulo, resposta) => emitir(ctx, { conversa: "profissional", profissionalId: item.id, autor: "profissional", texto: titulo, resposta, simulado: true });
      if (item.respostaSimulada === "recusa") {
        ecoPro("Recusar", marcarTemplateUsado(ctx, pendente, "Recusar"));
        recusarPeloProfissional(ctx, pendente, false);
      } else if (item.respostaSimulada === "outro_horario") {
        const vaga = agenda.proximaVagaDepois(item, pendente.vaga, contextoAgenda(ctx, { excetoPedidoId: pendente.id, municipioId: pendente.regiao }));
        ecoPro("Outro horário", marcarTemplateUsado(ctx, pendente, "Outro horário"));
        if (vaga) {
          ecoPro(`${clock.rotuloDia(vaga.dia, ctx.agora)} às ${vaga.hora}`, null);
          proporHorario(ctx, pendente, vaga);
        } else {
          recusarPeloProfissional(ctx, pendente, false);
        }
      } else {
        ecoPro("Aceitar", marcarTemplateUsado(ctx, pendente, "Aceitar"));
        aceitarPeloProfissional(ctx, pendente);
      }
      return;
    }
    const reservado = escolhido ? (escolhido.estado === "reserved" ? escolhido : null) : reservadoMaisRecente(ctx);
    if (reservado && ctx.agora >= reservado.vaga.inicio) {
      const item = pessoa(ctx, reservado.profissionalId);
      ctx.s.atualId = reservado.id;
      const resposta = marcarTemplateUsado(ctx, reservado, "Concluí");
      if (!resposta) proMsg(ctx, item.id, "Conseguiu finalizar o serviço?");
      emitir(ctx, { conversa: "profissional", profissionalId: item.id, autor: "profissional", texto: "Concluí", resposta, simulado: true });
      // Modo individual: o motor representa o profissional ausente (origem simulada); o cliente ativo ainda aprova.
      pag().declarar(ctx, reservado, { maoDeObra: reservado.estimativa, materiais: 0 }, "automacao");
    }
  }

  // Conta de fábrica e histórico, criados quando o perfil é carregado pela primeira vez.
  function materializarPerfil(ctx, perfil) {
    const aparelho = ctx.s.aparelho;
    if (aparelho.materializados.includes(perfil)) return;
    aparelho.materializados.push(perfil);
    const conta = contas.contaDeFabrica(perfil, ctx.agoraReal, ctx.config);
    if (!conta) return;
    ctx.s.contas = { ...ctx.s.contas, [conta.id]: conta };
    const dados = contasDemo.perfis[perfil].conta;
    const inicioMes = clock.inicioDoDia(clock.dataDaChave(`${clock.chaveDia(ctx.agora).slice(0, 8)}01`));
    dados.historico.forEach((item, indice) => {
      aparelho.seq.pedido += 1;
      const id = `P${aparelho.seq.pedido}`;
      let em;
      let clienteId;
      let profissionalId;
      if (conta.tipo === "cliente") {
        em = clock.dataDaChave(clock.somarDias(clock.chaveDia(ctx.agora), -item.diasAtras), item.hora);
        clienteId = conta.id;
        profissionalId = item.profissionalId;
      } else {
        em = Math.round(inicioMes + (ctx.agora - inicioMes) * item.fracaoMes);
        clienteId = `demo-cliente-${indice + 1}`;
        profissionalId = conta.profissional.id;
      }
      const pro = pessoa(ctx, profissionalId);
      const problema = ctx.catalogo.problema(item.problemaId);
      const dia = clock.chaveDia(em);
      const hora = clock.hora(em);
      ctx.s.pedidos.push(model.criarPedido(id, {
        chave: `${clienteId}-h${indice + 1}`, clienteId, profissionalId, versao: 1, estado: "completed", problemaId: item.problemaId,
        categoria: problema.categoria, detalhes: [...item.detalhes], tipo: problema.tipo, urgencia: "normal", regiao: item.regiao || conta.regiao || ctx.catalogo.recortes.RS.principal, bairro: item.bairro || null,
        vaga: { profissionalId, dia, hora, inicio: em, periodo: agenda.periodoDe(hora, ctx.config) }, estimativa: pro ? pro.precoReferencia : item.valorFinal,
        valorFinal: item.valorFinal, avaliacao: item.avaliacao ?? null,
        eventos: [{ tipo: "completed", em, por: "profissional" }], criadoEm: em - 2 * 24 * HORA_MS, atualizadoEm: em,
      }));
    });
  }

  function demo(ctx, entrada) {
    switch (entrada.acao) {
      case "avancar_servico": {
        const escolhido = entrada.pedidoId ? pedidoPorId(ctx, entrada.pedidoId) : null;
        const reservado = escolhido && escolhido.estado === "reserved" ? escolhido : reservadoMaisRecente(ctx);
        if (!reservado) return;
        naConversaDe(ctx, reservado, () => {
          ctx.s.atualId = reservado.id;
        });
        pedirConclusao(ctx, reservado);
        return;
      }
      case "simular_resposta":
        // A resposta é do motor pela outra parte: os eventos saem com origem "automacao".
        ctx.simulado = true;
        simularResposta(ctx, entrada.pedidoId || null);
        ctx.simulado = false;
        return;
      case "expirar_sessao": {
        const contaId = contasDemo.contaIdDe(ctx.s.aparelho.perspectiva === "profissional" ? ctx.s.proMontado : perfilCliente(ctx));
        ctx.s.contas = contas.expirarSessao(ctx.s.contas, contaId, ctx.agoraReal);
        return;
      }
      case "desbloquear_acesso": {
        const contaId = contasDemo.contaIdDe(ctx.s.aparelho.perspectiva === "profissional" ? ctx.s.proMontado : perfilCliente(ctx));
        ctx.s.contas = contas.desbloquear(ctx.s.contas, contaId);
        return;
      }
      // Restauração explícita do perfil de avaliação pelo coordenador (D5).
      case "restaurar_acesso": {
        const conversa = ctx.s.aparelho.perspectiva === "profissional" ? "profissional" : "cliente";
        const contaId = contasDemo.contaIdDe(conversa === "profissional" ? ctx.s.proMontado : perfilCliente(ctx));
        if (!ctx.s.contas[contaId]) return;
        ctx.s.contas = contas.restaurarAcesso(ctx.s.contas, contaId, ctx.agoraReal, { config: ctx.config });
        // O Flow de acesso aberto deixa de valer; o comando pendente segue, revalidado, como depois de entrar.
        delete ctx.s.flowTokens.acesso;
        executarPendente(ctx, conversa, contaId, { semPendente: () => retomarConversa(ctx, conversa, true) });
        return;
      }
      case "aprovar_cadastro": {
        const contaId = contasDemo.contaIdDe(ctx.s.proMontado);
        const antes = ctx.s.contas[contaId];
        ctx.s.contas = contas.aprovarProfissional(ctx.s.contas, contaId, { autor: "operador", em: ctx.agora });
        if (antes && antes !== ctx.s.contas[contaId]) {
          const conta = ctx.s.contas[contaId];
          registrarEvento(ctx, "habilitacao", null, { origem: "coordenador", papel: "operador", contaId, de: antes.profissional.situacao, para: conta.profissional.situacao });
          if (!ctx.s.agenda.ajustes[conta.profissional.id]) {
            ctx.s.agenda.ajustes[conta.profissional.id] = { ...ctx.s.agenda.ajustes[conta.profissional.id], dias: [...conta.profissional.dias], periodos: [...conta.profissional.periodos], inativo: false };
          }
          atualizarLista(ctx);
          proMsg(ctx, ctx.s.proAtivo, `*Equipe ZeTech*\nOi, ${nomeDaConta(ctx, contaId).split(" ")[0]}! Conferimos seus dados e seu cadastro foi aprovado. A partir de agora você recebe pedidos compatíveis.`, { equipe: true });
        }
        return;
      }
      case "ocupar_horario": {
        const vaga = vagaEmEspera(ctx);
        if (vaga) ctx.s.agenda.ocupadas.push({ profissionalId: vaga.profissionalId, inicio: vaga.inicio });
        return;
      }
      default:
        break;
    }
  }

  // Horário ligado a um comando pendente ou a um Flow aberto (para "Ocupar o horário escolhido").
  function vagaEmEspera(ctx) {
    for (const perfil of [perfilCliente(ctx), ctx.s.proMontado]) {
      const pendente = pendenteDe(ctx, contasDemo.contaIdDe(perfil));
      if (!pendente) continue;
      if (pendente.comando.vaga) return pendente.comando.vaga;
      const pedido = pendente.pedidoId && pedidoPorId(ctx, pendente.pedidoId);
      if (pedido && (pedido.vagaProposta || pedido.vaga)) return pedido.estado === "countered" ? pedido.vagaProposta : pedido.vaga;
    }
    return null;
  }

  // Torna um perfil o ativo do seu lado e põe a perspectiva nesse lado. Sessões não mudam.
  function trocarPerfil(ctx, perfilId) {
    const aparelho = ctx.s.aparelho;
    const perfil = contasDemo.perfis[perfilId];
    if (!perfil) return;
    if (perfil.tipo === "cliente") {
      aparelho.perfilCliente = perfil.id;
      aparelho.perspectiva = "cliente";
      montarCliente(ctx.s, perfil.id);
    } else {
      aparelho.perfilProfissional = perfil.id;
      aparelho.perspectiva = "profissional";
      montarPro(ctx.s, perfil.id);
    }
    materializarPerfil(ctx, perfil.id);
    atualizarLista(ctx);
  }

  const ESTADO_ATENDIMENTO = {
    selected: () => "pedido ainda não enviado",
    pending: (_, pro) => `esperando ${pro}`,
    countered: (_, pro) => `${pro} propôs outro horário`,
    accepted: (cliente, pro) => `${pro} aceitou, aguardando a reserva de ${cliente}`,
    reserved: () => "confirmado",
    completed: (cliente, _, pedido) => (pedido.avaliacao ? "concluído e avaliado" : `concluído; falta ${cliente} avaliar`),
  };

  /*
   * Atendimentos que a demonstração pode mostrar (5.2): pedidos enviados e
   * ainda abertos, e os concluídos há menos de um dia. Do mais recente para o
   * mais antigo. Cada um diz cliente, profissional, serviço, horário e estado.
   */
  function atendimentos(ctx) {
    const lista = ctx.s.pedidos.filter((pedido) => pedido.clienteId && pedido.profissionalId && !pedido.clienteRemovido
      && (["selected", "pending", "countered", "accepted", "reserved"].includes(pedido.estado)
        || (pedido.estado === "completed" && ctx.agora - (pedido.atualizadoEm || 0) < 24 * HORA_MS && pedido.eventos.some((evento) => evento.tipo === "reserved"))))
      .sort((a, b) => (b.atualizadoEm || 0) - (a.atualizadoEm || 0));
    return lista.map((pedido) => {
      const item = pessoa(ctx, pedido.profissionalId);
      const clientePerfil = contasDemo.perfilDaConta(pedido.clienteId);
      const clienteNome = nomeDaConta(ctx, pedido.clienteId) || "Cliente";
      const proNome = item ? item.nome : "Profissional";
      const vaga = pedido.estado === "countered" ? pedido.vagaProposta : pedido.vaga;
      const primeiroCliente = clienteNome.split(" ")[0];
      const primeiroPro = proNome.split(" ")[0];
      const artigo = (genero) => (genero === "f" ? "a" : "o");
      const clienteComArtigo = `${artigo(clientePerfil && contasDemo.perfis[clientePerfil].genero)} ${primeiroCliente}`;
      const proComArtigo = `${artigo(item && item.genero)} ${primeiroPro}`;
      return {
        id: pedido.id, estado: pedido.estado,
        clientePerfil, clienteNome, clientePrimeiro: primeiroCliente, clienteGenero: clientePerfil ? contasDemo.perfis[clientePerfil].genero : "m",
        profissionalPerfil: contasDemo.perfilDoProfissional(pedido.profissionalId), profissionalNome: proNome, profissionalPrimeiro: primeiroPro,
        profissionalGenero: item ? item.genero : "m",
        servico: (NOME_CURTO[pedido.problemaId] || "serviço").replace(/^(a|o) /, ""),
        quando: vaga ? vagaCurta(ctx, vaga) : "",
        situacao: (ESTADO_ATENDIMENTO[pedido.estado] || (() => ""))(clienteComArtigo, proComArtigo, pedido),
        podeSimular: pedido.estado === "pending" || (pedido.estado === "reserved" && vaga && ctx.agora >= vaga.inicio),
        podeAvancar: pedido.estado === "reserved",
        inicio: pedido.estado === "reserved" && vaga ? vaga.inicio : null,
      };
    });
  }

  // Atendimento atual: o escolhido, se envolve o perfil ativo; senão, o mais recente do perfil ativo.
  function atendimentoAtual(ctx, lista = atendimentos(ctx)) {
    const aparelho = ctx.s.aparelho;
    const ativo = aparelho.perspectiva === "profissional" ? ctx.s.proMontado : perfilCliente(ctx);
    const envolve = (item) => (aparelho.perspectiva === "profissional" ? item.profissionalPerfil === ativo : item.clientePerfil === ativo);
    const escolhido = lista.find((item) => item.id === aparelho.atendimentoId);
    if (escolhido && envolve(escolhido)) return escolhido;
    return lista.find(envolve) || null;
  }

  function sistema(ctx, entrada) {
    const aparelho = ctx.s.aparelho;
    switch (entrada.acao) {
      case "perfil":
        trocarPerfil(ctx, entrada.perfil);
        return;
      case "perspectiva":
        // V5: terceira perspectiva, a da Operação ZeTech.
        if (["cliente", "profissional", "operacao"].includes(entrada.perspectiva)) aparelho.perspectiva = entrada.perspectiva;
        return;
      case "tema":
        if (["claro", "escuro", "auto"].includes(entrada.tema)) aparelho.tema = entrada.tema;
        return;
      // V5: modo individual (o motor responde pela outra parte) ou moderado (cada lado é controlado à mão).
      case "modo":
        if (["individual", "moderado"].includes(entrada.modo)) aparelho.modo = entrada.modo;
        return;
      // V5: dados da rodada de avaliação (ambiente, tipo de participante, cenário).
      case "rodada": {
        const rodada = { runId: "R0001", scenarioId: "livre", participante: "desconhecido", ...(ctx.s.rodada || {}) };
        if (["automatico", "pausado", "falhar_pagamento", "falhar_repasse", "falhar_estornar"].includes(entrada.provedor)) rodada.provedor = entrada.provedor;
        if (["RS", "SC", "PR"].includes(entrada.ambiente)) rodada.ambiente = entrada.ambiente;
        if (eventosV5.PARTICIPANTES.includes(entrada.participante)) rodada.participante = entrada.participante;
        if (typeof entrada.runId === "string" && /^[A-Z0-9-]{3,24}$/.test(entrada.runId)) rodada.runId = entrada.runId;
        if (typeof entrada.scenarioId === "string" && /^[a-z0-9_]{1,40}$/.test(entrada.scenarioId)) rodada.scenarioId = entrada.scenarioId;
        rodada.modo = aparelho.modo || "moderado";
        rodada.criadaEm = rodada.criadaEm || ctx.agoraReal;
        ctx.s.rodada = rodada;
        return;
      }
      // Escolhe o atendimento a demonstrar e mostra o lado dele na perspectiva atual (sem mexer em sessões).
      case "atendimento": {
        const pedido = pedidoPorId(ctx, entrada.pedidoId);
        if (!pedido) return;
        aparelho.atendimentoId = pedido.id;
        const lado = aparelho.perspectiva === "profissional" ? contasDemo.perfilDoProfissional(pedido.profissionalId) : contasDemo.perfilDaConta(pedido.clienteId);
        if (lado) trocarPerfil(ctx, lado);
        return;
      }
      // Atalho ⇄ (5.2): leva à outra parte do atendimento atual. Só muda o perfil ativo do outro lado.
      case "alternar": {
        const atual = atendimentoAtual(ctx);
        if (!atual) return;
        aparelho.atendimentoId = atual.id;
        const destino = aparelho.perspectiva === "cliente" ? atual.profissionalPerfil : atual.clientePerfil;
        if (destino) trocarPerfil(ctx, destino);
        return;
      }
      case "iniciar":
        materializarPerfil(ctx, aparelho.perfilCliente);
        materializarPerfil(ctx, aparelho.perfilProfissional);
        atualizarLista(ctx);
        return;
      case "reiniciar_interface":
        ctx.s.mensagens = [];
        ctx.s.conversas = {};
        ctx.s.fluxo = {};
        ctx.s.relays = {};
        ctx.s.flowTokens = {};
        ctx.s.flowsAbertos = {};
        ctx.s.pedidos = ctx.s.pedidos.filter((pedido) => repositorio.guardavel(pedido));
        ctx.s.perfilMontado = null;
        ctx.s.proMontado = null;
        montarCliente(ctx.s, aparelho.perfilCliente);
        montarPro(ctx.s, aparelho.perfilProfissional);
        return;
      default:
        break;
    }
  }

  // ---------- Entrada principal ----------

  // Guarda o estado da conversa montada e devolve o resultado da entrada.
  function fechar(ctx) {
    const perfilC = ctx.s.perfilMontado;
    const perfilP = ctx.s.proMontado;
    montarCliente(ctx.s, "__guardar__");
    montarPro(ctx.s, "__guardar__");
    delete ctx.s.conversas.__guardar__;
    ctx.s.perfilMontado = null;
    ctx.s.proMontado = null;
    montarCliente(ctx.s, perfilC);
    montarPro(ctx.s, perfilP);
    return {
      sessao: ctx.s,
      saidas: ctx.saidas.filter((item) => !item.atualizacao),
      atualizadas: ctx.saidas.filter((item) => item.atualizacao).map((item) => item.id),
      fluxo: ctx.fluxo,
      provedor: ctx.provedor,
    };
  }

  // Plano Pro (conversa/pro.js), criado na primeira vez em que é usado.
  let proConversa = null;
  function planoPro() {
    if (!proConversa) {
      proConversa = conversaPro.criar({
        proMsg, proBotoes, emitir,
        pedidosDoProfissional: (ctx, proId) => ctx.s.pedidos.filter((item) => item.profissionalId === proId),
        consequenciasAgenda: (ctx, proId, padrao) => {
          const base = pessoa(ctx, proId);
          const original = ctx.base.find((item) => item.id === proId) || base;
          const pessoaBase = original.cadastrado ? { ...original, agenda: agenda.agendaDeCadastro([1, 2, 3, 4, 5, 6], ["manha", "tarde"]) } : original;
          return agenda.consequenciasAgenda(ctx.s.pedidos, pessoaBase, loteDeAgenda(ctx, padrao), contextoAgenda(ctx));
        },
        aplicarAgendaEmLote: (ctx, proId, padrao) => aplicarAgenda(ctx, loteDeAgenda(ctx, padrao)),
      });
    }
    return proConversa;
  }

  // Negociação de preço (conversa/negociacao.js), criada na primeira vez em que é usada.
  let negociacaoConversa = null;
  function neg() {
    if (!negociacaoConversa) {
      negociacaoConversa = conversaNegociacao.criar({
        ze, zeBotoes, proMsg, proBotoes, salvar, pessoa, pedidoPorId, naConversaDe, oNome, capitalizar, vinculoPedido, nomeClienteDoPedido, model,
        aceitarPeloProfissional, mensagemAceite, ela, contextoAgenda,
      });
    }
    return negociacaoConversa;
  }

  // Operação ZeTech (conversa/operacao.js), criada na primeira vez em que é usada.
  let operacaoConversa = null;
  function opera() {
    if (!operacaoConversa) {
      operacaoConversa = conversaOperacao.criar({
        ze, proMsg, pessoa, pedidoPorId, naConversaDe, nomeDaConta, contas, atualizarLista, pag, clock, oNome, capitalizar,
      });
    }
    return operacaoConversa;
  }

  // Estado das filas e indicadores para a tela da Operação ZeTech.
  function estadoOperacao(sessao, agora, config = configPadrao, opcoes = {}) {
    const ctx = criarCtx(sessao || criarSessao(), { agora, config, agoraReal: opcoes.agoraReal, abaId: opcoes.abaId });
    return opera().estado(ctx);
  }

  // Fechamento e pagamento (conversa/pagamento.js), criado na primeira vez em que é usado.
  let pagamentoConversa = null;
  function pag() {
    if (!pagamentoConversa) {
      pagamentoConversa = conversaPagamento.criar({
        ze, zeBotoes, zeLista, proMsg, proBotoes, emitir, salvar, pessoa, pedidoPorId, naConversaDe, oNome, daONome, capitalizar, vinculoPedido, fluxo,
        nomeClienteDoPedido, model, motorFlows, NOMES_NOTA, confirmarReserva, contextoAgenda, abrirContestacao, respostaDeFlow,
      });
    }
    return pagamentoConversa;
  }

  const FALHA = "Não consegui entender essa. Pode me dizer de outro jeito?";

  /*
   * Resposta da barreira de erro (C2): usada pelo store quando responder lança
   * exceção. Parte da sessão anterior, mostra a mensagem digitada e responde
   * sem interpretar nada.
   */
  function respostaDeFalha(sessao, entrada, contexto) {
    const ctx = criarCtx(sessao || criarSessao(), contexto || {});
    const conversa = entrada && entrada.conversa === "profissional" ? "profissional" : (ctx.s.aparelho.perspectiva === "profissional" && !(entrada && entrada.conversa) ? "profissional" : "cliente");
    const texto = entrada && entrada.tipo === "texto" ? String(entrada.texto ?? "").slice(0, ctx.config.LIMITE_MENSAGEM) : "";
    if (texto.trim()) eco(ctx, conversa, texto);
    if (conversa === "profissional") proMsg(ctx, ctx.s.proAtivo, FALHA);
    else ze(ctx, FALHA);
    return fechar(ctx);
  }

  function responder(sessao, entrada, contexto) {
    const ctx = criarCtx(sessao || criarSessao(), contexto || {});
    const ultimoEvento = Number(ctx.s.eventos?.at(-1)?.id.slice(1)) || 0;
    pag().expirarSinais(ctx);
    if (ctx.s.financeiro && entrada.tipo === "prazos") {
      financeiroV5.expirarCobrancas(ctx.s.financeiro, ctx.agora);
    }
    if (entrada.tipo === "prazos" || (entrada.tipo === "demo" && entrada.acao === "avancar_servico")) pag().lembretes(ctx);
    if (Object.values(ctx.s.assinaturas?.lista || {}).some((a) => ["ativa", "cancelamento_agendado"].includes(a.estado) && a.fim <= ctx.agora)) {
      planoPro().conferirVencimento(ctx, ctx.s.proAtivo);
    }
    for (const proposta of propostasV5.expirar(ctx.s, ctx.agora)) {
      const pedido = pedidoPorId(ctx, proposta.pedidoId);
      if (!pedido) continue;
      registrarEvento(ctx, "proposta_respondida", pedido, { origem: "automacao", revisaoId: proposta.id, para: "expirada" });
      if (pedido.reservaAnterior) manterReservaAnterior(ctx, pedido, "sistema");
      else {
        if (proposta.finalidade === "horario" && pedido.estado === "countered") {
          salvar(ctx, model.criarPedido(pedido.id, { ...pedido, estado: "pending", vagaProposta: null, versao: pedido.versao + 1 }));
        }
        proMsg(ctx, pedido.profissionalId, "Essa proposta venceu. O cliente pode enviar outra condição.");
        naConversaDe(ctx, pedido, () => ze(ctx, "A proposta venceu. As condições anteriores continuam no pedido."));
      }
    }
    switch (entrada.tipo) {
      case "observacao": {
        const tipos = ["assistencia", "abandono", "objecao", "operacao_inicio", "operacao_fim"];
        if (!tipos.includes(entrada.acao)) break;
        const operador = entrada.acao.startsWith("operacao_");
        const alvo = pedidoPorId(ctx, ctx.s.aparelho.atendimentoId) || atual(ctx);
        const evento = registrarEvento(ctx, entrada.acao, alvo, { origem: operador ? "operador" : "coordenador",
          papel: ctx.s.aparelho.perspectiva, para: ["dificuldade", "tempo", "outro"].includes(entrada.motivo) ? entrada.motivo : null });
        if (entrada.acao === "operacao_fim" && Number.isSafeInteger(entrada.duracaoMs) && entrada.duracaoMs >= 0) evento.duracaoMs = entrada.duracaoMs;
        break;
      }
      case "texto": {
        const texto = String(entrada.texto ?? "").slice(0, ctx.config.LIMITE_MENSAGEM);
        if (!texto.trim()) break;
        if (entrada.conversa === "profissional") textoProfissional(ctx, texto);
        else textoCliente(ctx, texto);
        break;
      }
      case "acao":
        acao(ctx, entrada);
        break;
      case "imagem":
        imagem(ctx, entrada);
        break;
      case "audio":
        audio(ctx, entrada);
        break;
      case "localizacao":
        localizacao(ctx, entrada);
        break;
      case "localizacao_falhou":
        ze(ctx, "Não consegui pegar sua localização. Pode escrever a cidade ou escolher na lista.");
        break;
      case "demo":
        demo(ctx, entrada);
        break;
      // V5: "Pagar no teste" na folha de pagamento (só o pagador, com sessão).
      case "pagamento": {
        const cobranca = ctx.s.financeiro && ctx.s.financeiro.cobrancas[entrada.cobrancaId];
        // Mensalidade do Pro: paga pelo próprio profissional, com sessão.
        if (cobranca && cobranca.finalidade === "assinatura") {
          const contaAtiva = contaPro(ctx);
          if (ctx.s.aparelho.perspectiva !== "profissional" || !contaAtiva || contaAtiva.id !== cobranca.pagadorId || !acessoPlano(ctx, { tipo: "pro_plano", saber: true })) break;
          const assinatura = ctx.s.assinaturas?.lista[cobranca.objetoId];
          if (assinatura?.estado !== "aguardando_pagamento" || assinatura.cobrancaId !== cobranca.id) {
            planoPro().agir(ctx, ctx.s.proAtivo, { acao: "apresentar" });
            break;
          }
          if (entrada.acao === "renovar_codigo") {
            planoPro().agir(ctx, ctx.s.proAtivo, { acao: "assinar" });
            break;
          }
          if (entrada.acao !== "pagar") break;
          const pedidoPagamento = financeiroV5.solicitarPagamento(ctx.s.financeiro, { cobrancaId: cobranca.id, pagadorId: contaAtiva.id, em: ctx.agora, meio: entrada.meio });
          if (pedidoPagamento.ok && !pedidoPagamento.repetido) {
            registrarEvento(ctx, "pagamento_solicitado", null, { papel: "profissional", valor: cobranca.valor, obrigacaoId: cobranca.obrigacaoId,
              cobrancaId: cobranca.id, cicloId: assinatura.id, finalidade: "assinatura", metodo: cobranca.meio, para: cobranca.estado });
            proMsg(ctx, ctx.s.proAtivo, "Pagamento enviado. Te aviso quando confirmar.");
            ctx.provedor.push({ tipo: "pagamento", cobrancaId: cobranca.id, valor: cobranca.valor });
          } else if (!pedidoPagamento.ok && pedidoPagamento.motivo === "expirada") {
            planoPro().agir(ctx, ctx.s.proAtivo, { acao: "apresentar" });
          }
          break;
        }
        const pedido = cobranca && pedidoPorId(ctx, cobranca.objetoId);
        if (!pedido || ctx.s.aparelho.perspectiva !== "cliente" || pedido.clienteId !== contaIdCliente(ctx)) break;
        ctx.s.atualId = pedido.id;
        if (!exigir(ctx, "pagar", { tipo: "pagar", cobrancaId: cobranca.id, pedidoId: pedido.id, meio: entrada.meio }, pedido)) break;
        if (entrada.acao === "pagar") pag().pagar(ctx, cobranca.id, entrada.meio);
        break;
      }
      // V5: ação da equipe na perspectiva da Operação ZeTech (mesmos registros e regras).
      case "operacao":
        ctx.fluxo = { ok: ctx.s.aparelho.perspectiva === "operacao" && opera().agir(ctx, entrada) === true };
        break;
      // V5: evento do provedor simulado (pagamento, liquidação, repasse). Idempotente pelo id.
      case "provedor":
        if (entrada.evento && entrada.evento.id) planoPro().aposEvento(ctx, pag().eventoProvedor(ctx, { ...entrada.evento, em: ctx.agora }), entrada.evento.id);
        break;
      case "flow_concluir":
        ctx.fluxo = concluirFlow(ctx, entrada);
        break;
      case "flow_fechar":
        fecharFlow(ctx, entrada);
        break;
      case "flow_dados":
        ctx.fluxo = dadosFlow(ctx, entrada);
        break;
      case "retomar":
        if (entrada.conversa === "profissional" && (ctx.s.proMontado === "prestador" || (contaPro(ctx) && !contaPro(ctx).profissional.catalogo))) {
          saudacaoProfissional(ctx);
          if (contaPro(ctx) && contas.sessaoAtiva(contaPro(ctx), ctx.agoraReal, ctx.config, ctx.abaId)) retomarConversa(ctx, "profissional");
        } else {
          retomarConversa(ctx, entrada.conversa || "cliente");
        }
        break;
      case "sistema":
        sistema(ctx, entrada);
        break;
      default:
        break;
    }
    for (const c of Object.values(ctx.s.financeiro?.cobrancas || {})) {
      const antes = sessao?.financeiro?.cobrancas?.[c.id];
      if (!antes || c.estado === antes.estado || !["expirada", "cancelada"].includes(c.estado)) continue;
      const assinatura = c.finalidade === "assinatura";
      registrarEvento(ctx, c.estado === "expirada" ? "cobranca_expirada" : "cobranca_cancelada", assinatura ? null : pedidoPorId(ctx, c.objetoId),
        { origem: "automacao", valor: c.valor, cobrancaId: c.id, obrigacaoId: c.obrigacaoId, cicloId: assinatura ? c.objetoId : null,
          finalidade: c.finalidade === "servico" ? "saldo" : c.finalidade, de: antes.estado, para: c.estado, motivo: c.estado === "expirada" ? "prazo" : null });
    }
    const metodo = { acao: "toque", texto: "texto", audio: "audio", flow_concluir: "toque", pagamento: "toque", operacao: "toque" }[entrada.tipo];
    for (const evento of ctx.s.eventos || []) {
      if (Number(evento.id.slice(1)) <= ultimoEvento) continue;
      evento.build = eventosV5.identificarBuild(contexto?.build);
      evento.documento = contexto?.documento || null;
      evento.relogio = contexto?.relogio || null;
      if (ctx.origemEventos === "seed") evento.origem = "seed";
      else if (evento.origem === "participante" && ["demo", "prazos", "sistema"].includes(entrada.tipo)) {
        evento.origem = entrada.tipo === "demo" && entrada.acao !== "simular_resposta" ? "coordenador" : "automacao";
      }
      evento.monotonoMs = contexto?.monotonoMs ?? null;
      if (!evento.metodo && metodo) evento.metodo = metodo;
      if (evento.origem === "participante") {
        const papel = evento.papel || entrada.conversa || ctx.s.aparelho.perspectiva;
        evento.papel = papel;
        evento.persona = papel === "profissional" ? ctx.s.aparelho.perfilProfissional : ctx.s.aparelho.perfilCliente;
      }
      if (["oferta_exibida", "reserva"].includes(evento.tipo) && evento.monotonoMs != null) {
        const inicio = ctx.s.eventos.find((e) => e.tipo === "pedido_criado" && e.pedidoId === evento.pedidoId && e.monotonoMs != null);
        if (inicio && inicio.runId === evento.runId && inicio.documento && inicio.documento === evento.documento && inicio.origem !== "seed") evento.duracaoMs = Math.max(0, evento.monotonoMs - inicio.monotonoMs);
      }
    }
    const rodada = ctx.s.rodada;
    if (!ctx.origemEventos && rodada && ["humano", "ia", "script"].includes(rodada.participante)) {
      const chave = assinaturasV5.chaveCoorte(rodada, ctx.agora);
      const novos = (ctx.s.eventos || []).filter((e) => Number(e.id.slice(1)) > ultimoEvento && e.origem !== "seed");
      if (!ctx.s.assinaturas?.coortes?.[chave] || novos.some((e) =>
        ["habilitacao", "disponibilidade_alterada", "agenda_datas_especiais", "pedido_enviado", "cancelamento", "pro_oferta", "pro_ativacao"].includes(e.tipo))) {
        const oferta = agenda.capacidade(contextoAgenda(ctx));
        const ativos = Object.keys(oferta.porProfissional);
        for (const e of novos) if (e.tipo === "pedido_enviado" && e.profissionalId) ativos.push(e.profissionalId);
        assinaturasV5.observarCoorte(assinaturasV5.garantir(ctx.s), chave, ctx.agora, ativos, novos);
      }
    }
    return fechar(ctx);
  }

  // Estado usado pelos controles de demonstração.
  function estadoDemo(sessao, agora, config = configPadrao, opcoes = {}) {
    const ctx = criarCtx(sessao || criarSessao(), { agora, config, agoraReal: opcoes.agoraReal, abaId: opcoes.abaId });
    const pendente = pendenteMaisRecente(ctx);
    const reservado = reservadoMaisRecente(ctx);
    const perfis = contasDemo.ordem.map((id) => {
      const conta = ctx.s.contas[contasDemo.contaIdDe(id)];
      const materializado = ctx.s.aparelho.materializados.includes(id);
      const fabrica = contasDemo.perfis[id].conta;
      // Perfil de fábrica ainda não aberto: a conta nasce com sessão ativa na primeira abertura.
      const sessao = conta ? contas.estadoSessao(conta, ctx.agoraReal, ctx.config, ctx.abaId) : (fabrica && !materializado ? "nova" : "sem_conta");
      return {
        id, tipo: contasDemo.perfis[id].tipo, nome: contasDemo.perfis[id].nomePerfil, descricao: !conta && fabrica && materializado ? "Conta excluída nesta demonstração" : contasDemo.perfis[id].descricao,
        senhaPropria: Boolean(conta && conta.credencial), sessao,
        situacao: conta && conta.profissional ? conta.profissional.situacao : null,
      };
    });
    const perspectiva = ctx.s.aparelho.perspectiva;
    const ativo = perspectiva === "profissional" ? ctx.s.proMontado : perfilCliente(ctx);
    const contaAtiva = ctx.s.contas[contasDemo.contaIdDe(ativo)];
    const lista = atendimentos(ctx);
    const atual = atendimentoAtual(ctx, lista);
    // Descrição pelo estado real da conta (C9), não pela descrição de fábrica.
    for (const perfil of perfis) {
      const conta = ctx.s.contas[contasDemo.contaIdDe(perfil.id)];
      if (perfil.tipo === "cliente" && conta) perfil.descricao = conta.dadosDigitados || !contasDemo.perfis[perfil.id].conta ? "Cliente com conta" : contasDemo.perfis[perfil.id].descricao;
      if (perfil.tipo === "profissional" && conta && conta.profissional && !conta.profissional.catalogo) {
        perfil.descricao = {
          em_analise: "Cadastro em análise", aprovado: "Prestador aprovado", pendencia: "Cadastro com pendência",
          rejeitado: "Cadastro não aprovado", suspenso: "Cadastro suspenso", inativo: "Cadastro inativo",
        }[conta.profissional.situacao];
      }
      perfil.nomeAtual = nomeDaConta(ctx, contasDemo.contaIdDe(perfil.id)) || perfil.nome;
      perfil.categoria = contasDemo.perfis[perfil.id].categoria || null;
      perfil.genero = contasDemo.perfis[perfil.id].genero;
    }
    return {
      perspectiva,
      perfilCliente: perfilCliente(ctx),
      perfilProfissional: ctx.s.proMontado,
      perfilAtivo: ativo,
      nomeAtivo: nomeDaConta(ctx, contasDemo.contaIdDe(ativo)) || contasDemo.perfis[ativo].nomePerfil,
      tema: ctx.s.aparelho.tema || "auto",
      atendimentos: lista,
      atendimento: atual,
      perfis,
      simular: Boolean(pendente || (reservado && ctx.agora >= reservado.vaga.inicio)),
      modo: ctx.s.aparelho.modo || "moderado",
      rodada: { ...(ctx.s.rodada || {}), eventos: (ctx.s.eventos || []).length },
      avancar: Boolean(reservado),
      reservado: reservado ? { id: reservado.id, inicio: reservado.vaga.inicio } : null,
      sessaoAtiva: contaAtiva ? contas.estadoSessao(contaAtiva, ctx.agoraReal, ctx.config, ctx.abaId) : "sem_conta",
      bloqueada: Boolean(contaAtiva && contaAtiva.bloqueadaAte && contaAtiva.bloqueadaAte > ctx.agoraReal),
      semSenhaPropria: Boolean(contaAtiva && !contaAtiva.credencial),
      podeAprovar: Boolean(perspectiva === "profissional" && contaAtiva && contaAtiva.profissional && contaAtiva.profissional.situacao === "em_analise"),
      podeOcupar: Boolean(vagaEmEspera(ctx)),
    };
  }

  // Verifica os limites do nível A numa mensagem interativa (inclui a de Flow).
  function violacoesNivelA(mensagem) {
    const erros = [];
    if (mensagem.tipo === "botoes" || mensagem.tipo === "template") {
      if (mensagem.acoes.length > LIMITES.BOTOES) erros.push(`${mensagem.id}: mais de 3 botões`);
      for (const item of mensagem.acoes) if (item.titulo.length > LIMITES.TITULO_BOTAO) erros.push(`${mensagem.id}: botão "${item.titulo}" com mais de 20 caracteres`);
    }
    if (mensagem.tipo === "flow") {
      if (mensagem.acoes.length !== 1) erros.push(`${mensagem.id}: Flow sem um único botão de chamada`);
      for (const item of mensagem.acoes) {
        if (item.titulo.length > LIMITES.TITULO_BOTAO) erros.push(`${mensagem.id}: botão de Flow com mais de 20 caracteres`);
        if (/\p{Extended_Pictographic}/u.test(item.titulo)) erros.push(`${mensagem.id}: botão de Flow com emoji`);
      }
    }
    if (mensagem.tipo === "pedido_localizacao" && mensagem.acoes.length !== 1) erros.push(`${mensagem.id}: pedido de localização sem um único botão`);
    if (mensagem.tipo === "lista") {
      if (mensagem.lista.rotulo.length > LIMITES.ROTULO_LISTA) erros.push(`${mensagem.id}: rótulo da lista longo`);
      if (mensagem.acoes.length > LIMITES.LINHAS) erros.push(`${mensagem.id}: mais de 10 linhas`);
      for (const item of mensagem.acoes) {
        if (item.titulo.length > LIMITES.TITULO_LINHA) erros.push(`${mensagem.id}: linha "${item.titulo}" longa`);
        if ((item.descricao || "").length > LIMITES.DESCRICAO_LINHA) erros.push(`${mensagem.id}: descrição de "${item.titulo}" longa`);
      }
    }
    const interativos = ["botoes", "lista", "pedido_localizacao", "template", "flow"].includes(mensagem.tipo) ? 1 : 0;
    if (!interativos && mensagem.acoes.length) erros.push(`${mensagem.id}: ações fora de componente interativo`);
    return erros;
  }

  const dialog = {
    LIMITES, VENCIDA, VENCIDA_PRO, FLOW_ANTIGO, TEXTOS_EMERGENCIA, SEGUNDA_EMERGENCIA, NOME_CURTO,
    FALHA, criarSessao, responder, respostaDeFalha, acaoValida, consultarAcoes, estadoDemo, estadoOperacao, violacoesNivelA,
    fraseStatusSessao: (sessao, contexto) => fraseStatus(criarCtx(sessao, contexto)),
  };

  SeuZe.dialog = dialog;
  if (typeof module === "object" && module.exports) module.exports = dialog;
})(globalThis);
