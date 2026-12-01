"use strict";

// Controles locais para experimentar os canais e preparar avaliações.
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
  let assinaturaCorpo = "";

  const SESSAO = { ativa: "sessão ativa", expirada: "sessão expirada", encerrada: "sessão encerrada", bloqueada: "acesso bloqueado", sem_conta: "sem conta", nova: "sessão ativa ao abrir", outra_aba: "sessão em outra aba" };
  const NOME_AREA = { hidraulica: "Hidráulica", eletricidade: "Eletricidade", reparos: "Pequenos reparos" };

  function painel() {
    return document.getElementById("demo-painel");
  }

  function desktop() {
    return root.matchMedia("(min-width: 720px)").matches;
  }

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
    item.id = `demo-acao-${acao}${opcoes.valor ? "-" + opcoes.valor : ""}`;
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

  // No celular, a folha permanece aberta durante os ajustes da avaliação.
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
    const caixa = dobra("atendimento", "Atendimento atual", true);
    if (atual) {
      const cartao = el("div", "cartao-atendimento");
      cartao.appendChild(el("p", "cartao-atendimento-titulo", `${atual.clienteNome} pediu ${paraO(atual.profissionalGenero)} ${atual.profissionalNome}`));
      cartao.appendChild(el("p", "cartao-atendimento-detalhe", `${atual.servico}${atual.quando ? `, ${atual.quando}` : ""} · ${atual.situacao}`));
      if (estado.perspectiva === "cliente" && estado.modo !== "individual" && atual.podeSimular) {
        cartao.appendChild(botao("Continuar conversa", "simular", { valor: atual.id, classe: "principal" }));
      }
      caixa.appendChild(cartao);
    }
    if (estado.atendimentos.length > 1 || (estado.atendimentos.length && !atual)) {
      const campo = el("label", "demo-campo");
      campo.appendChild(el("span", null, "Escolher outro atendimento"));
      const seletor = el("select");
      seletor.id = "demo-selecionar-atendimento";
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

  function grupoPerfis() {
    const caixa = grupo("Conversar como");
    const segmentos = el("div", "demo-segmentos");
    segmentos.setAttribute("role", "group");
    segmentos.setAttribute("aria-label", "Papel na conversa");
    segmentos.appendChild(botao("Cliente", "cliente", { pressionado: estado.perspectiva === "cliente" }));
    segmentos.appendChild(botao("Profissional", "profissional", { pressionado: estado.perspectiva === "profissional" }));
    caixa.appendChild(segmentos);

    if (estado.perspectiva === "operacao") return caixa;
    const perfis = dobra("contas", "Trocar conta");
    const campo = el("label", "demo-campo");
    campo.appendChild(el("span", null, "Conta"));
    const seletor = el("select");
    seletor.id = "demo-perfil-select";
    seletor.setAttribute("aria-label", "Conta");
    const atual = estado.perfilAtivo;
    for (const perfil of estado.perfis.filter((item) => item.tipo === estado.perspectiva)) {
      const nome = perfil.nomeAtual || perfil.nome;
      const detalhe = perfil.sessao === "sem_conta" ? " · sem cadastro" : perfil.categoria ? ` · ${NOME_AREA[perfil.categoria] || perfil.categoria}` : "";
      const opcao = el("option", null, nome + detalhe);
      opcao.value = perfil.id;
      opcao.selected = perfil.id === atual;
      seletor.appendChild(opcao);
    }
    seletor.addEventListener("change", () => {
      perfis.open = false;
      perfis.querySelector("summary").focus();
      executar("perfil", seletor.value, seletor);
    });
    campo.appendChild(seletor);
    perfis.appendChild(campo);
    caixa.appendChild(perfis);
    return caixa;
  }

  function dobra(id, titulo, categoria = false) {
    const caixa = el("details", "demo-contas");
    caixa.id = `demo-${id}`;
    if (categoria) caixa.name = "categoria-demo";
    const resumo = el("summary", null, titulo);
    resumo.id = `${caixa.id}-titulo`;
    caixa.appendChild(resumo);
    return caixa;
  }

  function seletorCampo(titulo, id, opcoes, valor, mudar) {
    const campo = el("label", "demo-campo");
    campo.appendChild(el("span", null, titulo));
    const seletor = el("select");
    seletor.id = "demo-" + id;
    seletor.setAttribute("aria-label", titulo);
    for (const [chave, rotulo] of opcoes) {
      const opcao = el("option", null, rotulo);
      opcao.value = chave;
      seletor.appendChild(opcao);
    }
    seletor.value = valor;
    seletor.addEventListener("change", () => mudar(seletor.value));
    campo.appendChild(seletor);
    return campo;
  }

  function grupoAparencia() {
    const caixa = dobra("aparencia", "Aparência");
    const temas = el("div", "demo-segmentos tres");
    for (const [valor, rotulo] of [["claro", "Claro"], ["escuro", "Escuro"], ["auto", "Automático"]]) {
      temas.appendChild(botao(rotulo, "tema", { valor, pressionado: estado.tema === valor }));
    }
    caixa.appendChild(temas);
    return caixa;
  }

  function grupoReinicio() {
    const caixa = dobra("reinicio", "Reiniciar demonstração");
    caixa.appendChild(el("p", "painel-nota", "Reiniciar a interface limpa a conversa da tela e mantém contas e pedidos. Restaurar apaga a rodada atual e mantém o tema. Encerrar apaga todas as rodadas e o tema."));
    const botoes = el("div", "painel-botoes");
    botoes.append(botao("Reiniciar interface", "reiniciar"), botao("Restaurar demonstração", "restaurar"), botao("Encerrar teste", "encerrar_teste"));
    caixa.appendChild(botoes);
    return caixa;
  }

  let cenarioEscolhido = SeuZe.cenarios.principais[0].id;
  function grupoCenarios() {
    const caixa = dobra("cenarios", "Cenários de teste", true);
    const campo = el("label", "demo-campo");
    campo.appendChild(el("span", null, "Cenário"));
    const seletor = el("select");
    seletor.id = "demo-cenario";
    seletor.setAttribute("aria-label", "Cenário");
    const apresentacao = new Set(["principal", "novo", "profissional_novo", "profissional_recebido", "pos_servico", "livre"]);
    const destaques = el("optgroup");
    destaques.label = "Para apresentar";
    const testes = el("optgroup");
    testes.label = "Para testar situações específicas";
    for (const item of SeuZe.cenarios.lista) {
      const opcao = el("option", null, item.titulo);
      opcao.value = item.id;
      (apresentacao.has(item.id) ? destaques : testes).appendChild(opcao);
    }
    seletor.append(destaques, testes);
    seletor.value = cenarioEscolhido;
    campo.appendChild(seletor);
    caixa.appendChild(campo);
    const descricao = el("p", "painel-nota");
    const descrever = () => {
      cenarioEscolhido = seletor.value;
      descricao.textContent = SeuZe.cenarios.lista.find((item) => item.id === cenarioEscolhido).descricao;
    };
    seletor.addEventListener("change", descrever);
    descrever();
    const carregar = el("button", "demo-botao", "Carregar cenário");
    carregar.type = "button";
    carregar.addEventListener("click", () => executar("cenario", cenarioEscolhido, carregar));
    caixa.append(descricao, carregar);
    return caixa;
  }

  function grupoSessao() {
    const caixa = dobra("sessao", "Sessão e relógio", true);
    const linha = el("div", "painel-botoes");
    const canalPublico = estado.perspectiva !== "operacao";
    if (canalPublico) {
      if (estado.sessaoAtiva === "ativa") linha.appendChild(botao("Expirar sessão agora", "expirar"));
      if (estado.bloqueada) linha.appendChild(botao("Desbloquear acesso", "desbloquear"));
      if (!["ativa", "sem_conta"].includes(estado.sessaoAtiva) && estado.semSenhaPropria) linha.appendChild(botao("Restaurar acesso", "restaurar_acesso"));
    }
    linha.appendChild(botao("Avançar 24 h", "avancar24"));
    if (estado.atendimento) linha.appendChild(botao("Avançar para depois do serviço", "avancar", { valor: estado.atendimento.id, desabilitado: !estado.atendimento.podeAvancar }));
    const info = el("div", "demo-info");
    if (estado.relogio) info.appendChild(el("span", null, "Relógio simulado: " + estado.relogio));
    info.appendChild(el("span", null, "Versão " + estado.versao));
    if (canalPublico) info.appendChild(el("span", null, `${estado.nomeAtivo} · ${SESSAO[estado.sessaoAtiva] || ""}`));
    caixa.append(linha, info);
    return caixa;
  }

  function grupoAvaliacao() {
    const caixa = dobra("avaliacao", "Configurar avaliação", true);
    const rodada = estado.rodada || {};
    caixa.append(
      seletorCampo("Modo", "modo", [["individual", "Individual"], ["moderado", "Moderado"]], estado.modo, (id) => executar("modo", id)),
      el("p", "painel-nota", estado.modo === "individual" ? "A outra parte responde automaticamente." : "Você controla os dois lados da conversa."),
      seletorCampo("Ambiente", "ambiente", [["", "Sem recorte definido"], ["RS", "RS · Braian"], ["SC", "SC · Tafarel"], ["PR", "PR · Victor"]], rodada.ambiente || "", (id) => executar("ambiente", id)),
      seletorCampo("Quem participa", "participante", [["desconhecido", "Não informado"], ["humano", "Pessoa"], ["ia", "Agente"], ["script", "Roteiro"]], rodada.participante || "desconhecido", (id) => executar("participante", id))
    );
    caixa.querySelector("#demo-ambiente option").disabled = true;
    return caixa;
  }

  function grupoAvancado() {
    const caixa = dobra("avancado", "Recursos avançados");
    const operacao = el("div", "painel-botoes");
    operacao.appendChild(botao("Operação ZeTech", "operacao", { pressionado: estado.perspectiva === "operacao" }));
    if (estado.podeAprovar) operacao.appendChild(botao("Aprovar cadastro", "aprovar"));
    if (estado.podeOcupar) operacao.appendChild(botao("Ocupar o horário escolhido", "ocupar"));
    const pagamento = dobra("pagamentos", "Simulação de pagamentos", true);
    const provedores = el("div", "painel-botoes");
    for (const [valor, titulo] of [["automatico", "Confirmar normalmente"], ["pausado", "Pausar confirmações"], ["falhar_pagamento", "Falhar pagamento"], ["falhar_repasse", "Falhar repasse"], ["falhar_estornar", "Falhar devolução"]]) {
      provedores.appendChild(botao(titulo, "provedor", { valor, pressionado: (estado.rodada?.provedor || "automatico") === valor }));
    }
    pagamento.appendChild(provedores);
    const evidencias = dobra("evidencias", "Registro e exportação", true);
    const obs = el("div", "painel-botoes");
    for (const [valor, rotulo] of [["assistencia", "Registrar ajuda"], ["objecao", "Registrar objeção"], ["abandono-dificuldade", "Abandono por dificuldade"], ["abandono-tempo", "Abandono por tempo"], ["abandono-outro", "Abandono por outro motivo"]]) {
      obs.appendChild(botao(rotulo, "observacao", { valor }));
    }
    evidencias.append(el("p", "painel-nota", `Rodada ${estado.rodada?.runId || "R0001"} · ${estado.rodada?.eventos || 0} eventos`), obs, botao("Exportar eventos (CSV)", "exportar"));
    caixa.append(operacao, grupoCenarios(), grupoSessao(), pagamento, grupoAvaliacao(), evidencias);
    const atendimento = grupoAtendimento();
    if (atendimento) {
      caixa.appendChild(atendimento);
    }
    return caixa;
  }

  // ---------- Painel ----------

  function corpo() {
    const caixa = el("div", "painel-corpo");
    caixa.dataset.papel = estado.perspectiva;
    caixa.appendChild(grupoPerfis());
    caixa.append(grupoAparencia(), grupoReinicio(), grupoAvancado());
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
    for (const aberto of antigo.querySelectorAll("details[open]")) {
      const detalhe = novo.querySelector(`#${aberto.id}`);
      if (detalhe && !(detalhe.id === "demo-contas" && antigo.dataset.papel !== estado.perspectiva)) detalhe.open = true;
    }
    antigo.replaceWith(novo);
    novo.scrollTop = rolagem;
    if (focadoId) {
      const alvo = document.getElementById(focadoId);
      if (alvo && alvo.getClientRects().length) alvo.focus({ preventScroll: true });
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
      if (evento.composedPath().includes(dialogo) || evento.target.closest("#barra-demo") || evento.target.closest("dialog")) return;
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
