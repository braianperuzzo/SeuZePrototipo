"use strict";

/*
 * Inicialização, eventos da interface e fila de saída com "digitando…".
 */
(function (root) {
  const SeuZe = root.SeuZe;
  const { config, clock, cenarios, ui } = SeuZe;
  const relogio = clock.relogio;
  relogio.configurarUrl(root.location.search);
  const store = SeuZe.store.criarStore({ relogio, config });

  const $ = (seletor) => document.querySelector(seletor);
  const areaMensagens = $("#mensagens");
  const campo = $("#campo");
  const botaoEnviar = $("#botao-enviar");
  const botaoIrFim = $(".ir-fim");
  const contadorIrFim = $("#ir-fim-contador");
  const menu = $("#menu");
  const arquivo = $("#arquivo");

  let perspectiva = "cliente";
  let silenciado = false;
  let urlsTemporarias = [];
  // Coordenadas só em memória, fora do pedido; nunca vão para URL, armazenamento, console ou rede.
  let posicaoAtual = null;
  const filas = new Map();
  const temporizadores = new Set();
  const elementos = new Map();
  let chaveRenderizada = null;
  let ultimoAutor = null;
  let ultimoDia = null;
  let naoVistas = 0;

  // ---------- Utilidades ----------

  function esperar(funcao, ms) {
    const id = root.setTimeout(() => {
      temporizadores.delete(id);
      funcao();
    }, ms);
    temporizadores.add(id);
    return id;
  }

  function chaveDe(mensagem) {
    return mensagem.conversa === "cliente" ? "cliente" : `pro:${mensagem.profissionalId || "nenhum"}`;
  }

  function chaveVisivel() {
    return perspectiva === "cliente" ? "cliente" : `pro:${store.sessao().proAtivo || "nenhum"}`;
  }

  function tempoDigitacao(texto) {
    const { minimo, porCaractere, maximo } = config.DIGITACAO_MS;
    return Math.min(maximo, minimo + porCaractere * String(texto || "").length);
  }

  function pertoDoFim() {
    return areaMensagens.scrollHeight - areaMensagens.scrollTop - areaMensagens.clientHeight < 120;
  }

  function rolarFim() {
    areaMensagens.scrollTop = areaMensagens.scrollHeight;
    naoVistas = 0;
    botaoIrFim.hidden = true;
    contadorIrFim.hidden = true;
  }

  function mostrarIrFim() {
    botaoIrFim.hidden = false;
    contadorIrFim.hidden = naoVistas === 0;
    contadorIrFim.textContent = String(naoVistas);
    botaoIrFim.setAttribute("aria-label", naoVistas ? `Ir para a última mensagem, ${naoVistas} nova${naoVistas > 1 ? "s" : ""}` : "Ir para a última mensagem");
  }

  // ---------- Renderização por acréscimo ----------

  const eventosMensagem = {
    aoAgir: (mensagemId, acaoId) => processar(store.entrada({ tipo: "acao", mensagemId, acaoId })),
    aoAbrirLista: (mensagemId, origem) => {
      const mensagem = store.mensagem(mensagemId);
      if (!mensagem || mensagem.usada) return;
      ui.folhas.abrirLista(mensagem, (acaoId) => eventosMensagem.aoAgir(mensagemId, acaoId), origem);
    },
    aoVerImagem: (src, alt, origem) => ui.folhas.visualizar(src, alt, origem),
    aoAbrirLocalizacao: (origem) => abrirLocalizacao(origem),
  };

  function anexar(mensagem) {
    const dia = clock.chaveDia(mensagem.em);
    if (dia !== ultimoDia) {
      areaMensagens.appendChild(ui.mensagens.separador(clock.separador(mensagem.em, relogio.agoraMs()), dia));
      ultimoDia = dia;
      ultimoAutor = null;
    }
    const linha = ui.mensagens.criar(mensagem, eventosMensagem);
    if (mensagem.autor !== ultimoAutor) linha.classList.add("primeira");
    ultimoAutor = mensagem.autor;
    const estavaPerto = pertoDoFim();
    areaMensagens.appendChild(linha);
    elementos.set(mensagem.id, linha);
    if (estavaPerto || mensagem.autor !== "ze") {
      rolarFim();
    } else {
      naoVistas += 1;
      mostrarIrFim();
    }
  }

  function refrescar(id) {
    const linha = elementos.get(id);
    const mensagem = store.mensagem(id);
    if (linha && mensagem) ui.mensagens.atualizar(linha, mensagem);
  }

  function renderizarTudo() {
    const chave = chaveVisivel();
    chaveRenderizada = chave;
    areaMensagens.replaceChildren();
    elementos.clear();
    ultimoAutor = null;
    ultimoDia = null;
    const lista = store.sessao().mensagens
      .filter((mensagem) => mensagem.exibida && chaveDe(mensagem) === chave)
      .sort((a, b) => a.ordem - b.ordem);
    for (const mensagem of lista) anexar(mensagem);
    rolarFim();
    atualizarDigitando();
  }

  function atualizarSeparadores() {
    for (const separador of areaMensagens.querySelectorAll(".separador")) {
      const rotulo = clock.separador(clock.dataDaChave(separador.dataset.dia), relogio.agoraMs());
      const texto = separador.firstElementChild;
      if (texto.textContent !== rotulo) texto.textContent = rotulo;
    }
  }

  // ---------- Fila de saída ----------

  function atualizarDigitando() {
    const fila = filas.get(chaveVisivel());
    ui.telas.status(fila && fila.ocupada ? "digitando…" : "Conta comercial");
  }

  function marcarLidas(chave) {
    for (const mensagem of store.sessao().mensagens) {
      if (mensagem.autor !== "ze" && mensagem.exibida && chaveDe(mensagem) === chave && mensagem.status !== "lida") {
        store.status(mensagem.id, "lida");
        refrescar(mensagem.id);
      }
    }
  }

  // Pausa curta antes de o Seu Zé "ler" e começar a digitar, para os tiques passarem por entregue.
  const PAUSA_LEITURA_MS = 700;

  function processarFila(chave) {
    const fila = filas.get(chave);
    if (!fila || fila.ocupada || fila.aguardando || !fila.itens.length) return;
    if (!fila.lida) {
      fila.aguardando = true;
      esperar(() => {
        fila.aguardando = false;
        fila.lida = true;
        processarFila(chave);
      }, PAUSA_LEITURA_MS);
      return;
    }
    fila.ocupada = true;
    const id = fila.itens[0];
    const mensagem = store.mensagem(id);
    marcarLidas(chave);
    atualizarDigitando();
    esperar(() => {
      fila.itens.shift();
      fila.ocupada = false;
      if (!fila.itens.length) fila.lida = false;
      const exibida = store.exibir(id);
      if (exibida && chave === chaveVisivel()) anexar(exibida);
      atualizarDigitando();
      atualizarDemo();
      processarFila(chave);
    }, tempoDigitacao(mensagem ? mensagem.texto : ""));
  }

  function enfileirar(mensagem) {
    const chave = chaveDe(mensagem);
    if (!filas.has(chave)) filas.set(chave, { itens: [], ocupada: false, aguardando: false, lida: false });
    filas.get(chave).itens.push(mensagem.id);
    processarFila(chave);
  }

  function processar(resultado) {
    for (const id of resultado.atualizadas || []) refrescar(id);
    for (const mensagem of resultado.saidas) {
      if (mensagem.autor === "ze") {
        enfileirar(mensagem);
        continue;
      }
      const exibida = store.exibir(mensagem.id);
      store.status(mensagem.id, "enviada");
      if (chaveDe(exibida) === chaveVisivel() && chaveRenderizada === chaveVisivel()) anexar(exibida);
      esperar(() => {
        store.status(mensagem.id, "entregue");
        refrescar(mensagem.id);
      }, 300);
    }
    if (chaveRenderizada !== chaveVisivel()) renderizarTudo();
    atualizarDemo();
  }

  function limparFilas() {
    for (const id of temporizadores) root.clearTimeout(id);
    temporizadores.clear();
    filas.clear();
  }

  // ---------- Campo de mensagem ----------

  function atualizarBotaoEnviar() {
    const temTexto = campo.value.trim().length > 0;
    ui.icone(botaoEnviar, temTexto ? "enviar" : "mic");
    botaoEnviar.setAttribute("aria-label", temTexto ? "Enviar mensagem" : "Mensagem de voz");
    botaoEnviar.classList.toggle("com-texto", temTexto);
  }

  function ajustarAltura() {
    campo.style.height = "auto";
    const linha = parseFloat(root.getComputedStyle(campo).lineHeight) || 20;
    campo.style.height = `${Math.min(campo.scrollHeight, linha * 5 + 4)}px`;
  }

  function enviarTexto() {
    const texto = campo.value;
    if (!texto.trim()) return false;
    campo.value = "";
    ajustarAltura();
    atualizarBotaoEnviar();
    processar(store.entrada({ tipo: "texto", conversa: perspectiva, texto: texto.slice(0, config.LIMITE_MENSAGEM) }));
    return true;
  }

  function inserirNoCampo(texto) {
    const inicio = campo.selectionStart ?? campo.value.length;
    const fim = campo.selectionEnd ?? campo.value.length;
    const novo = `${campo.value.slice(0, inicio)}${texto}${campo.value.slice(fim)}`;
    if (novo.length > config.LIMITE_MENSAGEM) return;
    campo.value = novo;
    campo.selectionStart = campo.selectionEnd = inicio + texto.length;
    ajustarAltura();
    atualizarBotaoEnviar();
    campo.focus();
  }

  // ---------- Localização e fotos ----------

  function enviarLocalizacaoAtual() {
    if (perspectiva === "profissional") {
      processar(store.entrada({ tipo: "localizacao", conversa: "profissional", modo: "atual" }));
      return;
    }
    const falhou = () => processar(store.entrada({ tipo: "localizacao_falhou" }));
    if (!root.isSecureContext || !("geolocation" in navigator)) {
      falhou();
      return;
    }
    navigator.geolocation.getCurrentPosition((posicao) => {
      posicaoAtual = { latitude: posicao.coords.latitude, longitude: posicao.coords.longitude };
      processar(store.entrada({ tipo: "localizacao", conversa: "cliente", modo: "atual", precisao: posicao.coords.accuracy }));
    }, falhou, { timeout: config.TIMEOUT_LOCALIZACAO_MS, enableHighAccuracy: false, maximumAge: 0 });
  }

  function abrirLocalizacao(origem) {
    ui.folhas.abrirLocalizacao({
      aoAtual: enviarLocalizacaoAtual,
      aoRegiao: (regiao) => processar(store.entrada({ tipo: "localizacao", conversa: perspectiva, modo: "regiao", regiao })),
    }, origem);
  }

  function previaFoto(imagem, aoCancelar) {
    ui.folhas.previa(imagem, (legenda) => {
      processar(store.entrada({ tipo: "imagem", conversa: perspectiva, imagem: { src: imagem.src, alt: imagem.alt, legenda } }));
    }, aoCancelar);
  }

  function categoriaAtual() {
    const sessao = store.sessao();
    const pedido = sessao.pedidos.find((item) => item.id === sessao.atualId);
    return pedido ? pedido.categoria : null;
  }

  function abrirGaleria(origem) {
    ui.folhas.abrirGaleria({
      aoExemplo: (imagem) => previaFoto({ src: imagem.src, alt: imagem.alt }),
      aoAparelho: () => arquivo.click(),
    }, origem, categoriaAtual());
  }

  arquivo.addEventListener("change", () => {
    const escolhido = arquivo.files && arquivo.files[0];
    arquivo.value = "";
    if (!escolhido) return;
    if (!/^image\//.test(escolhido.type)) {
      ui.folhas.aviso("Esse arquivo não é uma imagem. Escolha uma foto.");
      return;
    }
    if (escolhido.size > 15 * 1024 * 1024) {
      ui.folhas.aviso("A imagem passa de 15 MB. Escolha uma foto menor.");
      return;
    }
    const url = URL.createObjectURL(escolhido);
    urlsTemporarias.push(url);
    previaFoto({ src: url, alt: "Foto enviada por você" });
  });

  function revogarUrls() {
    for (const url of urlsTemporarias) URL.revokeObjectURL(url);
    urlsTemporarias = [];
  }

  // ---------- Telas ----------

  function resumoConversa() {
    const lista = store.sessao().mensagens.filter((mensagem) => mensagem.exibida && chaveDe(mensagem) === chaveVisivel()).sort((a, b) => a.ordem - b.ordem);
    const ultima = lista[lista.length - 1];
    if (!ultima) return { texto: "", hora: "" };
    let texto = ultima.texto ? ultima.texto.replace(/[*_~]/g, "").split("\n")[0] : "";
    if (ultima.tipo === "imagem") texto = `Foto${ultima.texto ? `: ${ultima.texto}` : ""}`;
    if (ultima.tipo === "localizacao") texto = "Localização";
    if (ultima.autor !== "ze") texto = `Você: ${texto}`;
    return { texto, hora: clock.hora(ultima.em) };
  }

  function fotosDaSessao() {
    return store.sessao().mensagens.filter((mensagem) => mensagem.exibida && mensagem.tipo === "imagem" && mensagem.imagem)
      .map((mensagem) => ({ src: mensagem.imagem.src, alt: mensagem.imagem.alt }));
  }

  function abrirPerfil(origem) {
    ui.telas.abrirPerfil({ fotos: fotosDaSessao(), silenciado, aoSilenciar: (valor) => { silenciado = valor; } }, origem);
  }

  function fecharMenu(devolverFoco) {
    if (menu.hidden) return;
    menu.hidden = true;
    const botao = $('[data-acao="menu"]');
    botao.setAttribute("aria-expanded", "false");
    if (devolverFoco) botao.focus();
  }

  function abrirMenu() {
    menu.hidden = false;
    $('[data-acao="menu"]').setAttribute("aria-expanded", "true");
    menu.querySelector("button").focus();
  }

  const AVISOS = {
    chamadas: "Chamadas não estão disponíveis nesta demonstração.",
    pesquisa: "A pesquisa não está disponível nesta demonstração.",
    camera: "Câmera indisponível nesta demonstração. Use a Galeria.",
    voz: "Mensagens de voz não estão disponíveis nesta demonstração. Digite sua mensagem.",
    documento: "Envio de documentos não está disponível nesta demonstração.",
    audio: "Envio de áudio não está disponível nesta demonstração.",
    contato: "Envio de contatos não está disponível nesta demonstração.",
  };

  const acoesInterface = {
    voltar: () => ui.telas.mostrarLista(resumoConversa(), () => {
      rolarFim();
      $('[data-acao="voltar"]').focus();
    }),
    perfil: (origem) => abrirPerfil(origem),
    video: () => ui.folhas.aviso(AVISOS.chamadas),
    ligar: () => ui.folhas.aviso(AVISOS.chamadas),
    menu: () => (menu.hidden ? abrirMenu() : fecharMenu(true)),
    "menu-dados": (origem) => {
      fecharMenu(false);
      abrirPerfil($('[data-acao="menu"]') || origem);
    },
    "menu-pesquisar": () => {
      fecharMenu(true);
      ui.folhas.aviso(AVISOS.pesquisa);
    },
    "menu-limpar": () => {
      fecharMenu(false);
      ui.folhas.confirmar({
        titulo: "Limpar esta conversa?",
        texto: "As mensagens e o pedido desta demonstração serão apagados, como no Reiniciar.",
        confirmar: "Limpar conversa",
        aoConfirmar: reiniciar,
      }, campo);
    },
    emoji: (origem) => ui.folhas.abrirEmojis(inserirNoCampo, origem),
    anexo: (origem) => ui.folhas.abrirAnexos({
      documento: () => ui.folhas.aviso(AVISOS.documento),
      camera: () => acoesInterface.camera(origem),
      galeria: () => abrirGaleria(origem),
      audio: () => ui.folhas.aviso(AVISOS.audio),
      localizacao: () => abrirLocalizacao(origem),
      contato: () => ui.folhas.aviso(AVISOS.contato),
    }, origem),
    camera: (origem) => {
      ui.folhas.aviso(AVISOS.camera);
      abrirGaleria(origem);
    },
    enviar: () => {
      if (!enviarTexto()) ui.folhas.aviso(AVISOS.voz);
      campo.focus();
    },
    "ir-fim": () => {
      rolarFim();
      campo.focus();
    },
    "demo-abrir": (origem) => ui.demo.abrirFolha(origem),
  };

  document.addEventListener("click", (evento) => {
    const alvo = evento.target.closest("[data-acao]");
    if (alvo && acoesInterface[alvo.dataset.acao]) {
      acoesInterface[alvo.dataset.acao](alvo);
      return;
    }
    if (!menu.hidden && !evento.target.closest("#menu")) fecharMenu(false);
  });

  menu.addEventListener("keydown", (evento) => {
    const itens = [...menu.querySelectorAll("button")];
    const posicao = itens.indexOf(document.activeElement);
    if (evento.key === "Escape") {
      evento.preventDefault();
      fecharMenu(true);
    } else if (evento.key === "ArrowDown" || evento.key === "ArrowUp") {
      evento.preventDefault();
      const passo = evento.key === "ArrowDown" ? 1 : -1;
      itens[(posicao + passo + itens.length) % itens.length].focus();
    } else if (evento.key === "Tab") {
      fecharMenu(false);
    }
  });

  campo.addEventListener("input", () => {
    ajustarAltura();
    atualizarBotaoEnviar();
  });

  campo.addEventListener("keydown", (evento) => {
    if (evento.key !== "Enter" || evento.shiftKey || evento.isComposing) return;
    evento.preventDefault();
    enviarTexto();
  });

  $("#compositor").addEventListener("submit", (evento) => {
    evento.preventDefault();
    enviarTexto();
  });

  areaMensagens.addEventListener("scroll", () => {
    if (pertoDoFim()) {
      naoVistas = 0;
      botaoIrFim.hidden = true;
    } else {
      mostrarIrFim();
    }
  }, { passive: true });

  // ---------- Demonstração ----------

  function atualizarDemo() {
    const estado = store.estadoDemo();
    ui.demo.atualizar({
      perspectiva,
      simular: estado.simular,
      avancar: estado.avancar,
      relogio: relogio.simulado() ? clock.rotuloRelogio(relogio.agoraMs()) : null,
      versao: typeof root.SEUZE_VERSAO === "string" && root.SEUZE_VERSAO ? root.SEUZE_VERSAO : "local",
    });
  }

  function trocarPerspectiva(nova) {
    if (perspectiva === nova) return;
    perspectiva = nova;
    $("#tela-lista").hidden = true;
    $("#tela-conversa").hidden = false;
    renderizarTudo();
    atualizarDemo();
  }

  function zerar() {
    limparFilas();
    ui.folhas.fecharTudo();
    fecharMenu(false);
    revogarUrls();
    posicaoAtual = null;
    $("#tela-lista").hidden = true;
    $("#tela-conversa").hidden = false;
  }

  function reiniciar() {
    zerar();
    relogio.reiniciar();
    store.reiniciar();
    perspectiva = "cliente";
    campo.value = "";
    ajustarAltura();
    atualizarBotaoEnviar();
    renderizarTudo();
    atualizarDemo();
    campo.focus();
  }

  function carregarCenario(id) {
    zerar();
    const montado = cenarios.montar(id, { config });
    if (montado.relogio === null) relogio.reiniciar();
    else relogio.definirCenario(montado.relogio);
    store.carregar(montado.sessao);
    perspectiva = montado.perspectiva;
    campo.value = montado.rascunho;
    ajustarAltura();
    atualizarBotaoEnviar();
    renderizarTudo();
    atualizarDemo();
    campo.focus();
  }

  ui.demo.iniciar({
    cliente: () => trocarPerspectiva("cliente"),
    profissional: () => trocarPerspectiva("profissional"),
    cenarios: (origem) => ui.demo.abrirCenarios(origem),
    reiniciar,
    simular: () => processar(store.entrada({ tipo: "demo", acao: "simular_resposta" })),
    avancar: () => {
      const estado = store.estadoDemo();
      if (!estado.reservado) return;
      relogio.avancarPara(estado.reservado.inicio + 2 * 60 * clock.MINUTO);
      processar(store.entrada({ tipo: "demo", acao: "avancar_servico" }));
    },
    carregarCenario,
  });

  // ---------- Teclado virtual ----------

  if (root.visualViewport) {
    root.visualViewport.addEventListener("resize", () => {
      const viewport = root.visualViewport;
      const estavaPerto = pertoDoFim();
      if (viewport.scale === 1 && root.innerHeight - viewport.height > 65) {
        document.body.style.setProperty("--altura-util", `${Math.round(viewport.height)}px`);
      } else {
        document.body.style.removeProperty("--altura-util");
      }
      if (estavaPerto) rolarFim();
    });
  }

  root.setInterval(() => {
    atualizarSeparadores();
    atualizarDemo();
  }, 30000);

  // ---------- Início ----------

  ui.icone($('[data-acao="voltar"]'), "voltar");
  ui.icone($('[data-acao="video"]'), "video");
  ui.icone($('[data-acao="ligar"]'), "ligar");
  ui.icone($('[data-acao="menu"]'), "menu");
  ui.icone($('[data-acao="emoji"]'), "emoji");
  ui.icone($('[data-acao="anexo"]'), "anexo");
  ui.icone($('[data-acao="camera"]'), "camera");
  ui.icone(botaoIrFim.appendChild(document.createElement("span")), "baixo");
  ui.folhas.iniciar(campo);
  ui.telas.configurarAvatar(config);
  atualizarBotaoEnviar();
  renderizarTudo();
  atualizarDemo();

  // Ganchos somente para inspeção nos testes automatizados (sem dados pessoais).
  SeuZe.app = {
    perspectiva: () => perspectiva,
    sessao: () => store.sessao(),
    temPosicao: () => posicaoAtual !== null,
    urlsTemporarias: () => urlsTemporarias.length,
    filasVazias: () => [...filas.values()].every((fila) => !fila.itens.length),
  };
})(globalThis);
