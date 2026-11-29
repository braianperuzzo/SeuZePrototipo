"use strict";

/*
 * Cabeçalho, lista de conversas, perfil comercial e avatar com ponto de troca.
 */
(function (root) {
  const SeuZe = root.SeuZe;
  const ui = SeuZe.ui;
  const { el } = ui.mensagens;

  const AVATAR = {
    monograma: { pequeno: "assets/avatar/monograma.svg", grande: "assets/avatar/monograma.svg", icone: "assets/avatar/avatar-192.png" },
    personagem: { pequeno: "assets/avatar/personagem.webp", grande: "assets/avatar/personagem-1024.webp", icone: "assets/avatar/personagem.webp" },
  };
  let avatarAtual = AVATAR.monograma;

  function aplicarAvatar(origem = avatarAtual) {
    avatarAtual = origem;
    for (const imagem of document.querySelectorAll("img.avatar-ze")) {
      imagem.src = imagem.classList.contains("avatar-grande") ? origem.grande : origem.pequeno;
    }
    const icone = document.querySelector('link[rel="icon"]');
    if (icone) icone.href = origem.icone;
  }

  // Ponto de troca: AVATAR = "personagem" usa os arquivos do personagem, se existirem; senão, o monograma.
  function configurarAvatar(config) {
    if (config.AVATAR !== "personagem") {
      aplicarAvatar(AVATAR.monograma);
      return;
    }
    const sonda = new Image();
    sonda.onload = () => aplicarAvatar(AVATAR.personagem);
    sonda.onerror = () => aplicarAvatar(AVATAR.monograma);
    sonda.src = AVATAR.personagem.pequeno;
  }

  function imagemAvatar(classe, tamanho) {
    const imagem = el("img", `avatar-ze ${classe}`);
    imagem.alt = "";
    imagem.width = tamanho;
    imagem.height = tamanho;
    imagem.src = classe.includes("avatar-grande") ? avatarAtual.grande : avatarAtual.pequeno;
    return imagem;
  }

  function status(texto) {
    const alvo = document.getElementById("contato-status");
    if (alvo.textContent !== texto) alvo.textContent = texto;
  }

  function mostrarLista(resumo, aoAbrir) {
    const conversa = document.getElementById("tela-conversa");
    const lista = document.getElementById("tela-lista");
    const caixa = document.getElementById("lista-conversas");
    const botao = el("button", "item-conversa");
    botao.type = "button";
    botao.appendChild(imagemAvatar("avatar-lista", 48));
    const textos = el("span", "item-conversa-textos");
    const topo = el("span", "item-conversa-topo");
    topo.appendChild(el("span", "item-conversa-nome", "Seu Zé"));
    topo.appendChild(el("span", "item-conversa-hora", resumo.hora || ""));
    textos.appendChild(topo);
    textos.appendChild(el("span", "item-conversa-ultima", resumo.texto || "Toque para conversar"));
    botao.appendChild(textos);
    botao.setAttribute("aria-label", `Seu Zé. ${resumo.texto || "Sem mensagens"}${resumo.hora ? `, ${resumo.hora}` : ""}`);
    botao.addEventListener("click", () => {
      lista.hidden = true;
      conversa.hidden = false;
      aoAbrir();
    });
    caixa.replaceChildren(botao);
    conversa.hidden = true;
    lista.hidden = false;
    botao.focus({ preventScroll: true });
  }

  function acaoPerfil(icone, rotulo, aoTocar) {
    const botao = el("button", "acao-perfil");
    botao.type = "button";
    const caixa = el("span", "acao-perfil-icone");
    ui.icone(caixa, icone);
    botao.appendChild(caixa);
    botao.appendChild(el("span", null, rotulo));
    botao.addEventListener("click", aoTocar);
    return botao;
  }

  function bloco(classe) {
    return el("section", `perfil-bloco ${classe || ""}`.trim());
  }

  // Perfil comercial em tela cheia (seção 8.7).
  function abrirPerfil({ fotos, silenciado, aoSilenciar }, origem) {
    const dialogo = document.getElementById("perfil");
    const caixa = el("div", "perfil-conteudo");
    const topo = el("header", "perfil-topo");
    const voltar = el("button", "icone-botao");
    voltar.type = "button";
    voltar.setAttribute("aria-label", "Voltar à conversa");
    ui.icone(voltar, "voltar");
    voltar.addEventListener("click", () => dialogo.close());
    topo.appendChild(voltar);
    caixa.appendChild(topo);

    const identidade = bloco("perfil-identidade");
    const ampliar = el("button", "perfil-avatar");
    ampliar.type = "button";
    ampliar.setAttribute("aria-label", "Ampliar foto do perfil");
    ampliar.appendChild(imagemAvatar("avatar-perfil", 132));
    ampliar.addEventListener("click", () => ui.folhas.visualizar(avatarAtual.grande, "Foto do perfil de Seu Zé: monograma Z", ampliar));
    identidade.appendChild(ampliar);
    const titulo = el("h2", "perfil-nome", "Seu Zé");
    titulo.id = "perfil-titulo";
    identidade.appendChild(titulo);
    identidade.appendChild(el("p", "perfil-tipo", "Conta comercial"));
    const acoes = el("div", "perfil-acoes");
    acoes.appendChild(acaoPerfil("ligar", "Áudio", () => ui.folhas.aviso("Chamadas não estão disponíveis nesta demonstração.")));
    acoes.appendChild(acaoPerfil("video", "Vídeo", () => ui.folhas.aviso("Chamadas não estão disponíveis nesta demonstração.")));
    acoes.appendChild(acaoPerfil("pesquisar", "Pesquisar", () => ui.folhas.aviso("A pesquisa não está disponível nesta demonstração.")));
    identidade.appendChild(acoes);
    caixa.appendChild(identidade);

    const descricao = bloco();
    descricao.appendChild(el("p", "perfil-descricao", "Te ajudo a contratar encanador, eletricista e pequenos reparos pelo WhatsApp."));
    const categoria = el("p", "perfil-linha");
    const iconeCategoria = el("span", "perfil-linha-icone");
    ui.icone(iconeCategoria, "loja");
    categoria.appendChild(iconeCategoria);
    categoria.appendChild(el("span", null, "Serviços domésticos"));
    descricao.appendChild(categoria);
    caixa.appendChild(descricao);

    const sobre = bloco("perfil-sobre");
    sobre.appendChild(el("h3", "perfil-subtitulo", "Sobre esta conta"));
    sobre.appendChild(el("p", null, "Conta de demonstração do projeto acadêmico ZeTech (MBA FIAP). Profissionais, valores, avaliações e respostas são fictícios. Nenhuma contratação real."));
    sobre.appendChild(el("p", null, "Nesta demonstração, seus dados fictícios ficam guardados só neste navegador e podem ser apagados a qualquer momento em Minha conta."));
    caixa.appendChild(sobre);

    const midia = bloco("perfil-midia");
    const cabecalhoMidia = el("h3", "perfil-subtitulo", "Mídia, links e docs");
    midia.appendChild(cabecalhoMidia);
    if (fotos.length) {
      cabecalhoMidia.appendChild(el("span", "perfil-contagem", String(fotos.length)));
      const grade = el("div", "perfil-fotos");
      for (const foto of fotos) {
        const botao = el("button", "perfil-foto");
        botao.type = "button";
        botao.setAttribute("aria-label", `Ampliar foto: ${foto.alt}`);
        const img = el("img");
        img.src = foto.src;
        img.alt = "";
        botao.appendChild(img);
        botao.addEventListener("click", () => ui.folhas.visualizar(foto.src, foto.alt, botao));
        grade.appendChild(botao);
      }
      midia.appendChild(grade);
    } else {
      midia.appendChild(el("p", "perfil-vazio", "Nenhuma foto nesta conversa."));
    }
    caixa.appendChild(midia);

    const notificacoes = bloco();
    const chave = el("button", "perfil-chave");
    chave.type = "button";
    chave.setAttribute("role", "switch");
    const iconeSino = el("span", "perfil-linha-icone");
    ui.icone(iconeSino, "sino");
    chave.appendChild(iconeSino);
    const textoChave = el("span", "perfil-chave-texto", "Silenciar notificações");
    chave.appendChild(textoChave);
    const estado = el("span", "perfil-chave-estado");
    chave.appendChild(estado);
    const pintar = (ligado) => {
      chave.setAttribute("aria-checked", String(ligado));
      estado.textContent = ligado ? "Ativado" : "Desativado";
    };
    let ligado = silenciado;
    pintar(ligado);
    chave.addEventListener("click", () => {
      ligado = !ligado;
      pintar(ligado);
      aoSilenciar(ligado);
    });
    notificacoes.appendChild(chave);
    caixa.appendChild(notificacoes);

    ui.folhas.abrir(dialogo, caixa, origem, voltar);
  }

  ui.telas = { AVATAR, configurarAvatar, aplicarAvatar, status, mostrarLista, abrirPerfil, imagemAvatar };
})(globalThis);
