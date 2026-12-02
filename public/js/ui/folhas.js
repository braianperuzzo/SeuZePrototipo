"use strict";

/*
 * Folhas inferiores e telas sobrepostas: lista, anexos, emojis, localização,
 * galeria, prévia de foto, visualizador, confirmação e avisos.
 */
(function (root) {
  const SeuZe = root.SeuZe;
  const ui = SeuZe.ui;
  const { el } = ui.mensagens;

  const EMOJIS = ["😀", "😂", "😊", "😍", "🙂", "😉", "😅", "😎", "🤔", "😮", "😢", "😡", "🙏", "👍", "👏", "🙌", "💪", "❤️",
    "🔧", "🔨", "🪛", "💡", "🚿", "🚰", "🏠", "✅", "❌", "⏰", "📅", "📍"];

  let origemFoco = null;
  let campoPadrao = null;
  let temporizadorAviso = null;

  function focar(alvo) {
    const destino = alvo && alvo.isConnected && !alvo.disabled && alvo.offsetParent !== null ? alvo : campoPadrao;
    if (destino) destino.focus({ preventScroll: true });
  }

  function prepararDialogo(dialogo) {
    dialogo.addEventListener("click", (evento) => {
      if (evento.target === dialogo) dialogo.close();
    });
    dialogo.addEventListener("close", () => {
      if (dialogo.open) return;
      if (dialogo.querySelector(".dialogo-codigo")) dialogo.replaceChildren();
      const alvo = dialogo._origem;
      dialogo._origem = null;
      dialogo.removeAttribute("aria-describedby");
      if (typeof dialogo._aoFechar === "function") {
        const funcao = dialogo._aoFechar;
        dialogo._aoFechar = null;
        funcao();
      }
      const foco = document.activeElement;
      if (!document.querySelector("dialog[open]") && (!foco || foco === document.body || dialogo.contains(foco))) focar(alvo);
    });
  }

  function abrir(dialogo, conteudo, origem, focoInicial, descricao) {
    if (dialogo.open) dialogo.close();
    dialogo.replaceChildren(conteudo);
    if (descricao) dialogo.setAttribute("aria-describedby", descricao);
    else dialogo.removeAttribute("aria-describedby");
    dialogo._origem = origem || document.activeElement;
    dialogo.showModal();
    const alvo = focoInicial || dialogo.querySelector("[data-foco-inicial]") || dialogo.querySelector("button, input, textarea");
    if (alvo) alvo.focus({ preventScroll: true });
  }

  function botaoFechar(dialogo, rotulo = "Fechar") {
    const botao = el("button", "icone-botao");
    botao.type = "button";
    botao.setAttribute("aria-label", rotulo);
    ui.icone(botao, "fechar");
    botao.addEventListener("click", () => dialogo.close());
    return botao;
  }

  function estruturaFolha(dialogo, titulo) {
    const caixa = el("div", "folha-conteudo");
    const cabecalho = el("header", "folha-cabecalho");
    cabecalho.appendChild(botaoFechar(dialogo));
    const h2 = el("h2", "folha-titulo", titulo);
    h2.id = `${dialogo.id}-titulo`;
    cabecalho.appendChild(h2);
    caixa.appendChild(cabecalho);
    const corpo = el("div", "folha-corpo");
    caixa.appendChild(corpo);
    return { caixa, corpo };
  }

  function folha() {
    return document.getElementById("folha");
  }

  // Lista interativa: seções, linhas com título e descrição, seleção única e botão Enviar.
  function abrirLista(mensagem, aoEnviar, origem, disponivel) {
    const dialogo = folha();
    const { caixa, corpo } = estruturaFolha(dialogo, mensagem.lista.titulo || mensagem.lista.rotulo);
    const grupo = el("div", "lista-opcoes");
    grupo.setAttribute("role", "radiogroup");
    grupo.setAttribute("aria-label", mensagem.lista.titulo || mensagem.lista.rotulo);
    const enviar = el("button", "botao-redondo botao-enviar-lista");
    enviar.type = "button";
    enviar.disabled = true;
    enviar.setAttribute("aria-label", "Enviar");
    ui.icone(enviar, "enviar");
    let escolhida = null;
    const nome = `linha-${mensagem.id}`;
    for (const secao of mensagem.lista.secoes) {
      if (secao.titulo) grupo.appendChild(el("h3", "lista-secao", secao.titulo));
      for (const acaoId of secao.acoes) {
        const acao = mensagem.acoes.find((item) => item.id === acaoId);
        const rotulo = el("label", "linha-lista");
        const textos = el("span", "linha-textos");
        textos.appendChild(el("span", "linha-titulo", acao.titulo));
        if (acao.descricao) textos.appendChild(el("span", "linha-descricao", acao.descricao));
        const radio = el("input");
        radio.type = "radio";
        radio.name = nome;
        radio.value = acao.id;
        radio.disabled = !disponivel(mensagem, acao);
        if (radio.disabled) textos.appendChild(el("small", null, "Indisponível"));
        radio.addEventListener("change", () => {
          escolhida = acao.id;
          enviar.disabled = false;
        });
        rotulo.appendChild(textos);
        rotulo.appendChild(radio);
        grupo.appendChild(rotulo);
      }
    }
    corpo.appendChild(grupo);
    const rodape = el("div", "folha-rodape");
    rodape.appendChild(enviar);
    caixa.appendChild(rodape);
    enviar.addEventListener("click", () => {
      if (!escolhida) return;
      dialogo._aoFechar = () => aoEnviar(escolhida);
      dialogo._origem = null;
      dialogo.close();
    });
    abrir(dialogo, caixa, origem, grupo.querySelector("input:enabled"));
  }

  function itemGrade(rotulo, icone, cor, aoTocar) {
    const botao = el("button", "item-grade");
    botao.type = "button";
    const circulo = el("span", `circulo circulo-${cor}`);
    ui.icone(circulo, icone);
    botao.appendChild(circulo);
    botao.appendChild(el("span", "item-rotulo", rotulo));
    botao.addEventListener("click", aoTocar);
    return botao;
  }

  // Folha de anexos em grade: Documento, Câmera, Galeria, Áudio, Localização, Contato.
  function abrirAnexos(acoes, origem) {
    const dialogo = folha();
    const { caixa, corpo } = estruturaFolha(dialogo, "Anexar");
    const grade = el("div", "grade-anexos");
    const depois = (funcao) => () => {
      dialogo._aoFechar = funcao;
      dialogo._origem = null;
      dialogo.close();
    };
    grade.appendChild(itemGrade("Documento", "documento", "roxo", depois(acoes.documento)));
    grade.appendChild(itemGrade("Câmera", "camera", "rosa", depois(acoes.camera)));
    grade.appendChild(itemGrade("Galeria", "galeria", "lilas", depois(acoes.galeria)));
    grade.appendChild(itemGrade("Áudio", "audio", "laranja", depois(acoes.audio)));
    grade.appendChild(itemGrade("Localização", "pin", "verde", depois(acoes.localizacao)));
    grade.appendChild(itemGrade("Contato", "contato", "azul", depois(acoes.contato)));
    corpo.appendChild(grade);
    abrir(dialogo, caixa, origem);
  }

  function abrirEmojis(aoEscolher, origem) {
    const dialogo = folha();
    const { caixa, corpo } = estruturaFolha(dialogo, "Emojis");
    const grade = el("div", "grade-emojis");
    for (const emoji of EMOJIS) {
      const botao = el("button", "emoji", emoji);
      botao.type = "button";
      botao.setAttribute("aria-label", `Inserir ${emoji}`);
      botao.addEventListener("click", () => {
        dialogo._aoFechar = () => aoEscolher(emoji);
        dialogo.close();
      });
      grade.appendChild(botao);
    }
    corpo.appendChild(grade);
    abrir(dialogo, caixa, origem);
  }

  function linhaOpcao(icone, titulo, descricao, aoTocar) {
    const botao = el("button", "linha-opcao");
    botao.type = "button";
    const circulo = el("span", "circulo circulo-verde pequeno");
    ui.icone(circulo, icone);
    botao.appendChild(circulo);
    const textos = el("span", "linha-textos");
    textos.appendChild(el("span", "linha-titulo", titulo));
    if (descricao) textos.appendChild(el("span", "linha-descricao", descricao));
    botao.appendChild(textos);
    botao.addEventListener("click", aoTocar);
    return botao;
  }

  // Folha de localização: localização atual ou uma região de demonstração.
  function abrirLocalizacao(acoes, origem) {
    const dialogo = folha();
    const { caixa, corpo } = estruturaFolha(dialogo, "Enviar localização");
    const mapa = el("div", "folha-mapa");
    ui.icone(mapa, "mapa");
    corpo.appendChild(mapa);
    corpo.appendChild(linhaOpcao("alvo", "Usar a localização do aparelho", "Só para achar a cidade. Nada sai do seu aparelho e a posição não fica guardada", () => {
      dialogo._aoFechar = acoes.aoAtual;
      dialogo._origem = null;
      dialogo.close();
    }));
    // Ou escolher a cidade à mão (pode ser diferente de onde a pessoa está agora).
    const catalogo = SeuZe.catalogo;
    for (const recorte of catalogo.ordemRecortes) {
      corpo.appendChild(el("h3", "lista-secao", catalogo.recortes[recorte].nome));
      for (const id of catalogo.regioesDoRecorte(recorte)) {
        corpo.appendChild(linhaOpcao("pin", catalogo.regioes[id].nome, catalogo.regioes[id].rotulo, () => {
          dialogo._aoFechar = () => acoes.aoRegiao(id);
          dialogo._origem = null;
          dialogo.close();
        }));
      }
    }
    abrir(dialogo, caixa, origem);
  }

  // Galeria: 3 imagens de exemplo por categoria e "Escolher do aparelho".
  function abrirGaleria(acoes, origem, categoriaPreferida) {
    const dialogo = folha();
    const { caixa, corpo } = estruturaFolha(dialogo, "Galeria");
    const catalogo = SeuZe.catalogo;
    const ordem = [...catalogo.ordemCategorias].sort((a, b) => (a === categoriaPreferida ? -1 : b === categoriaPreferida ? 1 : 0));
    const aparelho = el("button", "linha-opcao");
    aparelho.type = "button";
    const circulo = el("span", "circulo circulo-lilas pequeno");
    ui.icone(circulo, "galeria");
    aparelho.appendChild(circulo);
    aparelho.appendChild(el("span", "linha-titulo", "Escolher do aparelho"));
    aparelho.addEventListener("click", () => {
      dialogo._aoFechar = acoes.aoAparelho;
      dialogo._origem = null;
      dialogo.close();
    });
    corpo.appendChild(aparelho);
    for (const categoria of ordem) {
      corpo.appendChild(el("h3", "lista-secao", `Exemplos de ${catalogo.categorias[categoria].minuscula}`));
      const grade = el("div", "grade-fotos");
      for (const imagem of SeuZe.imagens.porCategoria(categoria)) {
        const botao = el("button", "foto-exemplo");
        botao.type = "button";
        botao.setAttribute("aria-label", imagem.alt);
        const img = el("img");
        img.src = imagem.src;
        img.alt = "";
        img.width = 120;
        img.height = 90;
        botao.appendChild(img);
        botao.addEventListener("click", () => {
          dialogo._aoFechar = () => acoes.aoExemplo(imagem);
          dialogo._origem = null;
          dialogo.close();
        });
        grade.appendChild(botao);
      }
      corpo.appendChild(grade);
    }
    abrir(dialogo, caixa, origem);
  }

  // Prévia da foto em tela escura, com legenda, X para cancelar e enviar.
  function previa(imagem, aoEnviar, aoCancelar) {
    const dialogo = document.getElementById("previa");
    const caixa = el("div", "previa-conteudo");
    const topo = el("header", "previa-topo");
    let enviada = false;
    topo.appendChild(botaoFechar(dialogo, "Cancelar envio"));
    caixa.appendChild(topo);
    const img = el("img", "previa-imagem");
    img.src = imagem.src;
    img.alt = imagem.alt;
    caixa.appendChild(img);
    const rodape = el("form", "previa-rodape");
    rodape.noValidate = true;
    const rotulo = el("label", "sr-only", "Legenda");
    rotulo.htmlFor = "previa-legenda";
    const legenda = el("input", "previa-legenda");
    legenda.id = "previa-legenda";
    legenda.type = "text";
    legenda.maxLength = 200;
    legenda.placeholder = "Adicione uma legenda...";
    legenda.autocomplete = "off";
    legenda.dataset.focoInicial = "";
    const enviar = el("button", "botao-redondo");
    enviar.type = "submit";
    enviar.setAttribute("aria-label", "Enviar foto");
    ui.icone(enviar, "enviar");
    rodape.appendChild(rotulo);
    rodape.appendChild(legenda);
    rodape.appendChild(enviar);
    rodape.addEventListener("submit", (evento) => {
      evento.preventDefault();
      enviada = true;
      const texto = legenda.value.trim();
      dialogo._aoFechar = () => aoEnviar(texto);
      dialogo._origem = null;
      dialogo.close();
    });
    caixa.appendChild(rodape);
    abrir(dialogo, caixa, null, legenda);
    dialogo._aoFechar = () => { if (!enviada && aoCancelar) aoCancelar(); };
  }

  function visualizar(src, alt, origem, alternativa) {
    const dialogo = document.getElementById("visualizador");
    const caixa = el("div", "previa-conteudo");
    const topo = el("header", "previa-topo");
    topo.appendChild(botaoFechar(dialogo, "Fechar imagem"));
    caixa.appendChild(topo);
    const img = el("img", "visualizador-imagem");
    if (alternativa && alternativa !== src) {
      img.addEventListener("error", () => { img.src = alternativa; }, { once: true });
    }
    img.src = src;
    img.alt = alt;
    caixa.appendChild(img);
    abrir(dialogo, caixa, origem);
  }

  function confirmar({ titulo, texto, confirmar: rotulo, aoConfirmar }, origem) {
    const dialogo = document.getElementById("confirmar");
    const caixa = el("div", "dialogo-conteudo");
    const h2 = el("h2", "dialogo-titulo", titulo);
    h2.id = "confirmar-titulo";
    caixa.appendChild(h2);
    caixa.appendChild(el("p", "dialogo-texto", texto));
    const botoes = el("div", "dialogo-botoes");
    const cancelar = el("button", "botao-texto", "Cancelar");
    cancelar.type = "button";
    cancelar.dataset.focoInicial = "";
    cancelar.addEventListener("click", () => dialogo.close());
    const ok = el("button", "botao-texto", rotulo);
    ok.type = "button";
    ok.addEventListener("click", () => {
      dialogo._aoFechar = aoConfirmar;
      dialogo._origem = null;
      dialogo.close();
    });
    botoes.appendChild(cancelar);
    botoes.appendChild(ok);
    caixa.appendChild(botoes);
    abrir(dialogo, caixa, origem, cancelar);
  }

  /*
   * Gravação de áudio (V5, D6): mostra o tempo e o estado da transcrição;
   * "Parar" leva à prévia, onde dá para ouvir, cancelar ou enviar.
   */
  function gravacao(acoes, origem) {
    const dialogo = folha();
    const { caixa, corpo } = estruturaFolha(dialogo, "Gravando áudio");
    const tempo = el("p", "gravacao-tempo", "0:00");
    tempo.setAttribute("role", "timer");
    corpo.appendChild(tempo);
    corpo.appendChild(el("p", "pagamento-legenda", acoes.transcrever ? "Fale normalmente. A transcrição aparece na prévia." : "Sem transcrição: depois você escreve o que disse."));
    const botoes = el("div", "dialogo-botoes");
    const cancelar = el("button", "botao-texto", "Cancelar");
    cancelar.type = "button";
    cancelar.addEventListener("click", () => {
      dialogo._aoFechar = acoes.aoCancelar;
      dialogo.close();
    });
    const parar = el("button", "botao-principal pagamento-pagar", "Parar");
    parar.type = "button";
    parar.dataset.focoInicial = "";
    parar.addEventListener("click", () => {
      dialogo._aoFechar = acoes.aoParar;
      dialogo._origem = null;
      dialogo.close();
    });
    botoes.appendChild(cancelar);
    corpo.appendChild(botoes);
    corpo.appendChild(parar);
    abrir(dialogo, caixa, origem, parar);
    dialogo._aoFechar = acoes.aoCancelar;
    dialogo._pararGravacao = parar;
    const inicio = performance.now();
    const intervalo = window.setInterval(() => {
      if (!dialogo.open) {
        window.clearInterval(intervalo);
        return;
      }
      const segundos = Math.floor((performance.now() - inicio) / 1000);
      tempo.textContent = `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, "0")}`;
    }, 250);
  }

  function pararGravacao() {
    const dialogo = folha();
    if (dialogo.open) dialogo._pararGravacao?.click();
  }

  function previaAudio(dados, acoes, origem) {
    const dialogo = folha();
    const { caixa, corpo } = estruturaFolha(dialogo, "Ouvir antes de enviar");
    const player = el("audio");
    player.controls = true;
    player.src = dados.src;
    corpo.appendChild(player);
    let transcricao;
    if (dados.transcricao) {
      const rotulo = el("label", "pagamento-legenda", "Confira a transcrição");
      rotulo.htmlFor = "audio-transcricao";
      transcricao = el("textarea", "audio-transcricao");
      transcricao.id = rotulo.htmlFor;
      transcricao.value = dados.transcricao;
      transcricao.maxLength = 500;
      corpo.append(rotulo, transcricao);
    } else {
      corpo.appendChild(el("p", "pagamento-legenda", dados.motivo || "Não deu para transcrever. Se enviar, o Seu Zé vai pedir que você escreva."));
    }
    const botoes = el("div", "dialogo-botoes");
    const cancelar = el("button", "botao-texto", "Descartar");
    cancelar.type = "button";
    cancelar.addEventListener("click", () => {
      dialogo._aoFechar = acoes.aoCancelar;
      dialogo.close();
    });
    botoes.appendChild(cancelar);
    corpo.appendChild(botoes);
    const enviar = el("button", "botao-principal pagamento-pagar", "Enviar áudio");
    enviar.type = "button";
    enviar.dataset.focoInicial = "";
    enviar.addEventListener("click", () => {
      dialogo._aoFechar = () => acoes.aoEnviar(transcricao?.value.trim() || "");
      dialogo._origem = null;
      dialogo.close();
    });
    corpo.appendChild(enviar);
    abrir(dialogo, caixa, origem);
    dialogo._aoFechar = acoes.aoCancelar;
  }

  /*
   * Folha de pagamento de teste (V5, D2). Aviso fixo, rubricas, desenho
   * inerte (não é QR Code: sem padrão Pix, chave, URL ou app bancário),
   * código copiável "DEMO SEM VALOR" e o botão "Pagar com Pix", que só
   * pede a confirmação ao provedor simulado e volta para a conversa.
   */
  function pagamento(dados, acoes, origem) {
    const dialogo = folha();
    const { caixa, corpo } = estruturaFolha(dialogo, "Pagamento");
    const nota = el("p", "pagamento-aviso", "Pagamento de teste. Nenhum dinheiro será movimentado.");
    nota.id = "pagamento-aviso";
    nota.setAttribute("role", "note");
    corpo.appendChild(nota);
    const resumo = el("div", "pagamento-resumo");
    const finalidade = dados.finalidade === "sinal" ? "Sinal da reserva" : dados.finalidade === "assinatura" ? "Mensalidade do Plano Pro" : dados.saldo ? "Saldo do serviço" : "Pagamento do serviço";
    resumo.appendChild(el("p", "pagamento-linha", `${finalidade} · ${dados.pedidoId ? `pedido ${dados.pedidoId}` : `ciclo ${dados.cicloId}`} · ${dados.cobrancaId}`));
    for (const linha of dados.linhas) resumo.appendChild(el("p", "pagamento-linha", linha));
    if (dados.totalAcordado) resumo.appendChild(el("p", "pagamento-linha", `Total acordado: ${dados.totalAcordado}`));
    if (dados.saldo) resumo.appendChild(el("p", "pagamento-linha", `Total final: ${dados.totalFinal}`));
    const rotuloValor = dados.finalidade === "sinal" ? "Sinal" : dados.saldo ? "Saldo" : "Total";
    resumo.appendChild(el("p", "pagamento-total", `${rotuloValor}: ${dados.valorTexto}`));
    corpo.appendChild(resumo);
    const pago = dados.estado === "confirmada" || dados.estado === "liquidada";
    if (pago) {
      corpo.appendChild(el("p", "pagamento-estado", "Pagamento confirmado ✅"));
      corpo.appendChild(el("p", "pagamento-recibo", `Recibo de teste ${dados.recibo} · ${dados.valorTexto}${dados.meio ? ` · ${dados.meio === "pix" ? "Pix" : "Cartão à vista"}` : ""} · SEM VALOR FINANCEIRO`));
    } else if (dados.estado === "estornada") {
      corpo.appendChild(el("p", "pagamento-estado", "Pagamento estornado."));
    } else if (dados.emAnalise) {
      corpo.appendChild(el("p", "pagamento-estado", "Este pagamento está em análise. Confira a atualização na conversa."));
    } else if (dados.preReservaEncerrada) {
      corpo.appendChild(el("p", "pagamento-estado", "Esta pré-reserva foi encerrada. Confira a proposta atual na conversa."));
    } else if (dados.finalidade === "assinatura" && dados.estado === "cancelada") {
      corpo.appendChild(el("p", "pagamento-estado", "Adesão cancelada. Este código foi encerrado."));
    } else if (dados.estado === "pendente" && dados.solicitadaEm != null) {
      corpo.appendChild(el("p", "pagamento-estado", "Pagamento enviado. Aguardando confirmação."));
    } else {
      corpo.appendChild(el("p", "pagamento-linha", "Pix"));
      const desenho = el("div", "pagamento-desenho");
      desenho.setAttribute("role", "img");
      desenho.setAttribute("aria-label", "Desenho ilustrativo. Não é um QR Code e não funciona em aplicativo de banco.");
      for (let i = 0; i < 49; i += 1) desenho.appendChild(el("span", (i * 7 + (i % 3)) % 5 < 2 ? "cheio" : ""));
      corpo.appendChild(desenho);
      corpo.appendChild(el("p", "pagamento-legenda", "Desenho ilustrativo, sem valor. Não use em app de banco."));
      const codigo = el("p", "pagamento-codigo", dados.codigo);
      corpo.appendChild(codigo);
      const copiar = el("button", "botao-texto", "Copiar código");
      copiar.type = "button";
      copiar.addEventListener("click", () => {
        if (navigator.clipboard) navigator.clipboard.writeText(dados.codigo).then(() => aviso("Código copiado."), () => aviso("Não deu para copiar."));
        else aviso("Selecione o código e copie pelo menu do navegador.");
      });
      corpo.appendChild(copiar);
      if (dados.estado === "pendente" && dados.venceEm) {
        const validade = new Date(dados.venceEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
        corpo.appendChild(el("p", "pagamento-legenda", `Válido até ${validade} no relógio da demonstração.`));
      }
      const pagar = el("button", "botao-principal pagamento-pagar", dados.estado === "pendente" ? "Pagar com Pix" : "Gerar novo código");
      pagar.type = "button";
      pagar.addEventListener("click", () => {
        dialogo._aoFechar = () => acoes.aoPagar("pix");
        dialogo._origem = null;
        dialogo.close();
      });
      corpo.appendChild(pagar);
      if (dados.estado === "pendente") {
        const cartao = el("button", "botao-texto", "Pagar com cartão à vista");
        cartao.type = "button";
        cartao.addEventListener("click", () => {
          dialogo._aoFechar = () => acoes.aoPagar("cartao");
          dialogo._origem = null;
          dialogo.close();
        });
        corpo.appendChild(cartao);
      }
    }
    abrir(dialogo, caixa, origem, null, nota.id);
  }

  /*
   * Código de recuperação (D5): mostrado uma vez, fora do chat, com opção de
   * copiar. Não é guardado em lugar nenhum além do verificador da conta.
   */
  function codigoRecuperacao(codigo, origem) {
    const dialogo = document.getElementById("confirmar");
    const caixa = el("div", "dialogo-conteudo");
    const h2 = el("h2", "dialogo-titulo", "Seu código de recuperação");
    h2.id = "confirmar-titulo";
    caixa.appendChild(h2);
    caixa.appendChild(el("p", "dialogo-codigo", codigo));
    caixa.appendChild(el("p", "dialogo-texto", "Anote este código. Se esquecer a senha, ele permite criar outra. Ele não aparece de novo e nenhum e-mail é enviado neste teste."));
    const botoes = el("div", "dialogo-botoes");
    const copiar = el("button", "botao-texto", "Copiar");
    copiar.type = "button";
    copiar.addEventListener("click", () => {
      if (navigator.clipboard) navigator.clipboard.writeText(codigo).then(() => aviso("Código copiado."), () => aviso("Não deu para copiar. Anote o código."));
    });
    const ok = el("button", "botao-texto", "Anotei");
    ok.type = "button";
    ok.dataset.focoInicial = "";
    ok.addEventListener("click", () => dialogo.close());
    botoes.appendChild(copiar);
    botoes.appendChild(ok);
    caixa.appendChild(botoes);
    abrir(dialogo, caixa, origem, ok);
  }

  function aviso(texto) {
    const barra = document.getElementById("aviso");
    barra.textContent = "";
    barra.classList.remove("visivel");
    window.clearTimeout(temporizadorAviso);
    window.requestAnimationFrame(() => {
      barra.textContent = texto;
      barra.classList.add("visivel");
    });
    temporizadorAviso = window.setTimeout(() => barra.classList.remove("visivel"), 3200);
  }

  function fecharTudo() {
    for (const dialogo of document.querySelectorAll("dialog[open]:not(#demo-painel)")) {
      dialogo._aoFechar = null;
      dialogo._origem = null;
      dialogo.close();
    }
  }

  function iniciar(campo) {
    campoPadrao = campo;
    for (const dialogo of document.querySelectorAll("dialog:not(#demo-painel)")) prepararDialogo(dialogo);
  }

  ui.folhas = {
    EMOJIS, iniciar, abrir, estruturaFolha, botaoFechar, abrirLista, abrirAnexos, abrirEmojis, abrirLocalizacao, abrirGaleria,
    previa, visualizar, confirmar, codigoRecuperacao, pagamento, gravacao, pararGravacao, previaAudio, aviso, fecharTudo, focar,
  };
})(globalThis);
