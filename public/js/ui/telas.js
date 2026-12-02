"use strict";

/*
 * Cabeçalho, lista de conversas, perfil comercial e avatar com ponto de troca.
 */
(function (root) {
  const SeuZe = root.SeuZe;
  const ui = SeuZe.ui;
  const { el } = ui.mensagens;

  /*
   * Avatar (seção 8.3 da v4): o personagem fornecido pelo responsável é o
   * padrão; o monograma fica só como alternativa técnica, se a imagem não
   * carregar. pequeno: cabeçalho, lista e Flows; medio: foto do perfil;
   * grande: foto ampliada.
   */
  const AVATAR = {
    monograma: {
      pequeno: "assets/avatar/monograma.svg", medio: "assets/avatar/monograma.svg", grande: "assets/avatar/monograma.svg",
      icones: ["assets/avatar/avatar-192.png", "assets/avatar/avatar-192.png"], descricao: "Foto do perfil de Seu Zé: monograma Z",
    },
    personagem: {
      pequeno: "assets/avatar/seu-ze-192.webp", medio: "assets/avatar/seu-ze-512.webp", grande: "assets/avatar/seu-ze-1024.webp",
      icones: ["assets/avatar/favicon-32.png", "assets/avatar/favicon-192.png"],
      descricao: "Seu Zé, personagem da ZeTech: senhor sorridente de barba grisalha e camisa polo verde",
    },
    profissional: {
      pequeno: "assets/avatar/seu-ze-profissional-192.jpg",
      medio: "assets/avatar/seu-ze-profissional-512.jpg",
      grande: "assets/avatar/seu-ze-profissional-1024.jpg",
      icones: ["assets/avatar/seu-ze-profissional-32.png", "assets/avatar/seu-ze-profissional-192.png"],
      descricao: "Seu Zé, atendimento ao profissional",
    },
  };
  const CANAIS = {
    cliente: {
      nome: "Seu Zé",
      tipo: "Atendimento ao cliente",
      descricao: "Encontre profissionais para cuidar da sua casa. Peça um orçamento, combine o horário e acompanhe o atendimento por aqui.",
      categoria: "Serviços domésticos",
    },
    profissional: {
      nome: "Seu Zé | Prestadores",
      tipo: "Atendimento ao profissional",
      descricao: "Receba pedidos de serviços residenciais, negocie valores e combine horários com seus clientes. Consulte sua agenda e acompanhe seus ganhos.",
      categoria: "Prestadores de serviços residenciais",
    },
  };
  let avatarAtual = AVATAR.personagem;
  let canalAtual = "cliente";
  let personagemDisponivel = true;

  function fonteDe(imagem, origem) {
    if (imagem.classList.contains("avatar-grande")) return origem.grande;
    if (imagem.classList.contains("avatar-perfil")) return origem.medio;
    return origem.pequeno;
  }

  const fontesAvatar = new WeakMap();

  function definirFonte(imagem, fonte) {
    if (fontesAvatar.get(imagem) === fonte) return;
    if (!fontesAvatar.has(imagem)) {
      imagem.addEventListener("error", () => {
        if (imagem.getAttribute("src") !== AVATAR.monograma.pequeno) imagem.src = AVATAR.monograma.pequeno;
      });
    }
    fontesAvatar.set(imagem, fonte);
    if (imagem.getAttribute("src") !== fonte) imagem.src = fonte;
    else if (imagem.complete && !imagem.naturalWidth && fonte !== AVATAR.monograma.pequeno) imagem.src = AVATAR.monograma.pequeno;
  }

  function aplicarAvatar(origem = avatarAtual) {
    avatarAtual = origem;
    for (const imagem of document.querySelectorAll("img.avatar-ze")) definirFonte(imagem, fonteDe(imagem, origem));
    const icones = document.querySelectorAll('link[rel="icon"]');
    icones.forEach((link, indice) => { link.href = origem.icones[Math.min(indice, origem.icones.length - 1)]; });
  }

  // Ponto de troca: AVATAR = "personagem" usa as imagens do personagem; se não carregarem, o monograma.
  function configurarAvatar(config) {
    personagemDisponivel = config.AVATAR === "personagem";
    configurarCanal(canalAtual);
  }

  function configurarCanal(perspectiva) {
    canalAtual = perspectiva === "profissional" ? "profissional" : "cliente";
    const canal = CANAIS[canalAtual];
    aplicarAvatar(personagemDisponivel
      ? (canalAtual === "profissional" ? AVATAR.profissional : AVATAR.personagem)
      : AVATAR.monograma);
    const nome = document.querySelector(".contato-nome");
    const contato = document.querySelector(".contato");
    const conversa = document.getElementById("tela-conversa");
    const titulo = conversa && conversa.querySelector("h1");
    if (nome) nome.textContent = canal.nome;
    if (contato) contato.setAttribute("aria-label", `Dados de ${canal.nome}`);
    if (conversa) conversa.setAttribute("aria-label", `Conversa com ${canal.nome}`);
    if (titulo) titulo.textContent = `Conversa com ${canal.nome}`;
  }

  function imagemAvatar(classe, tamanho, origem = avatarAtual) {
    const imagem = el("img", `avatar-ze ${classe}`);
    imagem.alt = "";
    imagem.width = tamanho;
    imagem.height = tamanho;
    imagem.decoding = "async";
    definirFonte(imagem, fonteDe(imagem, origem));
    return imagem;
  }

  function status(texto) {
    const alvo = document.getElementById("contato-status");
    if (alvo.textContent !== texto) alvo.textContent = texto;
  }

  function mostrarLista(resumo, aoAbrir, aoTrocar) {
    const conversa = document.getElementById("tela-conversa");
    const lista = document.getElementById("tela-lista");
    const caixa = document.getElementById("lista-conversas");
    const botao = el("button", "item-conversa");
    botao.type = "button";
    botao.appendChild(imagemAvatar("avatar-lista", 48));
    const textos = el("span", "item-conversa-textos");
    const topo = el("span", "item-conversa-topo");
    topo.appendChild(el("span", "item-conversa-nome", CANAIS[canalAtual].nome));
    topo.appendChild(el("span", "item-conversa-hora", resumo.hora || ""));
    textos.appendChild(topo);
    textos.appendChild(el("span", "item-conversa-ultima", resumo.texto || "Toque para conversar"));
    botao.appendChild(textos);
    botao.setAttribute("aria-label", `${CANAIS[canalAtual].nome}. ${resumo.texto || "Sem mensagens"}${resumo.hora ? `, ${resumo.hora}` : ""}`);
    botao.addEventListener("click", () => {
      lista.hidden = true;
      conversa.hidden = false;
      aoAbrir();
    });
    const outroCanal = canalAtual === "cliente" ? "profissional" : "cliente";
    const outro = el("button", "item-conversa");
    outro.type = "button";
    const origem = personagemDisponivel ? (outroCanal === "profissional" ? AVATAR.profissional : AVATAR.personagem) : AVATAR.monograma;
    const foto = imagemAvatar("avatar-lista", 48, origem);
    // O avatar deste item pertence ao outro canal e não acompanha o cabeçalho.
    foto.classList.remove("avatar-ze");
    outro.append(foto, el("span", "item-conversa-nome", CANAIS[outroCanal].nome));
    outro.addEventListener("click", () => aoTrocar(outroCanal));
    caixa.replaceChildren(botao, outro);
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
  function abrirPerfil({ fotos, silenciado, aoSilenciar, privacidade }, origem) {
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
    const canal = CANAIS[canalAtual];
    const ampliar = el("button", "perfil-avatar");
    ampliar.type = "button";
    ampliar.setAttribute("aria-label", `Ampliar foto do perfil de ${canal.nome}`);
    ampliar.appendChild(imagemAvatar("avatar-perfil", 132));
    ampliar.addEventListener("click", () => ui.folhas.visualizar(avatarAtual.grande, avatarAtual.descricao, ampliar, AVATAR.monograma.grande));
    identidade.appendChild(ampliar);
    const titulo = el("h2", "perfil-nome", canal.nome);
    titulo.id = "perfil-titulo";
    identidade.appendChild(titulo);
    identidade.appendChild(el("p", "perfil-tipo", canal.tipo));
    const acoes = el("div", "perfil-acoes");
    acoes.appendChild(acaoPerfil("ligar", "Áudio", () => ui.folhas.aviso("Chamadas não estão disponíveis nesta demonstração.")));
    acoes.appendChild(acaoPerfil("video", "Vídeo", () => ui.folhas.aviso("Chamadas não estão disponíveis nesta demonstração.")));
    acoes.appendChild(acaoPerfil("pesquisar", "Pesquisar", () => ui.folhas.aviso("A pesquisa não está disponível nesta demonstração.")));
    identidade.appendChild(acoes);
    caixa.appendChild(identidade);

    const descricao = bloco("perfil-sobre");
    descricao.appendChild(el("h3", "perfil-subtitulo", "Sobre esta conta"));
    descricao.appendChild(el("p", "perfil-descricao", canal.descricao));
    const categoria = el("p", "perfil-linha");
    const iconeCategoria = el("span", "perfil-linha-icone");
    ui.icone(iconeCategoria, "loja");
    categoria.appendChild(iconeCategoria);
    categoria.appendChild(el("span", null, canal.categoria));
    descricao.appendChild(categoria);
    caixa.appendChild(descricao);

    const detalhes = el("details", "perfil-bloco perfil-privacidade");
    const resumo = el("summary", null, "Informações e privacidade");
    detalhes.appendChild(resumo);
    detalhes.appendChild(el("p", null, "Use dados fictícios. Não há contratações nem cobranças reais. O cadastro e os registros dos pedidos ficam neste navegador. As mensagens, fotos, áudios e pontos de referência ficam na aba até a recarga."));
    detalhes.appendChild(el("p", null, "Para apagar seus dados, abra Minha conta e escolha Excluir meus dados."));
    detalhes.open = Boolean(privacidade);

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

    caixa.appendChild(detalhes);
    ui.folhas.abrir(dialogo, caixa, origem, privacidade ? resumo : voltar);
    if (privacidade) resumo.scrollIntoView({ block: "center" });
  }

  ui.telas = { AVATAR, CANAIS, configurarAvatar, configurarCanal, aplicarAvatar, status, mostrarLista, abrirPerfil, imagemAvatar };
})(globalThis);
