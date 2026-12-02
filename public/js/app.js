"use strict";

/*
 * Inicialização, eventos da interface e fila de saída com "digitando…".
 * A interface não chama regras de negócio: toda ação vira uma entrada de
 * dialog.responder (pelo store), que aplica sessão, versões e estados.
 */
(async function (root) {
  const SeuZe = root.SeuZe;
  const { config, clock, cenarios, ui, contasDemo } = SeuZe;
  const relogio = clock.relogio;
  relogio.configurarUrl(root.location.search);
  // V5: IndexedDB transacional; lê a rodada ativa (e migra a V4) antes de montar a conversa.
  const armazenamento = await SeuZe.armazenamento.criarArmazenamento();
  const carregado = await armazenamento.carregar();
  const relogioControlado = root.SEUZE_RELOGIO_KIT === true;
  const build = SeuZe.eventos.identificarBuild(relogioControlado ? root.SEUZE_CANDIDATO_KIT : null)
    || SeuZe.eventos.identificarBuild(root.SEUZE_VERSAO);
  const store = SeuZe.store.criarStore({ relogio, config, armazenamento, carregado, build, relogioControlado, perfilProfissionalInicial: "prestador" });
  // Saídas do Seu Zé esperando a gravação terminar (cada resposta só aparece depois de guardada).
  let aguardandoGravacao = 0;

  const $ = (seletor) => document.querySelector(seletor);
  const areaMensagens = $("#mensagens");
  const campo = $("#campo");
  const botaoEnviar = $("#botao-enviar");
  const botaoIrFim = $(".ir-fim");
  const contadorIrFim = $("#ir-fim-contador");
  const menu = $("#menu");
  const arquivo = $("#arquivo");

  let silenciado = false;
  let urlsTemporarias = [];
  // Coordenadas só em memória, fora do pedido; nunca vão para URL, armazenamento, console ou rede.
  let posicaoAtual = null;
  const filas = new Map();
  const temporizadores = new Set();
  const elementos = new Map();
  const retomadas = new Set();
  let chaveRenderizada = null;
  let ultimoAutor = null;
  let ultimoDia = null;
  let naoVistas = 0;
  let avisoArmazenamento = false;

  // ---------- Utilidades ----------

  function esperar(funcao, ms) {
    const id = root.setTimeout(() => {
      temporizadores.delete(id);
      funcao();
    }, ms);
    temporizadores.add(id);
    return id;
  }

  function aparelho() {
    return store.sessao().aparelho;
  }

  function perspectiva() {
    return aparelho().perspectiva;
  }

  function chaveDe(mensagem) {
    return mensagem.conversa === "cliente" ? `cliente:${mensagem.perfil}` : `pro:${mensagem.profissionalId || "nenhum"}`;
  }

  function chaveVisivel() {
    const dados = aparelho();
    return dados.perspectiva === "cliente" ? `cliente:${dados.perfilCliente}` : `pro:${contasDemo.profissionalIdDe(dados.perfilProfissional)}`;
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

  // ---------- Flows ----------

  function rascunhoProfissional() {
    const sessao = store.sessao();
    return armazenamento.rascunhoProfissional(sessao.rodada.runId, sessao.aparelho.perfilProfissional);
  }

  function abrirFlow(mensagemId, origem) {
    const mensagem = store.mensagem(mensagemId);
    if (!mensagem || !mensagem.flow) return;
    if (!store.consultarAcoes()(mensagem, mensagem.acoes[0])) {
      ui.folhas.aviso("Esse formulário mudou. Use a mensagem mais recente.");
      return;
    }
    const definicao = SeuZe.definicoesFlows.porId(mensagem.flow.id);
    const token = mensagem.flow.token;
    const rascunho = definicao.id === "cadastro_profissional" ? rascunhoProfissional() : null;
    ui.flow.abrir({
      flow: mensagem.flow,
      definicao,
      origem,
      valores: rascunho?.ler(),
      aoRascunho: rascunho?.salvar,
      aoDados: (acao, dados) => store.entrada({ tipo: "flow_dados", flowToken: token, acao, dados }).fluxo,
      aoConcluir: (resposta) => {
        // Senhas (D5): a interface troca a senha pelo verificador antes de o diálogo ver qualquer coisa.
        if (!SeuZe.segredos.CAMPOS_EM_CLARO.some((campo) => resposta[campo] !== undefined)) {
          const limparAoSair = definicao.id === "conta_profissional" && ["encerrar", "excluir"].includes(resposta.acao);
          return concluirFlow(token, resposta, null, limparAoSair ? rascunhoProfissional() : rascunho);
        }
        const conta = mensagem.flow.dadosIniciais.acessoPorEmail
          ? SeuZe.contas.profissionalPorEmail(store.sessao().contas, resposta.email)
          : contaDoPerfilAtivo();
        return SeuZe.segredos.preparar(mensagem.flow.id, resposta, conta).then((preparado) => {
          if (!preparado.ok) return preparado;
          return concluirFlow(token, preparado.resposta, preparado, rascunho);
        });
      },
      aoFechar: () => processar(store.entrada({ tipo: "flow_fechar", flowToken: token })),
      aoTexto: (texto) => enviarTextoDireto(texto),
    });
  }

  function contaDoPerfilAtivo() {
    const sessao = store.sessao();
    const perfil = perspectiva() === "profissional" ? sessao.aparelho.perfilProfissional : sessao.aparelho.perfilCliente;
    return sessao.contas[contasDemo.contaIdDe(perfil)] || null;
  }

  function concluirFlow(token, resposta, preparado, rascunho = null) {
    const resultado = store.entrada({ tipo: "flow_concluir", flowToken: token, resposta });
    if (rascunho && resultado.fluxo?.aplicado) {
      return resultado.gravado.then((gravacao) => {
        if (gravacao?.ok === false) return { ok: false, erro: "Não foi possível confirmar o envio. Volte à conversa para consultar seu cadastro." };
        rascunho.limpar();
        return mostrarConclusaoFlow(resultado, preparado);
      });
    }
    return mostrarConclusaoFlow(resultado, preparado);
  }

  function mostrarConclusaoFlow(resultado, preparado) {
    if (resultado.fluxo && resultado.fluxo.ok) {
      esperar(() => processar(resultado), 0);
      // Código de recuperação: mostrado uma vez, numa folha própria, nunca no chat nem guardado.
      if (preparado && preparado.codigo && resultado.fluxo.aplicado) {
        const codigo = preparado.codigo;
        esperar(() => ui.folhas.codigoRecuperacao(codigo, campo), 0);
      }
      if (preparado && preparado.convidado && resultado.fluxo.aplicado) {
        esperar(() => ui.folhas.aviso("Este navegador não permite proteger a senha aqui. A conta vale só enquanto esta aba estiver aberta."), 0);
      }
    }
    return resultado.fluxo;
  }

  // ---------- Renderização por acréscimo ----------

  const eventosMensagem = {
    aoAbrirCanal: trocarPerspectiva,
    aoAgir: (mensagemId, acaoId) => {
      const mensagem = store.mensagem(mensagemId);
      if (mensagem && chaveDe(mensagem) === chaveVisivel()) processar(store.entrada({ tipo: "acao", mensagemId, acaoId }));
    },
    aoAbrirLista: (mensagemId, origem) => {
      const mensagem = store.mensagem(mensagemId);
      if (!mensagem || mensagem.usada) return;
      ui.folhas.abrirLista(mensagem, (acaoId) => eventosMensagem.aoAgir(mensagemId, acaoId), origem, store.consultarAcoes());
    },
    aoVerImagem: (src, alt, origem) => ui.folhas.visualizar(src, alt, origem),
    aoAbrirLocalizacao: (origem, mensagemId) => abrirLocalizacao(origem, mensagemId),
    aoAbrirPagamento: (cobrancaId, origem) => abrirPagamento(cobrancaId, origem),
    aoAbrirFlow: (mensagemId, origem) => abrirFlow(mensagemId, origem),
  };

  function anexar(mensagem) {
    const dia = clock.chaveDia(mensagem.em);
    if (dia !== ultimoDia) {
      const separador = ui.mensagens.separador(clock.separador(mensagem.em, relogio.agoraMs()), dia);
      if (ultimoDia === null) areaMensagens.prepend(separador);
      else areaMensagens.appendChild(separador);
      ultimoDia = dia;
      ultimoAutor = null;
    }
    const linha = ui.mensagens.criar(mensagem, eventosMensagem, mensagem.acoes.length && store.consultarAcoes());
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
    if (linha && mensagem) ui.mensagens.atualizar(linha, mensagem, mensagem.acoes.length && store.consultarAcoes());
  }

  function atualizarAcoes() {
    const disponivel = store.consultarAcoes();
    for (const mensagem of store.sessao().mensagens) {
      const linha = elementos.get(mensagem.id);
      if (linha && mensagem.acoes.length) ui.mensagens.atualizar(linha, mensagem, disponivel);
    }
  }

  function renderizarTudo() {
    ui.telas.configurarCanal(perspectiva());
    const chave = chaveVisivel();
    chaveRenderizada = chave;
    areaMensagens.replaceChildren(areaMensagens.querySelector(".inicio-conversa"));
    elementos.clear();
    ultimoAutor = null;
    ultimoDia = null;
    // Ao abrir uma conversa, as mensagens já existentes aparecem sem a animação de chegada.
    areaMensagens.classList.add("sem-animacao");
    const lista = store.sessao().mensagens
      .filter((mensagem) => mensagem.exibida && chaveDe(mensagem) === chave)
      .sort((a, b) => a.ordem - b.ordem);
    for (const mensagem of lista) anexar(mensagem);
    rolarFim();
    atualizarDigitando();
    root.requestAnimationFrame(() => areaMensagens.classList.remove("sem-animacao"));
  }

  function atualizarSeparadores() {
    for (const separador of areaMensagens.querySelectorAll(".separador")) {
      const rotulo = clock.separador(clock.dataDaChave(separador.dataset.dia), relogio.agoraMs());
      const texto = separador.firstElementChild;
      if (texto.textContent !== rotulo) texto.textContent = rotulo;
    }
  }

  // ---------- Fila de saída (seção 5.9) ----------

  function atualizarDigitando() {
    const fila = filas.get(chaveVisivel());
    ui.telas.status(fila && fila.ocupada && fila.digitando ? "digitando…" : "Conta comercial");
  }

  function marcarLidas(chave) {
    for (const mensagem of store.sessao().mensagens) {
      if (mensagem.autor !== "ze" && mensagem.autor !== "sistema" && mensagem.exibida && chaveDe(mensagem) === chave && mensagem.status !== "lida") {
        store.status(mensagem.id, "lida");
        refrescar(mensagem.id);
      }
    }
  }

  // "digitando…" antes da primeira mensagem de cada resposta; as seguintes do lote vêm com intervalo curto.
  function processarFila(chave) {
    const fila = filas.get(chave);
    if (!fila || fila.ocupada || fila.aguardando || !fila.itens.length) return;
    const item = fila.itens[0];
    if (item.primeiro && !fila.lida) {
      fila.aguardando = true;
      esperar(() => {
        fila.aguardando = false;
        fila.lida = true;
        processarFila(chave);
      }, config.PAUSA_LEITURA_MS);
      return;
    }
    fila.ocupada = true;
    fila.digitando = item.primeiro;
    const mensagem = store.mensagem(item.id);
    marcarLidas(chave);
    atualizarDigitando();
    const espera = item.primeiro ? tempoDigitacao(mensagem ? mensagem.texto : "") : config.INTERVALO_LOTE_MS;
    esperar(() => {
      if (item.gravacao && !item.gravacao.pronta) {
        // Ainda gravando: mantém o "digitando…" e volta quando a gravação terminar.
        fila.ocupada = false;
        return;
      }
      fila.itens.shift();
      fila.ocupada = false;
      fila.digitando = false;
      if (!fila.itens.length || fila.itens[0].primeiro) fila.lida = false;
      const exibida = item.gravacao?.falhou ? null : store.exibir(item.id);
      if (exibida && chave === chaveVisivel()) anexar(exibida);
      atualizarDigitando();
      atualizarDemo();
      processarFila(chave);
    }, espera);
  }

  // V5: cada item sabe se a gravação da entrada que o gerou terminou; só aparece depois dela.
  function enfileirar(mensagem, primeiro, gravacao) {
    const chave = chaveDe(mensagem);
    if (!filas.has(chave)) filas.set(chave, { itens: [], ocupada: false, aguardando: false, lida: false, digitando: false });
    filas.get(chave).itens.push({ id: mensagem.id, primeiro, gravacao });
    processarFila(chave);
  }

  function processar(resultado) {
    const rodada = store.sessao().rodada?.runId;
    Promise.resolve(resultado.gravado).then((gravacao) => {
      if (gravacao?.ok !== false && rodada === store.sessao().rodada?.runId) atenderProvedor(resultado);
      else if (gravacao?.ok === false && !gravacao.conflito) ui.folhas.aviso("Não consegui salvar a alteração. Confira o pedido e tente de novo.");
    });
    root.setTimeout(atenderAutomacao, 0);
    for (const id of resultado.atualizadas || []) refrescar(id);
    const doZe = resultado.saidas.filter((mensagem) => mensagem.autor === "ze");
    if (doZe.length) {
      // O ritmo da conversa (lida, digitando) segue igual; a exibição espera a gravação.
      const gravacao = { pronta: !resultado.gravado };
      if (resultado.gravado) {
        aguardandoGravacao += 1;
        Promise.resolve(resultado.gravado).then((estado) => {
          gravacao.falhou = estado?.ok === false;
          aguardandoGravacao -= 1;
          gravacao.pronta = true;
          for (const chave of new Set(doZe.map(chaveDe))) processarFila(chave);
        });
      }
      const lotes = new Set();
      for (const mensagem of doZe) {
        const chave = chaveDe(mensagem);
        enfileirar(mensagem, !lotes.has(chave), gravacao);
        lotes.add(chave);
      }
    }
    for (const mensagem of resultado.saidas) {
      if (mensagem.autor === "ze") continue;
      const exibida = store.exibir(mensagem.id);
      if (mensagem.autor === "sistema") {
        if (chaveDe(exibida) === chaveVisivel() && chaveRenderizada === chaveVisivel()) anexar(exibida);
        continue;
      }
      store.status(mensagem.id, "enviada");
      if (chaveDe(exibida) === chaveVisivel() && chaveRenderizada === chaveVisivel()) anexar(exibida);
      esperar(() => {
        store.status(mensagem.id, "entregue");
        refrescar(mensagem.id);
      }, 300);
    }
    if (chaveRenderizada !== chaveVisivel()) renderizarTudo();
    else atualizarAcoes();
    atualizarDemo();
  }

  function limparFilas() {
    for (const id of temporizadores) root.clearTimeout(id);
    temporizadores.clear();
    filas.clear();
  }

  // ---------- Retomada e avisos ----------

  // Reconstrói o atendimento da conversa visível na primeira vez em que ela aparece depois da carga.
  function retomarSeNecessario() {
    const chave = chaveVisivel();
    if (retomadas.has(chave)) return;
    retomadas.add(chave);
    const temMensagens = store.sessao().mensagens.some((mensagem) => chaveDe(mensagem) === chave);
    if (temMensagens) return;
    processar(store.entrada({ tipo: "retomar", conversa: perspectiva() }));
  }

  function avisarArmazenamento() {
    if (avisoArmazenamento || store.armazenamentoDisponivel()) return;
    avisoArmazenamento = true;
    ui.folhas.aviso("Nesta demonstração, seus dados não serão lembrados neste navegador.");
  }

  // Outra aba gravou antes: a store já carregou o estado dela; aqui só redesenha e avisa.
  store.aoConflito(() => {
    renderizarTudo();
    retomarProvedor();
    atualizarDemo();
    ui.folhas.aviso("Atualizei com o que foi feito em outra aba.");
  });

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

  function enviarTextoDireto(texto) {
    processar(store.entrada({ tipo: "texto", conversa: perspectiva(), texto: String(texto).slice(0, config.LIMITE_MENSAGEM) }));
  }

  function enviarTexto() {
    const texto = campo.value;
    if (!texto.trim()) return false;
    campo.value = "";
    ajustarAltura();
    atualizarBotaoEnviar();
    enviarTextoDireto(texto);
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

  function enviarLocalizacaoAtual(mensagemId) {
    if (perspectiva() === "profissional") {
      processar(store.entrada({ tipo: "localizacao", conversa: "profissional", modo: "atual" }));
      return;
    }
    const falhou = () => processar(store.entrada({ tipo: "localizacao_falhou" }));
    if (!root.isSecureContext || !("geolocation" in navigator)) {
      falhou();
      return;
    }
    navigator.geolocation.getCurrentPosition((posicao) => {
      // V5 (D6): o município sai dos limites do IBGE, aqui mesmo; as coordenadas são descartadas em seguida.
      const resultado = SeuZe.localizacao.municipioDaPosicao({ latitude: posicao.coords.latitude, longitude: posicao.coords.longitude, precisao: posicao.coords.accuracy });
      posicaoAtual = null;
      processar(store.entrada({ tipo: "localizacao", mensagemId, conversa: "cliente", modo: "atual", precisao: posicao.coords.accuracy, municipioId: resultado.municipioId, confirmar: resultado.confirmar }));
    }, falhou, { timeout: config.TIMEOUT_LOCALIZACAO_MS, enableHighAccuracy: false, maximumAge: 0 });
  }

  // ---------- Modo individual e rodada de avaliação (V5) ----------

  /*
   * Modo individual: quando a pessoa usa o lado do cliente, o motor responde
   * pelo profissional ausente depois de um instante (aceite, horário,
   * proposta, término), com origem "automacao". Nunca age pelo lado ativo e
   * não existe no modo moderado. Antes de agir, confere de novo o estado.
   */
  let automacaoAgendada = false;
  function atenderAutomacao() {
    if (automacaoAgendada || aparelho().modo !== "individual" || perspectiva() !== "cliente") return;
    if (!store.estadoDemo().simular) return;
    automacaoAgendada = true;
    esperar(() => {
      automacaoAgendada = false;
      if (aparelho().modo !== "individual" || perspectiva() !== "cliente" || !store.estadoDemo().simular) return;
      processar(store.entrada({ tipo: "demo", acao: "simular_resposta", pedidoId: null }));
    }, 2500);
  }

  async function exportarEventos() {
    const rodada = store.sessao().rodada?.runId;
    const sessao = await store.dadosConfirmados();
    if (!sessao || sessao.rodada?.runId !== rodada) return ui.folhas.aviso("A gravação da rodada não foi confirmada. Tente exportar novamente.");
    const csv = SeuZe.eventos.exportarCsv(sessao);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `seuze-eventos-${(sessao.rodada && sessao.rodada.runId) || "R0001"}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    root.setTimeout(() => URL.revokeObjectURL(url), 1000);
    ui.folhas.aviso(sessao.eventosPerdidos ? `Coleta parcial. ${sessao.eventosPerdidos} eventos indisponíveis.` : "Eventos exportados, sem mensagens nem dados pessoais.");
  }

  // ---------- Áudio (V5, D6) ----------

  const Reconhecimento = root.SpeechRecognition || root.webkitSpeechRecognition || null;
  const LIMITE_AUDIO_BYTES = 10 * 1024 * 1024;
  const LIMITE_AUDIO_SEG = 60;
  let capturaVoz = null;

  async function vozLocalDisponivel() {
    try {
      return config.VOZ_NO_APARELHO && typeof Reconhecimento?.available === "function"
        && await Reconhecimento.available({ langs: ["pt-BR"], processLocally: true }) === "available";
    } catch {
      return false;
    }
  }

  function pedirConsentimentoVoz(origem) {
    return new Promise((resolver) => {
      ui.folhas.confirmar({
        titulo: "Transcrever no aparelho?",
        texto: "Se você autorizar, o navegador vai transcrever enquanto você fala, no próprio aparelho. Você pode conferir e editar o texto antes de enviar.",
        confirmar: "Transcrever",
        aoConfirmar: () => resolver(true),
      }, origem);
      document.getElementById("confirmar").addEventListener("close", () => root.setTimeout(() => resolver(false), 0), { once: true });
    });
  }

  function previaAudio(blob, duracao, origem, chave, transcricao = "") {
    if (chave !== chaveVisivel()) return;
    const src = URL.createObjectURL(blob);
    ui.folhas.previaAudio({ src, transcricao }, {
      aoCancelar: () => URL.revokeObjectURL(src),
      aoEnviar: (texto) => {
        if (chave !== chaveVisivel()) {
          URL.revokeObjectURL(src);
          return;
        }
        urlsTemporarias.push(src);
        processar(store.entrada({ tipo: "audio", conversa: perspectiva(), audio: { src, duracao }, transcricao: texto || null, metodo: texto ? "local" : null }));
      },
    }, origem);
  }

  function escolherAudio(origem) {
    const chave = chaveVisivel();
    const seletor = document.createElement("input");
    seletor.type = "file";
    seletor.accept = "audio/*";
    seletor.addEventListener("change", () => {
      const arquivo = seletor.files[0];
      if (!arquivo || chave !== chaveVisivel()) return;
      if (!arquivo.type.startsWith("audio/") || !arquivo.size || arquivo.size > LIMITE_AUDIO_BYTES) {
        ui.folhas.aviso("Escolha um arquivo de áudio de até 10 MB.");
        return;
      }
      const leitor = document.createElement("audio");
      const src = URL.createObjectURL(arquivo);
      const terminar = (ok) => {
        root.clearTimeout(limite);
        const duracao = leitor.duration;
        leitor.onloadedmetadata = null;
        leitor.onerror = null;
        leitor.removeAttribute("src");
        leitor.load();
        URL.revokeObjectURL(src);
        if (chave !== chaveVisivel()) return;
        if (ok && Number.isFinite(duracao) && duracao > 0 && duracao <= LIMITE_AUDIO_SEG) previaAudio(arquivo, duracao, origem, chave);
        else ui.folhas.aviso("Não consegui abrir esse áudio. Escolha um arquivo compatível de até 60 segundos ou escreva.");
      };
      const limite = root.setTimeout(() => terminar(false), 5000);
      leitor.preload = "metadata";
      leitor.onloadedmetadata = () => terminar(true);
      leitor.onerror = () => terminar(false);
      leitor.src = src;
    }, { once: true });
    seletor.click();
  }

  async function gravarAudio(origem) {
    if (capturaVoz) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof root.MediaRecorder !== "function") {
      ui.folhas.aviso("Este navegador não grava aqui. Você pode anexar um áudio ou escrever.");
      return;
    }
    const chave = chaveVisivel();
    const captura = { cancelar: null };
    capturaVoz = captura;
    let fluxoAudio;
    let gravador;
    let reconhecedor;
    let limite;
    let transcricao = "";
    const desligar = () => {
      root.clearTimeout(limite);
      for (const trilha of fluxoAudio?.getTracks() || []) trilha.stop();
      if (reconhecedor) {
        try { reconhecedor.abort(); } catch { /* já parado */ }
      }
      if (capturaVoz === captura) capturaVoz = null;
    };
    captura.cancelar = () => {
      desligar();
      if (gravador && gravador.state !== "inactive") gravador.stop();
    };
    try {
      const transcrever = await vozLocalDisponivel() && await pedirConsentimentoVoz(origem);
      if (capturaVoz !== captura || chave !== chaveVisivel()) {
        desligar();
        return;
      }
      fluxoAudio = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (capturaVoz !== captura || chave !== chaveVisivel()) {
        desligar();
        return;
      }
      gravador = new root.MediaRecorder(fluxoAudio);
      const pedacos = [];
      gravador.addEventListener("dataavailable", (evento) => { if (evento.data.size) pedacos.push(evento.data); });
      if (transcrever) {
        try {
          reconhecedor = new Reconhecimento();
          if (!("processLocally" in reconhecedor)) throw new Error("Reconhecimento local indisponível");
          reconhecedor.processLocally = true;
          reconhecedor.lang = "pt-BR";
          reconhecedor.continuous = true;
          reconhecedor.addEventListener("result", (evento) => {
            transcricao = [...evento.results].filter((item) => item.isFinal).map((item) => item[0].transcript).join(" ").trim();
          });
          reconhecedor.start();
        } catch {
          reconhecedor = null;
        }
      }
      const inicio = performance.now();
      const parar = () => {
        if (capturaVoz !== captura || gravador.state === "inactive") return;
        const duracao = Math.min(LIMITE_AUDIO_SEG, (performance.now() - inicio) / 1000);
        gravador.addEventListener("stop", () => {
          if (capturaVoz !== captura) return;
          desligar();
          const blob = new Blob(pedacos, { type: gravador.mimeType });
          if (!blob.size || blob.size > LIMITE_AUDIO_BYTES) {
            ui.folhas.aviso("O áudio ficou vazio ou passou de 10 MB. Tente gravar uma mensagem mais curta.");
            return;
          }
          previaAudio(blob, duracao, origem, chave, transcricao);
        }, { once: true });
        gravador.stop();
      };
      gravador.start();
      limite = root.setTimeout(() => ui.folhas.pararGravacao(), LIMITE_AUDIO_SEG * 1000);
      ui.folhas.gravacao({ transcrever: Boolean(reconhecedor), aoCancelar: captura.cancelar, aoParar: parar }, origem);
    } catch {
      const aindaAtivo = capturaVoz === captura && chave === chaveVisivel();
      captura.cancelar();
      if (aindaAtivo) ui.folhas.aviso("Não consegui usar o microfone. Você pode anexar um áudio ou escrever.");
    }
  }

  // ---------- Pagamento de teste e provedor simulado (V5, D2) ----------

  function abrirPagamento(cobrancaId, origem) {
    const sessao = store.sessao();
    // Quem paga é a conta da perspectiva ativa: cliente (serviço) ou profissional (Plano Pro).
    const pagadorId = contasDemo.contaIdDe(perspectiva() === "profissional" ? sessao.aparelho.perfilProfissional : sessao.aparelho.perfilCliente);
    if (!SeuZe.contas.sessaoAtiva(contaDoPerfilAtivo(), relogio.realMs(), config, armazenamento.abaId)) {
      ui.folhas.aviso("Entre em Minha conta para consultar o pagamento.");
      return;
    }
    const dados = SeuZe.conversaPagamento.dadosPagamento(sessao, cobrancaId, pagadorId);
    if (!dados) {
      ui.folhas.aviso("Esse pagamento não é desta conta.");
      return;
    }
    const assinatura = dados.finalidade === "assinatura";
    if (dados.estado === "pendente" && relogio.agoraMs() >= dados.venceEm) dados.estado = "expirada";
    const acao = assinatura && ["falhou", "expirada"].includes(dados.estado) ? "renovar_codigo" : "pagar";
    ui.folhas.pagamento(dados, { aoPagar: (meio) => processar(store.entrada({ tipo: "pagamento", acao, cobrancaId, meio })) }, origem);
  }

  /*
   * Provedor de pagamento simulado: responde aos pedidos da conversa com
   * eventos (id próprio, idempotentes), depois de um pequeno intervalo, como
   * um banco de teste faria. Nada sai do navegador.
   */
  const RESPOSTA_PROVEDOR = Object.freeze({ pagamento: "pagamento_confirmado", liquidar: "liquidado", repasse: "repasse_confirmado", estornar: "estorno_confirmado" });
  function atenderProvedor(resultado) {
    for (const pedido of (resultado && resultado.provedor) || []) {
      if (!RESPOSTA_PROVEDOR[pedido.tipo]) continue;
      const rodada = store.sessao().rodada?.runId;
      const finAtual = store.sessao().financeiro;
      const tentativa = finAtual?.repasses[pedido.repasseId]?.tentativas || finAtual?.estornos[pedido.estornoId]?.tentativas || 0;
      esperar(() => {
        const sessao = store.sessao();
        const modo = sessao.rodada?.provedor;
        if (rodada !== sessao.rodada?.runId || modo === "pausado") return;
        if (pedido.tipo === "repasse") {
          const repasse = sessao.financeiro?.repasses[pedido.repasseId];
          if (repasse?.estado !== "pendente" || repasse.bloqueado || repasse.valor !== pedido.valor) return;
        }
        const falhar = modo === `falhar_${pedido.tipo}`;
        const tipo = falhar ? `${pedido.tipo}_falhou` : RESPOSTA_PROVEDOR[pedido.tipo];
        const objeto = pedido.cobrancaId || pedido.repasseId || pedido.estornoId;
        const id = `PV-${tipo}-${objeto}${tentativa ? `-${tentativa}` : ""}`;
        if (sessao.financeiro?.eventosProcessados.includes(id)) return;
        const evento = { id, tipo, cobrancaId: pedido.cobrancaId, repasseId: pedido.repasseId, estornoId: pedido.estornoId, valor: pedido.valor };
        if (tipo === "pagamento_confirmado") {
          const cobranca = sessao.financeiro?.cobrancas[pedido.cobrancaId];
          if (!cobranca) return;
          Object.assign(evento, { moeda: "BRL", pagadorId: cobranca.pagadorId, obrigacaoId: cobranca.obrigacaoId, transacaoId: `TX-${cobranca.id}` });
        }
        if (tipo === "estorno_confirmado") {
          const estorno = sessao.financeiro?.estornos[pedido.estornoId];
          if (!estorno) return;
          Object.assign(evento, { valor: estorno.valor, transacaoId: estorno.transacaoId });
        }
        processar(store.entrada({ tipo: "provedor", evento }));
      }, pedido.tipo === "pagamento" ? 1200 : 900);
    }
  }

  function retomarProvedor() {
    const fin = store.sessao().financeiro;
    if (!fin) return;
    const provedor = [];
    for (const c of Object.values(fin.cobrancas)) {
      if (c.estado === "pendente" && c.solicitadaEm != null) provedor.push({ tipo: "pagamento", cobrancaId: c.id, valor: c.valor });
      if (c.estado === "confirmada") provedor.push({ tipo: "liquidar", cobrancaId: c.id });
    }
    for (const r of Object.values(fin.repasses)) {
      if (r.estado === "pendente" && !r.bloqueado) provedor.push({ tipo: "repasse", repasseId: r.id, valor: r.valor });
    }
    for (const e of Object.values(fin.estornos)) {
      if (e.estado === "aprovado") provedor.push({ tipo: "estornar", estornoId: e.id });
    }
    atenderProvedor({ provedor });
  }

  function abrirLocalizacao(origem, mensagemId = null) {
    ui.folhas.abrirLocalizacao({
      aoAtual: () => enviarLocalizacaoAtual(mensagemId),
      aoRegiao: (regiao) => processar(store.entrada({ tipo: "localizacao", mensagemId, conversa: perspectiva(), modo: "regiao", regiao })),
    }, origem);
  }

  function previaFoto(imagem, aoCancelar) {
    ui.folhas.previa(imagem, (legenda) => {
      processar(store.entrada({ tipo: "imagem", conversa: perspectiva(), imagem: { src: imagem.src, alt: imagem.alt, legenda } }));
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

  // Prévia da lista de conversas: sem mensagens guardadas, mostra o estado do pedido mais recente.
  function resumoConversa() {
    const lista = store.sessao().mensagens.filter((mensagem) => mensagem.exibida && chaveDe(mensagem) === chaveVisivel() && mensagem.autor !== "sistema").sort((a, b) => a.ordem - b.ordem);
    const ultima = lista[lista.length - 1];
    // Mensagens não são guardadas: se só há a retomada, a prévia mostra o estado do pedido.
    if (ultima && !lista.every((mensagem) => mensagem.retomada)) {
      let texto = ultima.texto ? ultima.texto.replace(/[*_~]/g, "").split("\n")[0] : "";
      if (ultima.tipo === "imagem") texto = `Foto${ultima.texto ? `: ${ultima.texto}` : ""}`;
      if (ultima.tipo === "localizacao") texto = "Localização";
      if (ultima.autor !== "ze") texto = `Você: ${texto}`;
      return { texto, hora: clock.hora(ultima.em) };
    }
    const sessao = store.sessao();
    const contaId = contasDemo.contaIdDe(perspectiva() === "cliente" ? sessao.aparelho.perfilCliente : sessao.aparelho.perfilProfissional);
    const proId = contasDemo.profissionalIdDe(sessao.aparelho.perfilProfissional);
    const pedidos = sessao.pedidos.filter((pedido) => (perspectiva() === "cliente" ? pedido.clienteId === contaId : pedido.profissionalId === proId)
      && !["draft", "completed", "cancelled"].includes(pedido.estado)).sort((a, b) => (b.atualizadoEm || 0) - (a.atualizadoEm || 0));
    if (!pedidos.length) return { texto: "", hora: "" };
    const pedido = pedidos[0];
    const pessoa = SeuZe.profissionais.porId(pedido.profissionalId);
    const nome = pessoa ? pessoa.nome.split(" ")[0] : "o profissional";
    const artigo = pessoa && pessoa.genero === "m" ? "o" : "a";
    const texto = perspectiva() === "profissional"
      ? { pending: "Pedido aguardando sua resposta", reserved: "Serviço confirmado", accepted: "Aguardando a confirmação do cliente", countered: "Proposta enviada ao cliente" }[pedido.estado] || "Toque para conversar"
      : { selected: `Pedido para ${artigo} ${nome} não enviado`, pending: `Pedido aguardando ${artigo} ${nome}`, countered: `${nome} propôs outro horário`, accepted: `${nome} aceitou, falta confirmar`, reserved: `Serviço confirmado com ${artigo} ${nome}` }[pedido.estado] || "Toque para conversar";
    return { texto, hora: "" };
  }

  function fotosDaSessao() {
    return store.sessao().mensagens.filter((mensagem) => mensagem.exibida && mensagem.tipo === "imagem" && mensagem.imagem && chaveDe(mensagem) === chaveVisivel())
      .map((mensagem) => ({ src: mensagem.imagem.src, alt: mensagem.imagem.alt }));
  }

  function abrirPerfil(origem, privacidade = false) {
    ui.telas.abrirPerfil({ fotos: fotosDaSessao(), privacidade, silenciado, aoSilenciar: (valor) => { silenciado = valor; } }, origem);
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
    documento: "Envio de documentos não está disponível nesta demonstração.",
    contato: "Envio de contatos não está disponível nesta demonstração.",
  };

  const acoesInterface = {
    voltar: () => ui.telas.mostrarLista(resumoConversa(), () => {
      rolarFim();
      $('[data-acao="voltar"]').focus();
    }, trocarPerspectiva),
    perfil: (origem) => abrirPerfil(origem),
    privacidade: (origem) => abrirPerfil(origem, true),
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
        texto: "As mensagens somem da tela. Contas e pedidos desta demonstração continuam guardados.",
        confirmar: "Limpar conversa",
        aoConfirmar: reiniciarInterface,
      }, campo);
    },
    emoji: (origem) => ui.folhas.abrirEmojis(inserirNoCampo, origem),
    anexo: (origem) => ui.folhas.abrirAnexos({
      documento: () => ui.folhas.aviso(AVISOS.documento),
      camera: () => acoesInterface.camera(origem),
      galeria: () => abrirGaleria(origem),
      audio: () => escolherAudio(origem),
      localizacao: () => abrirLocalizacao(origem),
      contato: () => ui.folhas.aviso(AVISOS.contato),
    }, origem),
    camera: (origem) => {
      ui.folhas.aviso(AVISOS.camera);
      abrirGaleria(origem);
    },
    enviar: (origem) => {
      // Campo vazio: o botão vira microfone e grava um áudio (V5).
      if (!enviarTexto()) {
        gravarAudio(origem || botaoEnviar);
        return;
      }
      campo.focus();
    },
    "ir-fim": () => {
      rolarFim();
      campo.focus();
    },
    "demo-abrir": (origem) => ui.demo.alternarPainel(origem),
    "demo-alternar": () => alternarAtendimento(),
  };

  document.addEventListener("click", (evento) => {
    const alvo = evento.target.closest("[data-acao]");
    if (alvo && acoesInterface[alvo.dataset.acao]) {
      acoesInterface[alvo.dataset.acao](alvo);
      return;
    }
    if (!menu.hidden && !evento.target.closest("#menu")) fecharMenu(false);
  });

  // B14: Esc fecha o menu de qualquer item, também depois de navegar com as setas.
  menu.addEventListener("keydown", (evento) => {
    const itens = [...menu.querySelectorAll("button")];
    const posicao = itens.indexOf(document.activeElement);
    if (evento.key === "Escape" || evento.key === "Esc") {
      evento.preventDefault();
      evento.stopPropagation();
      fecharMenu(true);
    } else if (evento.key === "ArrowDown" || evento.key === "ArrowUp") {
      evento.preventDefault();
      const passo = evento.key === "ArrowDown" ? 1 : -1;
      itens[(posicao + passo + itens.length) % itens.length].focus();
    } else if (evento.key === "Home" || evento.key === "End") {
      evento.preventDefault();
      itens[evento.key === "Home" ? 0 : itens.length - 1].focus();
    } else if (evento.key === "Tab") {
      fecharMenu(false);
    }
  });

  document.addEventListener("keydown", (evento) => {
    if ((evento.key === "Escape" || evento.key === "Esc") && !menu.hidden) {
      evento.preventDefault();
      fecharMenu(true);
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

  // Tema (8.1): claro, escuro ou automático (sem atributo, segue o sistema).
  function aplicarTema(tema) {
    const html = document.documentElement;
    if (tema === "claro" || tema === "escuro") html.setAttribute("data-tema", tema);
    else html.removeAttribute("data-tema");
  }

  function atualizarDemo() {
    const estado = store.estadoDemo();
    aplicarTema(estado.tema);
    ui.demo.atualizar({
      ...estado,
      relogio: relogio.simulado() ? clock.rotuloRelogio(relogio.agoraMs()) : null,
      versao: typeof root.SEUZE_VERSAO === "string" && root.SEUZE_VERSAO && !root.SEUZE_VERSAO.startsWith("$Format") ? root.SEUZE_VERSAO : "local",
    });
  }

  // Rola até a última mensagem do atendimento atual (5.2: entrar pelo atalho mostra o pedido).
  function rolarParaAtendimento() {
    const atual = store.estadoDemo().atendimento;
    if (!atual) return;
    const mensagens = store.sessao().mensagens.filter((mensagem) => mensagem.exibida && chaveDe(mensagem) === chaveVisivel() && mensagem.vinculo && mensagem.vinculo.pedidoId === atual.id);
    const ultima = mensagens[mensagens.length - 1];
    const elemento = ultima && elementos.get(ultima.id);
    if (elemento && !pertoDoFim()) elemento.scrollIntoView({ block: "nearest" });
  }

  // Atalho ⇄: vai para a outra parte do atendimento atual sem mexer em sessão ou pedido.
  function alternarAtendimento() {
    const estado = store.estadoDemo();
    if (!estado.atendimento) {
      ui.demo.alternarPainel(document.getElementById("barra-demo-abrir"));
      return;
    }
    capturaVoz?.cancelar();
    ui.folhas.fecharTudo();
    store.entrada({ tipo: "sistema", acao: "alternar" });
    mostrarConversa();
    rolarParaAtendimento();
  }

  // V5: perspectiva da Operação ZeTech, uma tela própria (não é conversa).
  let inicioOperacao = null;
  function medirOperacao() {
    const ativa = perspectiva() === "operacao" && document.visibilityState === "visible";
    const runId = store.sessao().rodada?.runId;
    if (inicioOperacao && (!ativa || inicioOperacao.runId !== runId)) {
      if (inicioOperacao.runId === runId) store.entrada({ tipo: "observacao", acao: "operacao_fim", duracaoMs: Math.round(performance.now() - inicioOperacao.em) });
      inicioOperacao = null;
    }
    if (ativa && !inicioOperacao) {
      inicioOperacao = { em: performance.now(), runId };
      store.entrada({ tipo: "observacao", acao: "operacao_inicio" });
    }
  }
  document.addEventListener("visibilitychange", medirOperacao);

  function mostrarOperacao() {
    $("#tela-lista").hidden = true;
    $("#tela-conversa").hidden = true;
    $("#tela-operacao").hidden = false;
    ui.operacao.renderizar({
      estado: store.estadoOperacao(),
      aoAgir: (acao) => {
        const { campos, ...dados } = acao;
        for (const [nome, campo] of Object.entries(campos || {})) dados[nome] = campo.value;
        if (dados.acao === "propor_mediacao") {
          const revisao = SeuZe.flows.comporRevisao(dados, null, false);
          if (!revisao.ok) {
            ui.folhas.aviso(revisao.erro);
            campos[revisao.campo]?.focus();
            return;
          }
        } else if (campos?.justificativa && !dados.justificativa) {
          ui.folhas.aviso("Escolha uma justificativa.");
          campos.justificativa.focus();
          return;
        }
        const resultado = store.entrada({ tipo: "operacao", ...dados });
        processar(resultado);
        ui.folhas.aviso(resultado.fluxo && resultado.fluxo.ok ? "Ação registrada." : "Não deu para fazer isso agora.");
        mostrarOperacao();
      },
    });
    atualizarDemo();
  }

  function mostrarConversa() {
    medirOperacao();
    if (perspectiva() === "operacao") {
      mostrarOperacao();
      return;
    }
    $("#tela-operacao").hidden = true;
    $("#tela-lista").hidden = true;
    $("#tela-conversa").hidden = false;
    renderizarTudo();
    retomarSeNecessario();
    atualizarDemo();
  }

  function trocarPerspectiva(nova) {
    if (perspectiva() === nova) return;
    capturaVoz?.cancelar();
    ui.folhas.fecharTudo();
    store.entrada({ tipo: "sistema", acao: "perspectiva", perspectiva: nova });
    mostrarConversa();
  }

  function trocarPerfil(perfil) {
    capturaVoz?.cancelar();
    ui.folhas.fecharTudo();
    store.entrada({ tipo: "sistema", acao: "perfil", perfil });
    mostrarConversa();
  }

  function zerar() {
    ui.demo.fechar();
    capturaVoz?.cancelar();
    limparFilas();
    ui.folhas.fecharTudo();
    fecharMenu(false);
    revogarUrls();
    posicaoAtual = null;
    $("#tela-lista").hidden = true;
    $("#tela-conversa").hidden = false;
  }

  function reiniciarInterface() {
    zerar();
    store.reiniciarInterface();
    retomadas.clear();
    campo.value = "";
    ajustarAltura();
    atualizarBotaoEnviar();
    mostrarConversa();
    campo.focus();
  }

  function restaurarDemonstracao() {
    ui.folhas.confirmar({
      titulo: "Restaurar a demonstração?",
      texto: "Isso apaga as contas, pedidos e eventos da rodada atual. Você volta aos perfis iniciais e mantém o tema escolhido.",
      confirmar: "Restaurar",
      aoConfirmar: async () => {
        zerar();
        await store.restaurar();
        retomadas.clear();
        campo.value = "";
        ajustarAltura();
        atualizarBotaoEnviar();
        mostrarConversa();
        campo.focus();
      },
    }, campo);
  }

  // Encerrar teste: apaga tudo (inclusive o tema) e recarrega, para o próximo participante começar do zero.
  function encerrarTeste() {
    ui.folhas.confirmar({
      titulo: "Encerrar o teste?",
      texto: "Isso apaga todos os dados desta demonstração neste navegador, inclusive o tema escolhido, e recarrega a página para o próximo participante.",
      confirmar: "Encerrar teste",
      aoConfirmar: async () => {
        zerar();
        await store.encerrarTeste();
        root.location.reload();
      },
    }, campo);
  }

  function carregarCenario(id) {
    zerar();
    const sessao = store.sessao();
    const tema = sessao.aparelho.tema;
    const montado = cenarios.montar(id, { config, build, agoraReal: clock.agoraMs(), agoraRealSessao: relogio.realMs(), perfis: sessao.aparelho, rodada: sessao.rodada });
    montado.sessao.aparelho.tema = tema;
    if (montado.relogio === null) relogio.reiniciar();
    else relogio.definirCenario(montado.relogio);
    store.carregar(montado.sessao);
    retomadas.clear();
    for (const chave of new Set(montado.sessao.mensagens.map(chaveDe))) retomadas.add(chave);
    campo.value = montado.rascunho;
    ajustarAltura();
    atualizarBotaoEnviar();
    mostrarConversa();
    campo.focus();
  }

  ui.demo.iniciar({
    cliente: () => trocarPerspectiva("cliente"),
    operacao: () => trocarPerspectiva("operacao"),
    profissional: () => trocarPerspectiva("profissional"),
    perfil: (valor) => trocarPerfil(valor),
    tema: (valor) => {
      store.entrada({ tipo: "sistema", acao: "tema", tema: valor });
      atualizarDemo();
    },
    cenario: (valor, origem) => ui.folhas.confirmar({
      titulo: "Carregar este cenário?",
      texto: "O cenário abre uma nova rodada com contas e pedidos próprios. Exporte os eventos da rodada atual antes de continuar se precisar deles.",
      confirmar: "Carregar cenário",
      aoConfirmar: () => carregarCenario(valor),
    }, ui.demo.aberto() ? origem : document.getElementById("barra-demo-abrir")),
    atendimento: (valor) => {
      store.entrada({ tipo: "sistema", acao: "atendimento", pedidoId: valor });
      mostrarConversa();
      rolarParaAtendimento();
    },
    alternar: () => alternarAtendimento(),
    reiniciar: reiniciarInterface,
    restaurar: restaurarDemonstracao,
    encerrar_teste: encerrarTeste,
    simular: (pedidoId) => processar(store.entrada({ tipo: "demo", acao: "simular_resposta", pedidoId: pedidoId || null })),
    avancar: (pedidoId) => {
      const estado = store.estadoDemo();
      const alvo = (estado.atendimentos || []).find((item) => item.id === pedidoId && item.inicio) || (estado.reservado ? { id: estado.reservado.id, inicio: estado.reservado.inicio } : null);
      if (!alvo) return;
      // Avança o relógio até depois do serviço; nunca volta no tempo.
      relogio.avancarPara(Math.max(relogio.agoraMs(), alvo.inicio + 2 * 60 * clock.MINUTO));
      processar(store.entrada({ tipo: "demo", acao: "avancar_servico", pedidoId: alvo.id }));
      atualizarSeparadores();
    },
    expirar: () => {
      store.entrada({ tipo: "demo", acao: "expirar_sessao" });
      ui.folhas.aviso("Sessão marcada como expirada. A próxima ação da conta pede e-mail e senha.");
      atualizarDemo();
    },
    avancar24: () => {
      relogio.avancarPara(relogio.agoraMs() + 24 * 60 * clock.MINUTO);
      processar(store.entrada({ tipo: "prazos" }));
      atualizarSeparadores();
      ui.folhas.aviso("Relógio da demonstração avançou 24 horas.");
      atualizarDemo();
    },
    desbloquear: () => {
      store.entrada({ tipo: "demo", acao: "desbloquear_acesso" });
      ui.folhas.aviso("Acesso desbloqueado.");
      atualizarDemo();
    },
    modo: (valor) => {
      store.entrada({ tipo: "sistema", acao: "modo", modo: valor });
      store.entrada({ tipo: "sistema", acao: "rodada" });
      atualizarDemo();
      atenderAutomacao();
    },
    ambiente: (valor) => {
      store.entrada({ tipo: "sistema", acao: "rodada", ambiente: valor });
      atualizarDemo();
    },
    provedor: (valor) => {
      const resultado = store.entrada({ tipo: "sistema", acao: "rodada", provedor: valor });
      resultado.gravado.then((r) => { if (r?.ok) retomarProvedor(); });
      atualizarDemo();
    },
    participante: (valor) => {
      store.entrada({ tipo: "sistema", acao: "rodada", participante: valor });
      atualizarDemo();
    },
    observacao: (valor) => {
      const [acao, motivo] = valor.split("-");
      store.entrada({ tipo: "observacao", acao, motivo });
      ui.folhas.aviso("Observação registrada na rodada.");
      atualizarDemo();
    },
    exportar: () => exportarEventos(),
    restaurar_acesso: () => {
      processar(store.entrada({ tipo: "demo", acao: "restaurar_acesso" }));
      ui.folhas.aviso("Acesso do perfil restaurado.");
      atualizarDemo();
    },
    aprovar: () => processar(store.entrada({ tipo: "demo", acao: "aprovar_cadastro" })),
    ocupar: () => {
      store.entrada({ tipo: "demo", acao: "ocupar_horario" });
      ui.folhas.aviso("Esse horário ficou indisponível. Escolha outro para continuar.");
      atualizarDemo();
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

  function conferirPrazos() {
    const sessao = store.sessao();
    const agora = relogio.agoraMs();
    if (Object.values(sessao.propostas || {}).some((p) => p.estado === "enviada" && p.validaAte <= agora)
        || Object.values(sessao.financeiro?.preReservas || {}).some((h) => h.estado === "vigente" && h.venceEm <= agora)
        || Object.values(sessao.financeiro?.cobrancas || {}).some((c) => c.estado === "pendente" && c.venceEm <= agora)
        || SeuZe.conversaPagamento.casosParaLembrar(sessao, agora, config).length) {
      processar(store.entrada({ tipo: "prazos" }));
    }
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) conferirPrazos(); });
  root.setInterval(() => {
    conferirPrazos();
    atualizarAcoes();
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
  ui.flow.iniciar();
  ui.telas.configurarAvatar(config);
  aplicarTema(store.sessao().aparelho.tema);
  atualizarBotaoEnviar();
  mostrarConversa();
  avisarArmazenamento();
  retomarProvedor();
  conferirPrazos();

  // Ganchos somente para inspeção nos testes automatizados (sem dados pessoais).
  SeuZe.app = {
    perspectiva,
    sessao: () => store.sessao(),
    temPosicao: () => posicaoAtual !== null,
    urlsTemporarias: () => urlsTemporarias.length,
    filasVazias: () => aguardandoGravacao === 0 && [...filas.values()].every((fila) => !fila.itens.length),
    estadoDemo: () => store.estadoDemo(),
    // V5: promessa da última gravação (os testes esperam antes de recarregar).
    gravado: () => store.gravado().then((resultado) => resultado?.ok === true),
  };
})(globalThis);
