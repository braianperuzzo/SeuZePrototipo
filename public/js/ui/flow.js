"use strict";

/*
 * Telas de WhatsApp Flow (seção 6.3): folha em tela cheia, barra com X (ou
 * voltar), título e menu de três pontos; conteúdo com rolagem; Footer fixo
 * e "Gerenciado por Seu Zé". Texto de qualquer origem entra por textContent.
 *
 * A interface não aplica regras de negócio: navegação e validação de campos
 * vêm de flows.js; dados de conta, prévia de agenda e conclusão vão para o
 * diálogo pelas funções recebidas em abrir().
 */
(function (root) {
  const SeuZe = root.SeuZe;
  const ui = SeuZe.ui;
  const motor = SeuZe.flows;
  const { el } = ui.mensagens;

  let atual = null;
  let contador = 0;

  function dialogo() {
    return document.getElementById("flow");
  }

  function idCampo(nome) {
    return `flow-campo-${nome}`;
  }

  function dadosDaTela() {
    return motor.dadosCompletos(atual.dadosIniciais, atual.dadosConta, atual.valores, atual.extra);
  }

  function marcarAlterado() {
    atual.alterado = true;
    atual.aoRascunho?.(atual.valores);
  }

  function prepararValores(tela, dados) {
    for (const componente of motor.componentesVisiveis(tela, dados)) {
      if (!componente.nome || componente.tipo === "NavigationList") continue;
      if (atual.valores[componente.nome] === undefined) atual.valores[componente.nome] = motor.valorInicial(componente, dados);
    }
  }

  function erroDoCampo(nome) {
    return atual.erros[nome] || "";
  }

  function caixaErro(nome) {
    const erro = el("span", "flow-erro", erroDoCampo(nome));
    erro.id = `${idCampo(nome)}-erro`;
    erro.hidden = !erroDoCampo(nome);
    return erro;
  }

  function descrito(controle, nome, ajuda) {
    const ids = [];
    if (ajuda) ids.push(`${idCampo(nome)}-ajuda`);
    ids.push(`${idCampo(nome)}-erro`);
    controle.setAttribute("aria-describedby", ids.join(" "));
    if (erroDoCampo(nome)) controle.setAttribute("aria-invalid", "true");
  }

  function grupo(componente, opcoes, multiplo, classe = "") {
    const caixa = el("fieldset", `flow-grupo ${classe}`.trim());
    const legenda = el("legend", "flow-legenda", componente.rotulo);
    caixa.id = idCampo(componente.nome);
    descrito(caixa, componente.nome, null);
    caixa.appendChild(legenda);
    if (!opcoes.length) caixa.appendChild(el("p", "flow-vazio", componente.vazio || "Marque uma área para ver as especialidades."));
    for (const opcao of opcoes) {
      const id = `${idCampo(componente.nome)}-${String(opcao.id || "nenhum").replace(/\W/g, "_")}`;
      const linha = el("label", multiplo ? "flow-opcao flow-check" : "flow-opcao flow-radio");
      linha.htmlFor = id;
      const entrada = el("input");
      entrada.type = multiplo ? "checkbox" : "radio";
      entrada.name = idCampo(componente.nome);
      entrada.id = id;
      entrada.value = opcao.id;
      const valor = atual.valores[componente.nome];
      entrada.checked = multiplo ? (valor || []).includes(opcao.id) : valor === opcao.id;
      entrada.addEventListener("change", () => {
        if (multiplo) {
          const lista = new Set(atual.valores[componente.nome] || []);
          if (entrada.checked) lista.add(opcao.id);
          else lista.delete(opcao.id);
          atual.valores[componente.nome] = [...lista];
          if (componente.nome === "areas") {
            const permitidas = dadosDaTela().especialidadesDasAreas.map((item) => item.id);
            atual.valores.especialidades = (atual.valores.especialidades || []).filter((item) => permitidas.includes(item));
            renderizar(false);
            document.getElementById(id)?.focus({ preventScroll: true });
          }
        } else {
          atual.valores[componente.nome] = opcao.id;
        }
        definirErro(componente.nome, "");
        marcarAlterado();
      });
      linha.appendChild(entrada);
      linha.appendChild(el("span", "flow-opcao-texto", opcao.titulo));
      caixa.appendChild(linha);
    }
    caixa.appendChild(caixaErro(componente.nome));
    return caixa;
  }

  function componenteDom(componente, dados) {
    switch (componente.tipo) {
      case "TextHeading":
        return el("h3", "flow-subtitulo", motor.preencher(componente.texto, dados));
      case "TextBody": {
        const caixa = el("div", "flow-texto");
        for (const linha of motor.linhasDe(componente, dados)) caixa.appendChild(el("p", null, linha));
        return caixa;
      }
      case "TextCaption": {
        const legenda = el("p", "flow-legenda-texto", motor.preencher(componente.texto, dados));
        if (componente.regiaoViva) legenda.setAttribute("role", "status");
        return legenda;
      }
      case "TextInput": {
        const caixa = el("div", "flow-campo flow-campo-texto");
        const entrada = el("input");
        entrada.id = idCampo(componente.nome);
        entrada.name = componente.nome;
        entrada.autocomplete = "off";
        entrada.placeholder = " ";
        entrada.setAttribute("enterkeyhint", "next");
        if (componente.formato === "moeda") entrada.inputMode = "decimal";
        const numerico = componente.entrada === "passcode" || componente.entrada === "number";
        if (componente.entrada === "senha") {
          // Senha da demonstração: oculta por padrão; colar e gerenciador de senhas funcionam.
          entrada.type = "password";
          entrada.autocomplete = componente.nova || componente.confirma ? "new-password" : "current-password";
          entrada.setAttribute("autocapitalize", "off");
          entrada.setAttribute("autocorrect", "off");
          entrada.spellcheck = false;
        } else if (componente.entrada === "passcode") {
          entrada.type = "password";
          entrada.inputMode = "numeric";
          entrada.maxLength = componente.comprimento || 4;
          entrada.pattern = "[0-9]*";
        } else if (componente.entrada === "number") {
          entrada.type = "text";
          entrada.inputMode = "numeric";
          entrada.maxLength = 4;
        } else if (componente.entrada === "email") {
          // Teclado de e-mail (9.2); a validação é a do motor, não a do navegador.
          entrada.type = "email";
          entrada.inputMode = "email";
          entrada.maxLength = 120;
          entrada.setAttribute("autocapitalize", "off");
          entrada.spellcheck = false;
        } else {
          entrada.type = "text";
          entrada.inputMode = "text";
          entrada.maxLength = componente.formato === "nome" ? 60 : (componente.maximo || 60);
          entrada.setAttribute("autocapitalize", componente.formato === "nome" ? "words" : "sentences");
          if (componente.formato === "nome") entrada.spellcheck = false;
        }
        if (componente.obrigatorio) entrada.setAttribute("aria-required", "true");
        entrada.value = atual.valores[componente.nome] || "";
        entrada.addEventListener("input", () => {
          if (numerico) entrada.value = entrada.value.replace(/\D/g, "");
          atual.valores[componente.nome] = entrada.value;
          marcarAlterado();
          // Editar depois do erro limpa o erro (9.2).
          if (atual.erros[componente.nome]) definirErro(componente.nome, "");
        });
        // Erro aparece ao sair do campo, só se algo foi digitado ou se o campo já tinha erro.
        entrada.addEventListener("blur", () => {
          if (!atual || !dialogo().contains(entrada)) return;
          const valor = atual.valores[componente.nome];
          if (!String(valor || "").trim() && !atual.tocados.has(componente.nome)) return;
          definirErro(componente.nome, motor.erroDoCampo(componente, valor, { ...dadosDaTela(), ...atual.valores }));
        });
        entrada.addEventListener("focus", () => atual && atual.tocados.add(componente.nome));
        // Enter avança para o próximo campo; no último, aciona o Footer.
        entrada.addEventListener("keydown", (evento) => {
          if (evento.key !== "Enter" || evento.isComposing) return;
          evento.preventDefault();
          avancarCampo(entrada);
        });
        if (componente.entrada === "email") entrada.autocomplete = "username";
        const rotulo = el("label", "flow-rotulo", componente.rotulo);
        rotulo.htmlFor = entrada.id;
        caixa.appendChild(entrada);
        caixa.appendChild(rotulo);
        if (componente.entrada === "senha") {
          const mostrar = el("button", "flow-mostrar-senha", "Mostrar");
          mostrar.type = "button";
          mostrar.setAttribute("aria-pressed", "false");
          mostrar.setAttribute("aria-label", `Mostrar ${componente.rotulo.toLowerCase()}`);
          mostrar.addEventListener("click", () => {
            const visivel = entrada.type === "password";
            entrada.type = visivel ? "text" : "password";
            mostrar.textContent = visivel ? "Ocultar" : "Mostrar";
            mostrar.setAttribute("aria-label", `${visivel ? "Ocultar" : "Mostrar"} ${componente.rotulo.toLowerCase()}`);
            mostrar.setAttribute("aria-pressed", String(visivel));
          });
          caixa.classList.add("flow-campo-senha");
          caixa.appendChild(mostrar);
        }
        if (componente.ajuda) {
          const ajuda = el("span", "flow-ajuda", componente.ajuda);
          ajuda.id = `${entrada.id}-ajuda`;
          // O erro ocupa o lugar da ajuda, para a tela não pular quando ele aparece.
          ajuda.hidden = Boolean(erroDoCampo(componente.nome));
          caixa.appendChild(ajuda);
        }
        descrito(entrada, componente.nome, componente.ajuda);
        caixa.appendChild(caixaErro(componente.nome));
        if (componente.nome === "email" && atual.sugerirAcesso) {
          const entrar = el("button", "flow-link", "Já tenho conta");
          entrar.type = "button";
          entrar.addEventListener("click", () => {
            const enviar = atual.aoTexto;
            fechar(false);
            enviar?.("Já tenho conta");
          });
          caixa.appendChild(entrar);
        }
        return caixa;
      }
      case "Dropdown": {
        const caixa = el("div", "flow-campo flow-campo-lista");
        const seletor = el("select");
        seletor.id = idCampo(componente.nome);
        const vazio = el("option", null, "Escolha");
        vazio.value = "";
        seletor.appendChild(vazio);
        for (const opcao of motor.opcoesDe(componente, dados)) {
          const item = el("option", null, opcao.titulo);
          item.value = opcao.id;
          seletor.appendChild(item);
        }
        seletor.value = atual.valores[componente.nome] || "";
        seletor.addEventListener("change", () => {
          atual.valores[componente.nome] = seletor.value;
          // V5: a região escolhida muda a lista de cidades da mesma tela.
          if (componente.nome === "recorte") {
            atual.valores.regioes = [];
            delete atual.erros.regioes;
            delete atual.erros.recorte;
            renderizar(false);
            const mesmo = document.getElementById(idCampo(componente.nome));
            if (mesmo) mesmo.focus();
          }
          marcarAlterado();
        });
        const rotulo = el("label", "flow-rotulo flow-rotulo-fixo", componente.rotulo);
        rotulo.htmlFor = seletor.id;
        caixa.appendChild(seletor);
        caixa.appendChild(rotulo);
        descrito(seletor, componente.nome, null);
        caixa.appendChild(caixaErro(componente.nome));
        return caixa;
      }
      case "RadioButtonsGroup":
        return grupo(componente, motor.opcoesDe(componente, dados), false);
      case "CheckboxGroup":
        return grupo(componente, motor.opcoesDe(componente, dados), true);
      case "ChipsSelector":
        return grupo(componente, motor.opcoesDe(componente, dados), true, "flow-chips");
      case "OptIn": {
        const caixa = el("div", "flow-optin");
        const entrada = el("input");
        entrada.type = "checkbox";
        entrada.id = idCampo(componente.nome);
        entrada.checked = atual.valores[componente.nome] === true;
        entrada.addEventListener("change", () => {
          atual.valores[componente.nome] = entrada.checked;
          marcarAlterado();
        });
        const rotulo = el("label", "flow-optin-rotulo", componente.rotulo);
        rotulo.htmlFor = entrada.id;
        descrito(entrada, componente.nome, null);
        caixa.appendChild(entrada);
        caixa.appendChild(rotulo);
        caixa.appendChild(caixaErro(componente.nome));
        return caixa;
      }
      case "EmbeddedLink": {
        const link = el("button", "flow-link", componente.rotulo);
        link.type = "button";
        link.addEventListener("click", () => irPara(componente.destino));
        return link;
      }
      case "NavigationList": {
        const lista = el("ul", "flow-navegacao");
        const opcoes = motor.opcoesDe(componente, dados);
        if (!opcoes.length && componente.vazio) lista.appendChild(el("p", "flow-vazio", componente.vazio));
        for (const opcao of opcoes) {
          const linha = el("li", "flow-navegacao-linha");
          const item = el("button", "flow-navegacao-item");
          item.type = "button";
          linha.appendChild(item);
          const textos = el("span", "flow-navegacao-textos");
          textos.appendChild(el("span", "flow-navegacao-titulo", opcao.titulo));
          if (opcao.descricao) textos.appendChild(el("span", "flow-navegacao-descricao", opcao.descricao));
          item.appendChild(textos);
          const seta = el("span", "flow-navegacao-seta", "›");
          seta.setAttribute("aria-hidden", "true");
          item.appendChild(seta);
          item.addEventListener("click", () => {
            if (componente.fonte) atual.valores.__pedido = opcao.id;
            irPara(opcao.destino || componente.destino);
          });
          lista.appendChild(linha);
        }
        return lista;
      }
      default:
        return el("p", null, "");
    }
  }

  // Mostra ou limpa o erro de um campo sem redesenhar a tela (o teclado continua aberto).
  function definirErro(nome, texto) {
    if (!atual) return;
    if (texto) atual.erros[nome] = texto;
    else delete atual.erros[nome];
    const caixa = document.getElementById(`${idCampo(nome)}-erro`);
    const controle = document.getElementById(idCampo(nome));
    if (caixa) {
      caixa.textContent = texto || "";
      caixa.hidden = !texto;
    }
    const ajuda = document.getElementById(`${idCampo(nome)}-ajuda`);
    if (ajuda) ajuda.hidden = Boolean(texto);
    if (controle) {
      if (texto) controle.setAttribute("aria-invalid", "true");
      else controle.removeAttribute("aria-invalid");
    }
  }

  function avancarCampo(entrada) {
    const campos = [...dialogo().querySelectorAll(".flow-corpo input:not([type=checkbox]):not([type=radio]), .flow-corpo select")];
    const posicao = campos.indexOf(entrada);
    const proximo = campos[posicao + 1];
    if (proximo) {
      proximo.focus();
      return;
    }
    const principal = dialogo().querySelector(".flow-botao-principal");
    if (principal && !principal.disabled) principal.click();
  }

  function irPara(telaId) {
    if (telaId === "__voltar__") {
      voltar();
      return;
    }
    atual.pilha.push(atual.telaId);
    atual.telaId = telaId;
    atual.erros = {};
    renderizar(true);
  }

  function voltar() {
    if (!atual.pilha.length) {
      pedirFechar();
      return;
    }
    atual.telaId = atual.pilha.pop();
    atual.erros = {};
    renderizar(true);
  }

  function anunciar(texto) {
    const viva = document.getElementById("flow-viva");
    if (viva) {
      viva.textContent = "";
      root.requestAnimationFrame(() => { viva.textContent = texto; });
    }
  }

  function acionarRodape(tela) {
    if (atual.enviando) return;
    const dados = dadosDaTela();
    const acao = tela.rodape.acao;
    if (acao.tipo === "navigate" && acao.tela === "__voltar__") {
      voltar();
      return;
    }
    atual.erros = motor.validarTela(tela, atual.valores, dados);
    if (Object.keys(atual.erros).length) {
      renderizar(false);
      anunciar(`Confira: ${Object.values(atual.erros)[0]}`);
      // Foco no primeiro campo inválido, na ordem da tela.
      const invalido = dialogo().querySelector("[aria-invalid='true']");
      const primeiro = invalido?.matches("fieldset") ? invalido.querySelector("input") || invalido : invalido;
      if (primeiro) {
        primeiro.focus();
        primeiro.scrollIntoView({ block: "center" });
      }
      return;
    }
    if (acao.tipo === "navigate") {
      if (tela.validarEmailCadastro) {
        const validacao = atual.aoDados("email_cadastro", { email: atual.valores.email });
        if (!validacao?.ok) {
          depoisDeConcluir(validacao);
          return;
        }
      }
      irPara(acao.tela);
      return;
    }
    if (acao.tipo === "data_exchange") {
      const resposta = atual.aoDados(acao.nome, motor.montarResposta(acao, atual.valores, dados));
      if (!resposta || !resposta.ok) {
        if (resposta?.campo) definirErro(resposta.campo, resposta.erro);
        anunciar(resposta && resposta.erro ? resposta.erro : "Não foi possível continuar.");
        return;
      }
      atual.extra = { ...atual.extra, previa: resposta.linhas };
      irPara(acao.tela);
      return;
    }
    const resposta = motor.montarResposta(acao, atual.valores, dados);
    const concluido = atual.aoConcluir(resposta);
    // V5: a conclusão pode esperar (senha virando verificador); o botão fica ocupado até lá.
    if (concluido && typeof concluido.then === "function") {
      const esta = atual;
      esta.enviando = true;
      dialogo().querySelector(".flow-barra button").disabled = true;
      const botao = dialogo().querySelector(".flow-botao-principal");
      if (botao) {
        botao.disabled = true;
        botao.setAttribute("aria-busy", "true");
      }
      anunciar("Conferindo…");
      concluido.then((resultado) => {
        if (atual !== esta) return;
        depoisDeConcluir(resultado);
      }, () => {
        if (atual !== esta) return;
        depoisDeConcluir({ ok: false, erro: "Tente de novo" });
      });
      return;
    }
    depoisDeConcluir(concluido);
  }

  function depoisDeConcluir(resultadoBruto) {
    const resultado = resultadoBruto || { ok: false, erro: "Tente de novo" };
    if (!resultado.ok) {
      atual.enviando = false;
      atual.sugerirAcesso = resultado.sugerirAcesso === true;
      if (resultado.bloqueadoAte) atual.extra = { ...atual.extra, bloqueadaAte: resultado.bloqueadoAte };
      if (resultado.campo && !resultado.bloqueadoAte) atual.erros = { [resultado.campo]: resultado.erro };
      // Senha errada: limpa os campos de senha, nunca os outros.
      for (const campo of ["pin", "senha", "confirmacao", "novaSenha", "novaConfirmacao", "codigo"]) if (resultado.campo === campo || ["senha", "codigo"].includes(resultado.campo)) delete atual.valores[campo];
      // A revalidação do cadastro pode apontar para um campo de uma tela anterior.
      if (atual.aoRascunho && resultado.campo) {
        const indice = atual.pilha.findIndex((telaId) => motor.telaPorId(atual.definicao, telaId).componentes.some((comp) => comp.nome === resultado.campo));
        if (indice !== -1) {
          atual.telaId = atual.pilha[indice];
          atual.pilha = atual.pilha.slice(0, indice);
        }
      }
      atual.erroGeral = resultado.campo ? "" : resultado.erro;
      renderizar(false);
      const invalido = resultado.campo && document.getElementById(idCampo(resultado.campo));
      if (invalido) (invalido.querySelector("input") || invalido).focus();
      anunciar(resultado.erro || "Confira os campos.");
      return;
    }
    const aoTexto = atual.aoTexto;
    fechar(false);
    if (resultado.texto && aoTexto) aoTexto(resultado.texto);
  }

  function menuAjuda(botao) {
    const lista = el("div", "flow-menu");
    lista.setAttribute("role", "menu");
    const ajuda = el("button", null, "Ajuda");
    ajuda.type = "button";
    ajuda.setAttribute("role", "menuitem");
    ajuda.addEventListener("click", () => {
      lista.remove();
      botao.setAttribute("aria-expanded", "false");
      ui.folhas.aviso("A ajuda não está disponível nesta demonstração.");
      botao.focus();
    });
    lista.addEventListener("keydown", (evento) => {
      if (evento.key === "Escape") {
        evento.preventDefault();
        evento.stopPropagation();
        lista.remove();
        botao.setAttribute("aria-expanded", "false");
        botao.focus();
      }
    });
    lista.appendChild(ajuda);
    if (atual.aoRascunho) {
      const sair = el("button", null, "Sair do cadastro");
      sair.type = "button";
      sair.setAttribute("role", "menuitem");
      sair.addEventListener("click", pedirFechar);
      lista.appendChild(sair);
    }
    return lista;
  }

  function renderizar(focarTitulo) {
    const tela = motor.telaPorId(atual.definicao, atual.telaId);
    const dados = dadosDaTela();
    prepararValores(tela, dados);
    const caixa = el("div", "flow-conteudo");
    const barra = el("header", "flow-barra");
    const fecharOuVoltar = el("button", "icone-botao");
    fecharOuVoltar.type = "button";
    if (atual.pilha.length) {
      fecharOuVoltar.setAttribute("aria-label", "Voltar");
      ui.icone(fecharOuVoltar, "voltar");
      fecharOuVoltar.addEventListener("click", voltar);
    } else {
      fecharOuVoltar.setAttribute("aria-label", "Fechar");
      ui.icone(fecharOuVoltar, "fechar");
      fecharOuVoltar.addEventListener("click", pedirFechar);
    }
    barra.appendChild(fecharOuVoltar);
    const titulo = el("h2", "flow-titulo", tela.titulo);
    titulo.id = "flow-titulo";
    titulo.tabIndex = -1;
    barra.appendChild(titulo);
    const mais = el("button", "icone-botao");
    mais.type = "button";
    mais.setAttribute("aria-label", "Mais opções");
    mais.setAttribute("aria-haspopup", "menu");
    mais.setAttribute("aria-expanded", "false");
    ui.icone(mais, "menu");
    mais.addEventListener("click", () => {
      const aberto = barra.querySelector(".flow-menu");
      if (aberto) {
        aberto.remove();
        mais.setAttribute("aria-expanded", "false");
        return;
      }
      const menu = menuAjuda(mais);
      barra.appendChild(menu);
      mais.setAttribute("aria-expanded", "true");
      menu.querySelector("button").focus();
    });
    barra.appendChild(mais);
    caixa.appendChild(barra);

    const corpo = el("div", "flow-corpo");
    if (atual.erroGeral) corpo.appendChild(el("p", "flow-erro", atual.erroGeral));
    for (const componente of motor.componentesVisiveis(tela, dados)) corpo.appendChild(componenteDom(componente, dados));
    caixa.appendChild(corpo);

    const viva = el("div", "sr-only");
    viva.id = "flow-viva";
    viva.setAttribute("aria-live", "assertive");
    caixa.appendChild(viva);

    const rodape = el("footer", "flow-rodape");
    if (tela.rodape) {
      const principal = el("button", "flow-botao-principal", tela.rodape.rotulo);
      principal.type = "button";
      principal.disabled = Boolean(tela.rodape.desabilitadoSe && motor.caminho(dados, tela.rodape.desabilitadoSe));
      principal.addEventListener("click", () => acionarRodape(tela));
      rodape.appendChild(principal);
    }
    const marca = el("p", "flow-gerenciado");
    marca.appendChild(ui.telas.imagemAvatar("flow-avatar", 16));
    marca.appendChild(document.createTextNode("Gerenciado por Seu Zé"));
    rodape.appendChild(marca);
    caixa.appendChild(rodape);

    const janela = dialogo();
    janela.replaceChildren(caixa);
    if (focarTitulo) titulo.focus({ preventScroll: true });
  }

  function fechar(avisar) {
    const janela = dialogo();
    const estado = atual;
    atual = null;
    janela._origem = estado ? estado.origem : null;
    janela._aoFechar = avisar && estado && estado.aoFechar ? () => estado.aoFechar() : null;
    if (janela.open) janela.close();
  }

  function pedirFechar() {
    if (!atual || atual.enviando) return;
    if (!atual.alterado) {
      fechar(true);
      return;
    }
    const caixa = document.getElementById("flow-sair");
    const conteudo = el("div", "dialogo-conteudo");
    const h2 = el("h2", "dialogo-titulo", "Sair sem enviar?");
    h2.id = "flow-sair-titulo";
    conteudo.appendChild(h2);
    conteudo.appendChild(el("p", "dialogo-texto", atual.aoRascunho
      ? "Você pode retomar nesta aba. Ao voltar, digite a senha e confirme os termos de novo."
      : "O que você preencheu nesta tela não será enviado."));
    const botoes = el("div", "dialogo-botoes");
    const continuar = el("button", "botao-texto", "Continuar");
    continuar.type = "button";
    continuar.addEventListener("click", () => {
      caixa._aoFechar = null;
      caixa.close();
    });
    const sair = el("button", "botao-texto", "Sair");
    sair.type = "button";
    sair.addEventListener("click", () => {
      caixa._aoFechar = () => fechar(true);
      caixa._origem = null;
      caixa.close();
    });
    botoes.appendChild(sair);
    botoes.appendChild(continuar);
    conteudo.appendChild(botoes);
    caixa._origem = document.activeElement;
    caixa.replaceChildren(conteudo);
    caixa.showModal();
    continuar.focus();
  }

  /*
   * opcoes: { flow (da mensagem), definicao, aoDados(nome, dados), aoConcluir(resposta),
   * aoFechar(), aoTexto(texto), origem }
   */
  function abrir(opcoes) {
    contador += 1;
    let dadosConta = {};
    if (opcoes.definicao.dadosDaConta) {
      const resposta = opcoes.aoDados("conta", {});
      if (!resposta || !resposta.ok) {
        ui.folhas.aviso(resposta && resposta.erro ? `${resposta.erro}. Toque em Entrar para continuar.` : "Não foi possível abrir agora.");
        return false;
      }
      dadosConta = resposta;
    }
    atual = {
      id: contador, definicao: opcoes.definicao, dadosIniciais: opcoes.flow.dadosIniciais || {}, dadosConta, extra: {}, tocados: new Set(),
      telaId: opcoes.flow.telaInicial || opcoes.definicao.telas[0].id, pilha: opcoes.flow.telaInicial && !opcoes.flow.semVolta ? [opcoes.definicao.telas[0].id] : [],
      valores: { ...opcoes.valores }, erros: {}, alterado: false, origem: opcoes.origem,
      aoRascunho: opcoes.aoRascunho,
      aoDados: opcoes.aoDados, aoConcluir: opcoes.aoConcluir, aoFechar: opcoes.aoFechar, aoTexto: opcoes.aoTexto,
    };
    const janela = dialogo();
    janela._origem = opcoes.origem;
    renderizar(false);
    janela.showModal();
    const titulo = document.getElementById("flow-titulo");
    if (titulo) titulo.focus({ preventScroll: true });
    return true;
  }

  /*
   * Rodapé fixo acima do teclado virtual (9.2): com o teclado aberto, a altura
   * do Flow acompanha a área visível (visualViewport).
   */
  function ajustarAoTeclado() {
    const janela = dialogo();
    const viewport = root.visualViewport;
    if (!janela.open || !viewport) return;
    const teclado = root.innerHeight - viewport.height > 80 && viewport.scale === 1;
    if (teclado) {
      janela.style.height = `${Math.round(viewport.height)}px`;
      janela.style.top = `${Math.round(viewport.offsetTop)}px`;
    } else {
      janela.style.removeProperty("height");
      janela.style.removeProperty("top");
    }
  }

  function iniciar() {
    const janela = dialogo();
    if (root.visualViewport) {
      root.visualViewport.addEventListener("resize", ajustarAoTeclado);
      root.visualViewport.addEventListener("scroll", ajustarAoTeclado);
    }
    janela.addEventListener("close", () => {
      if (janela.open) return;
      atual = null;
      janela.replaceChildren();
      janela.style.removeProperty("height");
      janela.style.removeProperty("top");
    });
    janela.addEventListener("cancel", (evento) => {
      evento.preventDefault();
      if (atual && !atual.enviando) voltar();
    });
    janela.addEventListener("click", (evento) => {
      if (evento.target === janela) evento.stopPropagation();
    }, true);
  }

  ui.flow = { abrir, iniciar, aberto: () => Boolean(atual), voltar };
})(globalThis);
