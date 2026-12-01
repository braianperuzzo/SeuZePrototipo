"use strict";

/*
 * Controles de demonstração, fora da interface do WhatsApp (seção 6 da v4).
 *
 * - Faixa de identificação: "Cliente · Bruno" ou "Profissional · Joana", o
 *   atalho ⇄ para a outra parte do atendimento atual e o botão "Demo ▾".
 * - Painel: folha inferior no celular; folha lateral à direita da moldura no
 *   desktop, sem cobrir o WhatsApp. Fecha por Fechar, Esc ou clique fora.
 *
 * Ordem do painel (6.4): Atendimento atual; Perspectiva e conta; Aparência;
 * Cenários; Avançado (recolhido). Nada aqui aplica regra de negócio: cada
 * botão chama uma ação do app, que vira uma entrada do diálogo.
 */
(function (root) {
  const SeuZe = root.SeuZe;
  const ui = SeuZe.ui;
  const { el } = ui.mensagens;

  let acoes = null;
  let estado = {
    perspectiva: "cliente", perfis: [], perfilCliente: "bruno", perfilProfissional: "lia", perfilAtivo: "bruno", nomeAtivo: "Bruno Lima",
    tema: "auto", atendimentos: [], atendimento: null, sessaoAtiva: "sem_conta", bloqueada: false, podeAprovar: false, podeOcupar: false,
    relogio: null, versao: "local",
  };
  const filtro = { busca: "", area: "" };
  let assinaturaCorpo = "";

  const SESSAO = { ativa: "sessão ativa", expirada: "sessão expirada", encerrada: "sessão encerrada", bloqueada: "acesso bloqueado", sem_conta: "sem conta", nova: "sessão ativa ao abrir", outra_aba: "sessão em outra aba" };
  const SESSAO_VISIVEL = new Set(["expirada", "encerrada", "bloqueada", "outra_aba"]);
  const AREAS = [["", "Todas as áreas"], ["hidraulica", "Hidráulica"], ["eletricidade", "Eletricidade"], ["reparos", "Pequenos reparos"]];

  function painel() {
    return document.getElementById("demo-painel");
  }

  function desktop() {
    return root.matchMedia("(min-width: 720px)").matches;
  }

  const artigo = (genero) => (genero === "f" ? "a" : "o");
  const daDo = (genero) => (genero === "f" ? "da" : "do");
  const paraO = (genero) => (genero === "f" ? "para a" : "para o");

  // Rótulo do atalho ⇄ na perspectiva atual.
  function rotuloAlternar(atual) {
    if (!atual || estado.perspectiva === "operacao") return null;
    if (estado.perspectiva === "cliente") {
      if (!atual.profissionalPerfil) return null;
      return { curto: atual.profissionalPrimeiro, longo: `Abrir conversa ${daDo(atual.profissionalGenero)} ${atual.profissionalPrimeiro}` };
    }
    if (!atual.clientePerfil) return null;
    return { curto: atual.clientePrimeiro, longo: `Voltar ${paraO(atual.clienteGenero)} ${atual.clientePrimeiro}` };
  }

  function botao(rotulo, acao, opcoes = {}) {
    const item = el("button", `demo-botao ${opcoes.classe || ""}`.trim(), rotulo);
    item.type = "button";
    item.addEventListener("click", () => executar(acao, opcoes.valor, item));
    if (opcoes.desabilitado) item.disabled = true;
    if (opcoes.pressionado !== undefined) item.setAttribute("aria-pressed", String(opcoes.pressionado));
    return item;
  }

  function grupo(titulo, classe = "") {
    const caixa = el("section", `painel-grupo ${classe}`.trim());
    caixa.setAttribute("aria-label", titulo);
    caixa.appendChild(el("h3", "painel-grupo-titulo", titulo));
    return caixa;
  }

  // No celular, toda ação (menos o tema) fecha a folha, para a pessoa ver o resultado na conversa.
  const MANTEM_ABERTO = new Set(["tema", "modo", "ambiente", "participante", "provedor"]);

  function executar(acao, valor, origem) {
    if (!acoes || !acoes[acao]) return;
    if (!desktop() && !MANTEM_ABERTO.has(acao) && painel().open) {
      fechar();
    }
    acoes[acao](valor, origem);
  }

  // ---------- Grupos ----------

  function grupoAtendimento() {
    const atual = estado.atendimento;
    if (!atual && !estado.atendimentos.length) return null;
    const caixa = grupo("Atendimento atual");
    if (atual) {
      const cartao = el("div", "cartao-atendimento");
      cartao.appendChild(el("p", "cartao-atendimento-titulo", `${atual.clienteNome} pediu ${paraO(atual.profissionalGenero)} ${atual.profissionalNome}`));
      cartao.appendChild(el("p", "cartao-atendimento-detalhe", `${atual.servico}${atual.quando ? `, ${atual.quando}` : ""} · ${atual.situacao}`));
      const botoes = el("div", "painel-botoes");
      const alternar = rotuloAlternar(atual);
      if (alternar) botoes.appendChild(botao(alternar.longo, "alternar", { classe: "principal" }));
      // No modo individual o motor já responde sozinho pela outra parte; o botão sairia em duplicidade.
      if (estado.perspectiva === "cliente" && estado.modo !== "individual") {
        const simular = botao(`Simular resposta ${daDo(atual.profissionalGenero)} ${atual.profissionalPrimeiro}`, "simular", { valor: atual.id, desabilitado: !atual.podeSimular });
        botoes.appendChild(simular);
      }
      botoes.appendChild(botao("Avançar para depois do serviço", "avancar", { valor: atual.id, desabilitado: !atual.podeAvancar }));
      cartao.appendChild(botoes);
      if (estado.perspectiva === "cliente" && estado.modo === "individual") {
        cartao.appendChild(el("span", "demo-explica", "Modo individual: a outra parte responde sozinha."));
      } else if (estado.perspectiva === "cliente" && !atual.podeSimular) {
        cartao.appendChild(el("span", "demo-explica", atual.estado === "reserved" ? "A conclusão abre depois do horário do serviço." : "Disponível enquanto o pedido aguarda resposta."));
      }
      if (!atual.podeAvancar) cartao.appendChild(el("span", "demo-explica", "Avançar abre depois da confirmação do cliente."));
      caixa.appendChild(cartao);
    }
    if (estado.atendimentos.length > 1 || (estado.atendimentos.length && !atual)) {
      const campo = el("label", "demo-campo");
      campo.appendChild(el("span", null, "Escolher outro atendimento"));
      const seletor = el("select");
      for (const item of estado.atendimentos) {
        const opcao = el("option", null, `${item.clientePrimeiro} → ${item.profissionalPrimeiro} · ${item.servico} · ${item.situacao}`);
        opcao.value = item.id;
        opcao.selected = Boolean(atual && atual.id === item.id);
        seletor.appendChild(opcao);
      }
      if (!atual) {
        const vazio = el("option", null, "Escolha");
        vazio.value = "";
        vazio.selected = true;
        seletor.insertBefore(vazio, seletor.firstChild);
      }
      seletor.addEventListener("change", () => {
        if (seletor.value) executar("atendimento", seletor.value, seletor);
      });
      campo.appendChild(seletor);
      caixa.appendChild(campo);
    }
    return caixa;
  }

  function detalhePerfil(perfil) {
    return SESSAO_VISIVEL.has(perfil.sessao) ? `${perfil.descricao} · ${SESSAO[perfil.sessao]}` : perfil.descricao;
  }

  function botaoPerfil(perfil) {
    const ativo = perfil.id === (perfil.tipo === "cliente" ? estado.perfilCliente : estado.perfilProfissional) && estado.perspectiva === perfil.tipo;
    const item = el("button", "demo-perfil");
    item.type = "button";
    item.setAttribute("aria-pressed", String(ativo));
    const textos = el("span", "demo-perfil-textos");
    const detalhe = detalhePerfil(perfil);
    textos.appendChild(el("span", "demo-perfil-nome", perfil.nomeAtual || perfil.nome));
    textos.appendChild(el("span", "demo-perfil-detalhe", detalhe));
    item.appendChild(textos);
    // V5: nenhuma senha aparece aqui; só se a conta tem senha própria.
    const marcaAcesso = perfil.senhaPropria ? "com senha" : "";
    if (marcaAcesso) item.appendChild(el("span", "demo-perfil-pin", marcaAcesso));
    item.setAttribute("aria-label", `${perfil.nomeAtual || perfil.nome}, ${detalhe}${marcaAcesso ? `, ${marcaAcesso}` : ""}`);
    item.addEventListener("click", () => executar("perfil", perfil.id, item));
    const linha = el("li");
    linha.appendChild(item);
    return linha;
  }

  function listaProfissionais() {
    const lista = el("ul", "lista-perfis rolavel");
    lista.id = "demo-lista-profissionais";
    const termo = filtro.busca.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
    const visiveis = estado.perfis.filter((perfil) => perfil.tipo === "profissional"
      && (!filtro.area || perfil.categoria === filtro.area || !perfil.categoria)
      && (!termo || (perfil.nomeAtual || perfil.nome).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().includes(termo)));
    for (const perfil of visiveis) lista.appendChild(botaoPerfil(perfil));
    if (!visiveis.length) lista.appendChild(el("li", "painel-nota", "Nenhum profissional encontrado."));
    return lista;
  }

  function grupoPerfis() {
    const caixa = grupo("Testar como");
    caixa.appendChild(el("p", "painel-nota", "Escolha o papel e o perfil para testar a conversa."));
    const segmentos = el("div", "demo-segmentos");
    segmentos.setAttribute("role", "group");
    segmentos.setAttribute("aria-label", "Papel na conversa");
    segmentos.appendChild(botao("Cliente", "cliente", { pressionado: estado.perspectiva === "cliente" }));
    segmentos.appendChild(botao("Profissional", "profissional", { pressionado: estado.perspectiva === "profissional" }));
    caixa.appendChild(segmentos);
    caixa.appendChild(el("h4", "painel-subtitulo", "Clientes"));
    const clientes = el("ul", "lista-perfis");
    for (const perfil of estado.perfis.filter((item) => item.tipo === "cliente")) clientes.appendChild(botaoPerfil(perfil));
    caixa.appendChild(clientes);
    caixa.appendChild(el("h4", "painel-subtitulo", "Profissionais"));
    const filtros = el("div", "demo-filtros");
    const busca = el("label", "demo-campo");
    busca.appendChild(el("span", null, "Buscar por nome"));
    const entrada = el("input");
    entrada.type = "search";
    entrada.id = "demo-busca-profissional";
    entrada.placeholder = "Digite um nome";
    entrada.autocomplete = "off";
    entrada.value = filtro.busca;
    entrada.setAttribute("aria-controls", "demo-lista-profissionais");
    busca.appendChild(entrada);
    filtros.appendChild(busca);
    const area = el("label", "demo-campo");
    area.appendChild(el("span", null, "Área"));
    const seletor = el("select");
    seletor.id = "demo-area-profissional";
    seletor.setAttribute("aria-controls", "demo-lista-profissionais");
    for (const [valor, rotulo] of AREAS) {
      const opcao = el("option", null, rotulo);
      opcao.value = valor;
      opcao.selected = filtro.area === valor;
      seletor.appendChild(opcao);
    }
    area.appendChild(seletor);
    filtros.appendChild(area);
    caixa.appendChild(filtros);
    let lista = listaProfissionais();
    caixa.appendChild(lista);
    const refazer = () => {
      const nova = listaProfissionais();
      lista.replaceWith(nova);
      lista = nova;
    };
    entrada.addEventListener("input", () => {
      filtro.busca = entrada.value;
      refazer();
    });
    seletor.addEventListener("change", () => {
      filtro.area = seletor.value;
      refazer();
    });
    return caixa;
  }

  function grupoOperacao() {
    const caixa = grupo("Operação ZeTech");
    caixa.appendChild(el("p", "painel-nota", "Painel da equipe para cadastros, ocorrências e repasses."));
    const segmentos = el("div", "demo-segmentos um");
    segmentos.appendChild(botao("Operação", "operacao", { pressionado: estado.perspectiva === "operacao" }));
    caixa.appendChild(segmentos);
    return caixa;
  }

  function grupoAparencia() {
    const caixa = grupo("Aparência");
    const segmentos = el("div", "demo-segmentos tres");
    segmentos.setAttribute("role", "group");
    segmentos.setAttribute("aria-label", "Tema");
    for (const [valor, rotulo] of [["claro", "Claro"], ["escuro", "Escuro"], ["auto", "Automático"]]) {
      segmentos.appendChild(botao(rotulo, "tema", { valor, pressionado: estado.tema === valor }));
    }
    caixa.appendChild(segmentos);
    return caixa;
  }

  function grupoReinicio() {
    const caixa = grupo("Reiniciar teste");
    caixa.appendChild(el("p", "painel-nota", "Restaurar volta aos perfis iniciais. Encerrar apaga tudo neste navegador."));
    const botoes = el("div", "demo-segmentos");
    botoes.appendChild(botao("Restaurar demonstração", "restaurar"));
    botoes.appendChild(botao("Encerrar teste", "encerrar_teste"));
    caixa.appendChild(botoes);
    return caixa;
  }

  function botaoCenario(cenario) {
    const item = el("button", "demo-cenario");
    item.type = "button";
    item.appendChild(el("span", "demo-cenario-titulo", cenario.titulo));
    item.appendChild(el("span", "demo-cenario-descricao", cenario.descricao));
    item.addEventListener("click", () => executar("cenario", cenario.id, item));
    return item;
  }

  function grupoAvancado() {
    const caixa = el("details", "painel-grupo painel-avancado");
    caixa.id = "demo-avancado";
    if (painel()._avancadoAberto) caixa.open = true;
    caixa.addEventListener("toggle", () => { painel()._avancadoAberto = caixa.open; });
    caixa.appendChild(el("summary", null, "Ferramentas avançadas de teste"));
    caixa.appendChild(grupoOperacao());

    caixa.appendChild(el("h4", "painel-subtitulo", "Cenários predefinidos"));
    caixa.appendChild(el("p", "painel-nota", "Carregam um ponto pronto da conversa para demonstração ou teste."));
    const principais = el("div", "lista-cenarios");
    for (const cenario of SeuZe.cenarios.principais) principais.appendChild(botaoCenario(cenario));
    caixa.appendChild(principais);
    caixa.appendChild(el("h4", "painel-subtitulo", "Mais cenários"));
    const mais = el("div", "lista-cenarios");
    for (const cenario of SeuZe.cenarios.mais) mais.appendChild(botaoCenario(cenario));
    caixa.appendChild(mais);

    // No grupo Avançado, o que não vale no estado atual fica oculto (6.4).
    const sessao = [];
    if (estado.sessaoAtiva === "ativa") sessao.push(botao("Expirar sessão agora", "expirar"));
    sessao.push(botao("Avançar 24 h", "avancar24"));
    if (estado.bloqueada) sessao.push(botao("Desbloquear acesso", "desbloquear"));
    // Perfil de fábrica, que não tem senha própria: o coordenador restaura o acesso (D5).
    if (estado.sessaoAtiva !== "ativa" && estado.sessaoAtiva !== "sem_conta" && estado.semSenhaPropria) sessao.push(botao("Restaurar acesso", "restaurar_acesso"));
    caixa.appendChild(el("h4", "painel-subtitulo", "Sessão e relógio"));
    const linhaSessao = el("div", "painel-botoes");
    sessao.forEach((item) => linhaSessao.appendChild(item));
    caixa.appendChild(linhaSessao);

    caixa.appendChild(el("h4", "painel-subtitulo", "Provedor de teste"));
    const modosProvedor = el("div", "painel-botoes");
    for (const [valor, titulo] of [["automatico", "Confirmar normalmente"], ["pausado", "Pausar confirmações"], ["falhar_pagamento", "Falhar pagamento"], ["falhar_repasse", "Falhar repasse"]]) {
      modosProvedor.appendChild(botao(titulo, "provedor", { valor, pressionado: (estado.rodada?.provedor || "automatico") === valor }));
    }
    caixa.appendChild(modosProvedor);

    const profissionais = [];
    if (estado.podeAprovar) profissionais.push(botao("Aprovar cadastro (simulado)", "aprovar"));
    if (estado.podeOcupar) profissionais.push(botao("Ocupar o horário escolhido (simulado)", "ocupar"));
    if (profissionais.length) {
      caixa.appendChild(el("h4", "painel-subtitulo", "Profissionais"));
      const linha = el("div", "painel-botoes");
      profissionais.forEach((item) => linha.appendChild(item));
      caixa.appendChild(linha);
    }

    const rodada = estado.rodada || {};
    caixa.appendChild(el("h4", "painel-subtitulo", "Rodada e evidências (CSV)"));
    caixa.appendChild(el("p", "painel-nota", `Rodada ${rodada.runId || "R0001"} · ${rodada.eventos || 0} eventos registrados`));
    caixa.appendChild(el("h4", "painel-subtitulo", "Modo"));
    const modos = el("div", "demo-segmentos");
    modos.appendChild(botao("Individual", "modo", { valor: "individual", pressionado: estado.modo === "individual" }));
    modos.appendChild(botao("Moderado", "modo", { valor: "moderado", pressionado: estado.modo !== "individual" }));
    caixa.appendChild(modos);
    caixa.appendChild(el("p", "painel-nota", estado.modo === "individual"
      ? "Individual: você usa um lado e a outra parte responde sozinha."
      : "Moderado: você controla cada lado da conversa manualmente."));
    caixa.appendChild(el("h4", "painel-subtitulo", "Ambiente"));
    const ambientes = el("div", "demo-segmentos");
    for (const [id, rotulo] of [["RS", "RS · Braian"], ["SC", "SC · Tafarel"], ["PR", "PR · Victor"]]) {
      ambientes.appendChild(botao(rotulo, "ambiente", { valor: id, pressionado: rodada.ambiente === id }));
    }
    caixa.appendChild(ambientes);
    caixa.appendChild(el("h4", "painel-subtitulo", "Quem participa"));
    const participantes = el("div", "demo-segmentos");
    for (const [id, rotulo] of [["humano", "Pessoa"], ["ia", "Agente"], ["script", "Roteiro"]]) {
      participantes.appendChild(botao(rotulo, "participante", { valor: id, pressionado: (rodada.participante || "humano") === id }));
    }
    caixa.appendChild(participantes);
    const linhaObs = el("div", "painel-botoes");
    for (const [valor, rotulo] of [["assistencia", "Registrar ajuda"], ["objecao", "Registrar objeção"], ["abandono-dificuldade", "Abandono por dificuldade"], ["abandono-tempo", "Abandono por tempo"], ["abandono-outro", "Abandono por outro motivo"]]) {
      linhaObs.appendChild(botao(rotulo, "observacao", { valor }));
    }
    linhaObs.appendChild(botao("Exportar eventos (CSV)", "exportar"));
    caixa.appendChild(linhaObs);

    caixa.appendChild(el("h4", "painel-subtitulo", "Interface e informações"));
    const dados = el("div", "painel-botoes");
    dados.appendChild(botao("Reiniciar interface", "reiniciar"));
    caixa.appendChild(dados);
    const info = el("div", "demo-info");
    if (estado.relogio) info.appendChild(el("span", null, `Relógio simulado: ${estado.relogio}`));
    info.appendChild(el("span", null, `Versão ${estado.versao}`));
    info.appendChild(el("span", null, `Perfil ativo: ${estado.nomeAtivo} · ${SESSAO[estado.sessaoAtiva] || ""}`));
    info.appendChild(el("span", "demo-aviso-fixo", "Protótipo acadêmico · dados fictícios · entendimento simulado por regras"));
    caixa.appendChild(info);
    return caixa;
  }

  // ---------- Painel ----------

  function corpo() {
    const caixa = el("div", "painel-corpo");
    const atendimento = grupoAtendimento();
    if (atendimento) caixa.appendChild(atendimento);
    caixa.appendChild(grupoPerfis());
    caixa.appendChild(grupoAparencia());
    caixa.appendChild(grupoReinicio());
    caixa.appendChild(grupoAvancado());
    return caixa;
  }

  function montar() {
    const dialogo = painel();
    const cabecalho = el("header", "painel-cabecalho");
    const titulo = el("h2", "painel-titulo", "Demonstração");
    titulo.id = "demo-painel-titulo";
    cabecalho.appendChild(titulo);
    const fecharBotao = el("button", "icone-botao");
    fecharBotao.type = "button";
    fecharBotao.setAttribute("aria-label", "Fechar controles de demonstração");
    ui.icone(fecharBotao, "fechar");
    fecharBotao.addEventListener("click", () => fechar(true));
    cabecalho.appendChild(fecharBotao);
    dialogo.replaceChildren(cabecalho, corpo());
    assinaturaCorpo = assinatura();
  }

  // Só refaz o corpo quando algo que ele mostra mudou, para não roubar o foco nem a rolagem.
  function assinatura() {
    return JSON.stringify([estado.perspectiva, estado.perfilCliente, estado.perfilProfissional, estado.tema, estado.modo, estado.atendimento,
      estado.atendimentos.map((item) => [item.id, item.situacao]), estado.perfis.map((perfil) => [perfil.id, perfil.sessao, perfil.descricao, perfil.senhaPropria, perfil.nomeAtual]),
      estado.rodada?.ambiente, estado.rodada?.participante, estado.rodada?.provedor, estado.rodada?.eventos,
      estado.sessaoAtiva, estado.bloqueada, estado.podeAprovar, estado.podeOcupar, estado.relogio, estado.versao]);
  }

  function refazerCorpo() {
    const dialogo = painel();
    const antigo = dialogo.querySelector(".painel-corpo");
    if (!antigo) return;
    const rolagem = antigo.scrollTop;
    const focadoId = document.activeElement && dialogo.contains(document.activeElement) ? document.activeElement.id : null;
    const novo = corpo();
    antigo.replaceWith(novo);
    novo.scrollTop = rolagem;
    if (focadoId) {
      const alvo = document.getElementById(focadoId);
      if (alvo) alvo.focus({ preventScroll: true });
    }
    assinaturaCorpo = assinatura();
  }

  function abrir(origem) {
    const dialogo = painel();
    montar();
    dialogo._origem = origem || document.getElementById("barra-demo-abrir");
    if (desktop()) dialogo.show();
    else dialogo.showModal();
    document.getElementById("barra-demo-abrir").setAttribute("aria-expanded", "true");
    const titulo = dialogo.querySelector(".icone-botao");
    if (titulo) titulo.focus({ preventScroll: true });
  }

  function fechar(devolverFoco = false) {
    const dialogo = painel();
    if (!dialogo.open) return;
    dialogo.close();
    document.getElementById("barra-demo-abrir").setAttribute("aria-expanded", "false");
    if (devolverFoco && dialogo._origem && document.contains(dialogo._origem)) dialogo._origem.focus();
  }

  function alternarPainel(origem) {
    if (painel().open) fechar(true);
    else abrir(origem);
  }

  // ---------- Faixa de identificação ----------

  function pintarBarra() {
    const quem = document.getElementById("barra-demo-quem");
    const papel = estado.perspectiva === "operacao" ? "Operação" : estado.perspectiva === "profissional" ? "Profissional" : "Cliente";
    const nome = estado.perspectiva === "operacao" ? "Equipe ZeTech" : (estado.nomeAtivo || "");
    quem.replaceChildren(
      el("span", "papel", `${papel} · `),
      el("span", "nome-curto", nome.split(" ")[0]),
      el("span", "nome-completo", nome),
    );
    quem.parentElement.setAttribute("aria-label", `${papel}: ${nome}`);
    const alternar = document.getElementById("barra-demo-alternar");
    const rotulo = rotuloAlternar(estado.atendimento);
    alternar.hidden = !rotulo;
    if (rotulo) {
      alternar.setAttribute("aria-label", rotulo.longo);
      alternar.title = rotulo.longo;
      document.getElementById("barra-demo-alternar-rotulo").textContent = rotulo.curto;
    }
  }

  function atualizar(novo) {
    estado = { ...estado, ...novo };
    pintarBarra();
    if (painel().open && assinatura() !== assinaturaCorpo) refazerCorpo();
  }

  function iniciar(funcoes) {
    acoes = funcoes;
    const dialogo = painel();
    ui.icone(document.querySelector(".barra-demo-icone"), "contato");
    // Esc fecha nos dois modos; no desktop (não modal), também o clique fora do painel e da faixa.
    dialogo.addEventListener("cancel", (evento) => {
      evento.preventDefault();
      fechar(true);
    });
    document.addEventListener("keydown", (evento) => {
      if ((evento.key === "Escape" || evento.key === "Esc") && dialogo.open && !document.querySelector("dialog[open]:not(#demo-painel)")) {
        evento.preventDefault();
        fechar(true);
      }
    });
    document.addEventListener("click", (evento) => {
      if (!dialogo.open || !desktop()) return;
      if (dialogo.contains(evento.target) || evento.target.closest("#barra-demo") || evento.target.closest("dialog")) return;
      fechar(false);
    });
    dialogo.addEventListener("click", (evento) => {
      // Celular: toque no fundo escurecido fecha a folha.
      if (evento.target === dialogo && !desktop()) fechar(true);
    });
    pintarBarra();
  }

  ui.demo = { iniciar, atualizar, abrir, fechar, alternarPainel, aberto: () => painel().open };
})(globalThis);
