"use strict";

/*
 * Criação de balões, tiques e botões. Texto vindo do usuário, dos dados ou
 * de mensagens entra no DOM só por textContent ou createTextNode.
 */
(function (root) {
  const SeuZe = root.SeuZe;
  const ui = SeuZe.ui;
  const clock = SeuZe.clock;

  function el(tag, classe, texto) {
    const elemento = document.createElement(tag);
    if (classe) elemento.className = classe;
    if (texto !== undefined && texto !== null) elemento.textContent = texto;
    return elemento;
  }

  // Formatação do WhatsApp: *negrito*, _itálico_, ~tachado~. Montada por DOM.
  function formatar(destino, texto) {
    const linhas = String(texto ?? "").split("\n");
    let anteriorVazia = false;
    linhas.forEach((linha, indice) => {
      if (!linha.trim() && indice > 0) {
        anteriorVazia = true;
        return;
      }
      if (indice > 0) {
        const quebra = document.createElement("br");
        destino.appendChild(quebra);
        if (anteriorVazia) destino.appendChild(el("span", "respiro"));
      }
      anteriorVazia = false;
      const partes = linha.split(/(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/);
      for (const parte of partes) {
        if (!parte) continue;
        const marca = parte.charAt(0);
        if (parte.length > 2 && marca === parte.charAt(parte.length - 1) && "*_~".includes(marca)) {
          const tag = marca === "*" ? "strong" : marca === "_" ? "em" : "s";
          destino.appendChild(el(tag, null, parte.slice(1, -1)));
        } else {
          destino.appendChild(document.createTextNode(parte));
        }
      }
    });
    return destino;
  }

  const ROTULO_STATUS = { enviando: "enviando", enviada: "enviada", entregue: "entregue", lida: "lida" };

  function tiques(mensagem) {
    const caixa = el("span", `tiques status-${mensagem.status}`);
    caixa.setAttribute("role", "img");
    caixa.setAttribute("aria-label", ROTULO_STATUS[mensagem.status] || "enviada");
    ui.icone(caixa, mensagem.status === "enviada" || mensagem.status === "enviando" ? "tique1" : "tique2");
    return caixa;
  }

  function meta(mensagem) {
    const caixa = el("span", "meta");
    const hora = el("time", null, clock.hora(mensagem.em));
    hora.dateTime = new Date(mensagem.em).toISOString();
    caixa.appendChild(hora);
    if (mensagem.autor !== "ze") caixa.appendChild(tiques(mensagem));
    return caixa;
  }

  function botaoAcao(mensagem, acao, aoAgir) {
    const botao = el("button", "botao-resposta", acao.titulo);
    botao.type = "button";
    botao.dataset.acaoId = acao.id;
    botao.addEventListener("click", () => aoAgir(mensagem.id, acao.id, botao));
    return botao;
  }

  /*
   * Cria o elemento de uma mensagem.
   * eventos: { aoAgir, aoAbrirLista, aoVerImagem, aoAbrirLocalizacao }
   */
  function criar(mensagem, eventos, disponivel) {
    if (mensagem.tipo === "aviso") {
      const aviso = el("div", "linha linha-aviso");
      aviso.dataset.id = mensagem.id;
      aviso.dataset.autor = "sistema";
      aviso.appendChild(el("p", "aviso-sistema", mensagem.texto));
      return aviso;
    }
    const saida = mensagem.autor !== "ze";
    const linha = el("div", `linha ${saida ? "linha-saida" : "linha-entrada"}`);
    linha.dataset.id = mensagem.id;
    linha.dataset.autor = mensagem.autor;
    const balao = el("div", `balao balao-${mensagem.tipo}`);
    linha.appendChild(balao);

    const quem = saida ? "Você" : "Seu Zé";
    balao.appendChild(el("span", "sr-only", `${quem}, ${clock.hora(mensagem.em)}: `));

    if (mensagem.tipo === "template" && mensagem.cabecalho && mensagem.cabecalho.imagem) {
      const botao = el("button", "miniatura template-imagem");
      botao.type = "button";
      const imagem = el("img");
      imagem.src = mensagem.cabecalho.imagem.src;
      imagem.alt = mensagem.cabecalho.imagem.alt;
      botao.setAttribute("aria-label", `Ampliar foto: ${mensagem.cabecalho.imagem.alt}`);
      botao.appendChild(imagem);
      botao.addEventListener("click", () => eventos.aoVerImagem(imagem.src, imagem.alt, botao));
      balao.appendChild(botao);
    }
    if (mensagem.tipo === "template" && mensagem.titulo) balao.appendChild(el("strong", "template-titulo", mensagem.titulo));

    if (mensagem.tipo === "imagem" && mensagem.imagem) {
      const botao = el("button", "miniatura");
      botao.type = "button";
      botao.setAttribute("aria-label", `Ampliar foto: ${mensagem.imagem.alt}`);
      const imagem = el("img");
      imagem.src = mensagem.imagem.src;
      imagem.alt = mensagem.imagem.alt;
      botao.appendChild(imagem);
      botao.addEventListener("click", () => eventos.aoVerImagem(imagem.src, imagem.alt, botao));
      balao.appendChild(botao);
    }

    // V5: áudio gravado no aparelho (só na memória da aba), com a transcrição quando houver.
    if (mensagem.tipo === "audio" && mensagem.audio) {
      const caixa = el("div", "audio-mensagem");
      if (mensagem.audio.src) {
        const player = el("audio");
        player.controls = true;
        player.preload = "metadata";
        player.src = mensagem.audio.src;
        player.setAttribute("aria-label", `Mensagem de voz de ${mensagem.audio.duracao || 0} segundos`);
        caixa.appendChild(player);
      } else {
        caixa.appendChild(el("span", "audio-indisponivel", "Áudio enviado (não fica guardado ao recarregar)"));
      }
      if (mensagem.audio.transcricao) caixa.appendChild(el("p", "audio-transcricao", mensagem.audio.transcricao));
      balao.appendChild(caixa);
    }

    if (mensagem.tipo === "localizacao" && mensagem.local) {
      const local = el("div", "local");
      const mapa = el("div", "local-mapa");
      ui.icone(mapa, "mapa");
      local.appendChild(mapa);
      local.appendChild(el("strong", "local-titulo", mensagem.local.titulo));
      if (mensagem.local.subtitulo) local.appendChild(el("span", "local-subtitulo", mensagem.local.subtitulo));
      balao.appendChild(local);
    }

    let corpo = balao;
    if (mensagem.avatar) {
      balao.classList.add("balao-cartao");
      const avatar = el("span", "avatar-iniciais", mensagem.avatar.iniciais);
      avatar.setAttribute("aria-hidden", "true");
      avatar.style.backgroundColor = mensagem.avatar.cor;
      balao.appendChild(avatar);
      corpo = el("div", "cartao-corpo");
      balao.appendChild(corpo);
    }

    const conteudo = el("div", "conteudo");
    let ultimoTexto = null;
    if (mensagem.texto) {
      ultimoTexto = formatar(el("div", "texto"), mensagem.texto);
      conteudo.appendChild(ultimoTexto);
    }
    if (mensagem.tipo === "resposta_flow" && mensagem.detalhe) {
      ultimoTexto = el("div", "resposta-flow-detalhe", mensagem.detalhe);
      conteudo.appendChild(ultimoTexto);
    }
    if (mensagem.rodape) {
      ultimoTexto = el("div", "template-rodape", mensagem.rodape);
      conteudo.appendChild(ultimoTexto);
    }
    if (ultimoTexto) {
      const espaco = el("span", saida ? "espaco-meta espaco-meta-saida" : "espaco-meta");
      espaco.setAttribute("aria-hidden", "true");
      ultimoTexto.appendChild(espaco);
    } else {
      balao.classList.add("so-midia");
    }
    conteudo.appendChild(meta(mensagem));
    corpo.appendChild(conteudo);

    if (["botoes", "template", "pedido_localizacao"].includes(mensagem.tipo) && mensagem.acoes.length) {
      const grupo = el("div", "acoes-balao");
      for (const acao of mensagem.acoes) {
        const botao = botaoAcao(mensagem, acao, (id, acaoId, origem) => {
          if (acao.comando && acao.comando.tipo === "abrir_localizacao") eventos.aoAbrirLocalizacao(origem, id);
          else if (acao.comando && acao.comando.tipo === "abrir_pagamento" && eventos.aoAbrirPagamento) eventos.aoAbrirPagamento(acao.comando.cobrancaId, origem);
          else if (acao.comando?.tipo === "abrir_canal") eventos.aoAbrirCanal(acao.comando.canal);
          else eventos.aoAgir(id, acaoId, origem);
        });
        if (mensagem.tipo === "pedido_localizacao") {
          botao.classList.add("com-icone");
          const icone = el("span", "botao-icone");
          ui.icone(icone, "pin");
          botao.prepend(icone);
        }
        grupo.appendChild(botao);
      }
      balao.appendChild(grupo);
    }
    if (mensagem.tipo === "flow" && mensagem.acoes.length) {
      const grupo = el("div", "acoes-balao");
      const acao = mensagem.acoes[0];
      const botao = el("button", "botao-resposta botao-flow com-icone");
      botao.type = "button";
      const icone = el("span", "botao-icone");
      ui.icone(icone, "abrir");
      botao.appendChild(icone);
      botao.appendChild(document.createTextNode(acao.titulo));
      botao.setAttribute("aria-haspopup", "dialog");
      botao.addEventListener("click", () => eventos.aoAbrirFlow(mensagem.id, botao));
      grupo.appendChild(botao);
      balao.appendChild(grupo);
    }
    if (mensagem.tipo === "lista" && mensagem.lista) {
      const grupo = el("div", "acoes-balao");
      const botao = el("button", "botao-resposta botao-lista com-icone");
      botao.type = "button";
      const icone = el("span", "botao-icone");
      ui.icone(icone, "lista");
      botao.appendChild(icone);
      botao.appendChild(document.createTextNode(mensagem.lista.rotulo));
      botao.setAttribute("aria-haspopup", "dialog");
      botao.addEventListener("click", () => eventos.aoAbrirLista(mensagem.id, botao));
      grupo.appendChild(botao);
      balao.appendChild(grupo);
    }
    atualizar(linha, mensagem, disponivel);
    return linha;
  }

  // Atualiza só o que pode mudar: status, usada e escolhida.
  function atualizar(linha, mensagem, disponivel) {
    const caixa = linha.querySelector(".tiques");
    if (caixa && !caixa.classList.contains(`status-${mensagem.status}`)) caixa.replaceWith(tiques(mensagem));
    const botoes = linha.querySelectorAll(".botao-resposta");
    if (!mensagem.usada) {
      for (const botao of botoes) {
        const opcoes = botao.dataset.acaoId ? mensagem.acoes.filter((a) => a.id === botao.dataset.acaoId) : mensagem.acoes;
        botao.disabled = !opcoes.some((acao) => disponivel(mensagem, acao));
        const aviso = botao.querySelector(".acao-indisponivel");
        if (botao.disabled && !aviso) botao.appendChild(el("small", "acao-indisponivel", "Indisponível"));
        if (!botao.disabled && aviso) aviso.remove();
      }
    }
    if (mensagem.usada) {
      linha.classList.add("usada");
      if (mensagem.vencida) linha.classList.add("vencida");
      botoes.forEach((botao) => {
        botao.disabled = true;
        const escolhido = botao.dataset.acaoId && botao.dataset.acaoId === mensagem.escolhida;
        botao.classList.toggle("escolhida", Boolean(escolhido));
        if (escolhido && !botao.querySelector(".marca-escolha")) {
          const marca = el("span", "marca-escolha");
          ui.icone(marca, "check");
          botao.appendChild(marca);
          botao.setAttribute("aria-label", `${botao.textContent}, escolhida`);
        }
        if (!escolhido && mensagem.tipo === "lista" && mensagem.escolhida) botao.setAttribute("aria-label", `${botao.textContent}, já respondida`);
      });
    }
  }

  function separador(rotulo, dia) {
    const caixa = el("div", "separador");
    caixa.dataset.dia = dia;
    caixa.appendChild(el("span", null, rotulo));
    return caixa;
  }

  ui.mensagens = { criar, atualizar, formatar, separador, el };
})(globalThis);
