"use strict";

/*
 * Motor de Flows do protótipo (seção 6.2). Funções puras, sem DOM:
 * validador dos limites do nível A, dados das telas, validação de campos,
 * montagem da resposta e revalidação da resposta na conclusão.
 *
 * O data_exchange é simulado por funções locais do diálogo (dialog.responder
 * com entradas flow_dados); nada sai do navegador.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const catalogo = dep("catalogo", "./data/catalogo.js");
  const contasDemo = dep("contasDemo", "./data/contas-demo.js");
  const definicoes = dep("definicoesFlows", "./data/flows.js");
  const acesso = dep("acesso", "./negocio/acesso.js");
  const financeiro = dep("financeiro", "./negocio/financeiro.js");
  const ocorrencias = dep("ocorrencias", "./negocio/ocorrencias.js");
  const model = dep("model", "./model.js");

  // Limites da plataforma (seção 6.1).
  const LIMITES = Object.freeze({
    FOOTER: 35, INPUT_ROTULO: 20, INPUT_AJUDA: 80, INPUT_ERRO: 30, OPTIN: 120, OPTINS_POR_TELA: 5,
    // V5: Dropdown aceita até 200 opções na plataforma (as 15 cidades cabem); as outras listas seguem com 10.
    LINK: 25, LINKS_POR_TELA: 2, COMPONENTES_POR_TELA: 50, OPCOES: 10, OPCOES_DROPDOWN: 200, BOTAO_CHAMADA: 20,
  });
  const SENHA_MAX = acesso.SENHA_MAX;
  const COMPONENTES = Object.freeze(["TextHeading", "TextBody", "TextCaption", "TextInput", "Dropdown", "RadioButtonsGroup",
    "CheckboxGroup", "ChipsSelector", "OptIn", "EmbeddedLink", "NavigationList"]);
  // "senha": campo de senha da demonstração (V5); nunca chega ao diálogo em claro.
  const ENTRADAS = Object.freeze(["text", "email", "number", "passcode", "senha"]);
  const FORMATOS = Object.freeze(["nome", "email", "livre", "moeda"]);
  const MOEDA = /^\d{1,4}(?:[,.]\d{1,2})?$/;
  // Nome: 2 a 60 caracteres, só letras, espaços, apóstrofo e hífen (9.2).
  const NOME = /^(?=.{2,60}$)\p{L}[\p{L}' -]*$/u;
  const EMAIL = /^[^\s@]{1,64}@[^\s@.]+(\.[^\s@.]+)+$/;

  /*
   * Erro de um campo digitável, ou "" quando está certo. Usado na tela (ao
   * sair do campo e no Footer) e de novo na conclusão, no diálogo.
   */
  function erroDoCampo(componente, valor, contexto = {}) {
    const texto = componente.entrada === "senha" ? valor : typeof valor === "string" ? valor.trim() : valor;
    const vazio = texto === undefined || texto === null || texto === "";
    if (vazio) return componente.obrigatorio ? (componente.formato === "nome" ? "Digite seu nome" : "Campo obrigatório") : "";
    if (componente.entrada === "senha") return componente.nova ? acesso.erroSenha(texto, contexto) : "";
    if (componente.entrada === "passcode" && !new RegExp(`^\\d{${componente.comprimento || 4}}$`).test(String(texto))) return "Digite os 4 dígitos";
    if (componente.entrada === "number") {
      const numero = Number(texto);
      if (!Number.isInteger(numero)) return "Digite só números";
      if (numero < componente.minimo || numero > componente.maximo) return `Entre ${componente.minimo} e ${componente.maximo}`;
    }
    if (componente.formato === "nome" && !NOME.test(String(texto))) return "Digite seu nome";
    if (componente.formato === "email" && (String(texto).length > 120 || !EMAIL.test(String(texto)))) return "E-mail inválido";
    if (componente.formato === "livre" && String(texto).length > (componente.maximo || 60)) return `Até ${componente.maximo || 60} caracteres`;
    if (componente.formato === "moeda" && (typeof texto !== "string" || !MOEDA.test(texto))) return "Confira o valor em reais";
    return "";
  }

  function errosDaDefinicao(definicao) {
    const erros = [];
    const ids = new Set(definicao.telas.map((tela) => tela.id));
    for (const tela of definicao.telas) {
      const onde = `${definicao.id}/${tela.id}`;
      if (tela.componentes.length + (tela.rodape ? 1 : 0) > LIMITES.COMPONENTES_POR_TELA) erros.push(`${onde}: mais de 50 componentes`);
      if (tela.rodape && Array.isArray(tela.rodape)) erros.push(`${onde}: mais de um Footer`);
      if (tela.rodape && tela.rodape.rotulo.length > LIMITES.FOOTER) erros.push(`${onde}: Footer com mais de 35 caracteres`);
      if (tela.rodape && tela.rodape.acao.tipo === "navigate" && tela.rodape.acao.tela !== "__voltar__" && !ids.has(tela.rodape.acao.tela)) erros.push(`${onde}: navigate para tela inexistente`);
      let optins = 0;
      let links = 0;
      for (const componente of tela.componentes) {
        if (!COMPONENTES.includes(componente.tipo)) erros.push(`${onde}: componente ${componente.tipo} não suportado`);
        if (componente.tipo === "TextInput") {
          if (!ENTRADAS.includes(componente.entrada)) erros.push(`${onde}: TextInput ${componente.entrada || "sem tipo"} não permitido`);
          if (["text", "email"].includes(componente.entrada) && !FORMATOS.includes(componente.formato)) erros.push(`${onde}: TextInput de texto sem formato de validação`);
          if ((componente.rotulo || "").length > LIMITES.INPUT_ROTULO) erros.push(`${onde}: rótulo de TextInput longo`);
          if ((componente.ajuda || "").length > LIMITES.INPUT_AJUDA) erros.push(`${onde}: ajuda de TextInput longa`);
        }
        if (componente.tipo === "OptIn") {
          optins += 1;
          if (componente.rotulo.length > LIMITES.OPTIN) erros.push(`${onde}: OptIn com mais de 120 caracteres`);
          if (componente.marcado) erros.push(`${onde}: OptIn marcado por padrão`);
        }
        if (componente.tipo === "EmbeddedLink") {
          links += 1;
          if (componente.rotulo.length > LIMITES.LINK) erros.push(`${onde}: EmbeddedLink com mais de 25 caracteres`);
          if (!ids.has(componente.destino)) erros.push(`${onde}: EmbeddedLink para tela inexistente`);
        }
        if (Array.isArray(componente.opcoes) && componente.opcoes.length > (componente.tipo === "Dropdown" ? LIMITES.OPCOES_DROPDOWN : LIMITES.OPCOES)) erros.push(`${onde}: mais de 10 opções`);
        if (componente.tipo === "NavigationList" && componente.itens && componente.itens.length > LIMITES.OPCOES) erros.push(`${onde}: NavigationList com mais de 10 itens`);
      }
      if (optins > LIMITES.OPTINS_POR_TELA) erros.push(`${onde}: mais de 5 OptIn`);
      if (links > LIMITES.LINKS_POR_TELA) erros.push(`${onde}: mais de 2 EmbeddedLink`);
    }
    return erros;
  }

  function errosDeTodas() {
    return definicoes.lista.flatMap(errosDaDefinicao);
  }

  function caminho(dados, chave) {
    return String(chave).split(".").reduce((valor, parte) => (valor === null || valor === undefined ? undefined : valor[parte]), dados);
  }

  function especialidadesDasAreas(areas) {
    return [...new Set(catalogo.problemas.filter((item) => areas.includes(item.categoria) && item.especialidade)
      .map((item) => item.especialidade))];
  }

  function rascunhoProfissional(valores) {
    if (!valores) return {};
    const lista = (campo, permitidos) => Array.isArray(valores[campo])
      ? [...new Set(valores[campo].filter((item) => permitidos.includes(item)))] : undefined;
    const areas = lista("areas", catalogo.ordemCategorias);
    const recorte = Object.hasOwn(catalogo.recortes, valores.recorte) ? valores.recorte : undefined;
    return {
      ...(areas && { areas }),
      ...(Array.isArray(valores.especialidades) && { especialidades: lista("especialidades", especialidadesDasAreas(areas || [])) }),
      ...(recorte && { recorte, regioes: lista("regioes", catalogo.regioesDoRecorte(recorte)) || [] }),
      ...(Array.isArray(valores.dias) && { dias: lista("dias", ["1", "2", "3", "4", "5", "6"]) }),
      ...(Array.isArray(valores.periodos) && { periodos: lista("periodos", ["manha", "tarde"]) }),
      ...(typeof valores.valorBase === "string" && /^\d{0,3}$/.test(valores.valorBase) && { valorBase: valores.valorBase }),
    };
  }

  // Dados da tela: os iniciais da mensagem, os da conta e campos derivados.
  function dadosCompletos(dadosIniciais = {}, dadosConta = {}, valores = {}, extra = {}) {
    const dados = { ...dadosIniciais, ...dadosConta, ...extra };
    if (dados.preferencias) dados.preferencias = { ...dados.preferencias, lembrarTexto: dados.preferencias.lembrar ? "sim" : "nao", periodo: dados.preferencias.periodo || "" };
    if (dados.agenda) dados.agenda = { ...dados.agenda, diasTexto: (dados.agenda.dias || []).map(String) };
    if (dados.perfil) {
      dados.perfil = {
        ...dados.perfil, naoEditavel: !dados.perfil.editavel,
      };
    }
    if (dados.historico) dados.historicoLinhas = dados.historico.map((item) => `${item.titulo} · ${item.descricao}`);
    if (dados.pedidos) dados.pedidosLinhas = dados.pedidos.map((item) => `${item.titulo} · ${item.descricao}`);
    const areas = Array.isArray(valores.areas) ? valores.areas : dados.areas || [];
    dados.especialidadesDasAreas = especialidadesDasAreas(areas).map((id) => ({ id, titulo: catalogo.especialidades[id] }));
    // V5: cidades do recorte escolhido (cinco por recorte), para a cobertura do profissional.
    const recorte = valores.recorte ?? dados.recorte ?? dados.perfil?.recorte;
    dados.cidadesDoRecorte = recorte && catalogo.recortes[recorte]
      ? catalogo.regioesDoRecorte(recorte).map((id) => ({ id, titulo: catalogo.regioes[id].nome }))
      : [];
    if (dados.emAndamento && valores.__pedido) {
      const pedido = dados.emAndamento.find((item) => item.id === valores.__pedido);
      if (pedido) {
        dados.pedidoSelecionado = { ...pedido, acoes: pedido.acoes.map((acao) => ({ id: acao.tipo, titulo: acao.titulo })) };
        dados.vinculoPedido = { pedidoId: pedido.id, versao: pedido.versao, estado: pedido.estado };
      }
    }
    return dados;
  }

  function preencher(texto, dados) {
    return String(texto || "").replace(/\{\{([\w.]+)\}\}/g, (_, chave) => {
      const valor = caminho(dados, chave);
      return valor === undefined || valor === null ? "" : String(valor);
    });
  }

  function visivel(componente, dados) {
    if (componente.visivelSe && !caminho(dados, componente.visivelSe)) return false;
    if (componente.ocultoSe && caminho(dados, componente.ocultoSe)) return false;
    return true;
  }

  function componentesVisiveis(tela, dados) {
    return tela.componentes.filter((componente) => visivel(componente, dados));
  }

  function opcoesDe(componente, dados) {
    if (componente.opcoes) return componente.opcoes;
    if (componente.itens) return componente.itens.filter((item) => visivel(item, dados));
    if (componente.fonte) {
      const valor = caminho(dados, componente.fonte);
      if (Array.isArray(valor)) return valor.map((item) => (typeof item === "string" ? { id: item, titulo: item } : item));
    }
    return [];
  }

  function linhasDe(componente, dados) {
    if (!componente.fonte) return [preencher(componente.texto, dados)];
    const valor = caminho(dados, componente.fonte);
    if (Array.isArray(valor) && valor.length) return valor.map(String);
    return componente.vazio ? [componente.vazio] : [];
  }

  function valorInicial(componente, dados) {
    if (!componente.inicial) return componente.tipo === "CheckboxGroup" || componente.tipo === "ChipsSelector" ? [] : componente.tipo === "OptIn" ? false : "";
    const valor = caminho(dados, componente.inicial);
    if (componente.tipo === "CheckboxGroup" || componente.tipo === "ChipsSelector") return Array.isArray(valor) ? valor.map(String) : [];
    return valor === null || valor === undefined ? "" : String(valor);
  }

  function telaPorId(definicao, id) {
    return definicao.telas.find((tela) => tela.id === id) || null;
  }

  // Erros por campo, com mensagem de até 30 caracteres.
  function validarTela(tela, valores, dados) {
    const erros = {};
    const contexto = { ...(dados || {}), ...valores };
    for (const componente of componentesVisiveis(tela, dados)) {
      if (!componente.nome || componente.tipo === "NavigationList") continue;
      const valor = valores[componente.nome];
      const vazio = valor === undefined || valor === null || valor === "" || valor === false || (Array.isArray(valor) && !valor.length);
      if (componente.tipo === "TextInput") {
        const erro = erroDoCampo(componente, valor, contexto);
        if (erro) erros[componente.nome] = erro;
        else if (componente.confirma && !acesso.senhasConferem(valor, valores[componente.confirma])) erros[componente.nome] = "As senhas não conferem";
        continue;
      }
      if (componente.obrigatorio && vazio) {
        erros[componente.nome] = componente.tipo === "OptIn" ? "Marque para continuar" : componente.tipo === "CheckboxGroup" ? "Escolha pelo menos um" : "Campo obrigatório";
      }
    }
    for (const chave of Object.keys(erros)) erros[chave] = erros[chave].slice(0, LIMITES.INPUT_ERRO);
    return erros;
  }

  function converter(nome, valor) {
    if (nome === "lembrar") return valor === true || valor === "sim";
    if (nome === "valorBase") return Number(valor);
    if (nome === "periodo") return valor || null;
    if (["nome", "email", "referencia"].includes(nome)) return String(valor || "").trim().replace(/\s+/g, " ");
    return valor;
  }

  function montarResposta(acao, valores, dados) {
    const resposta = { ...(acao.resposta || {}) };
    for (const campo of acao.campos || []) if (valores[campo] !== undefined) resposta[campo] = converter(campo, valores[campo]);
    for (const campo of acao.dados || []) if (dados[campo] !== undefined) resposta[campo] = dados[campo];
    return resposta;
  }

  const ehLista = (valor) => Array.isArray(valor);
  const dentro = (lista, permitidos) => ehLista(lista) && lista.every((item) => permitidos.includes(item));

  const CAMPO_NOME = Object.freeze({ entrada: "text", formato: "nome", obrigatorio: true });
  const CAMPO_EMAIL = Object.freeze({ entrada: "email", formato: "email" });
  const CAMPO_REFERENCIA = Object.freeze({ entrada: "text", formato: "livre", maximo: 60 });

  // Nome obrigatório, e-mail (obrigatório no cadastro da V5) e referência opcional: o primeiro erro, ou null.
  function falhaDosDigitados(resposta, comReferencia, emailObrigatorio = false) {
    const nome = erroDoCampo(CAMPO_NOME, resposta.nome);
    if (nome) return { ok: false, erro: nome, campo: "nome" };
    const email = erroDoCampo(emailObrigatorio ? { ...CAMPO_EMAIL, obrigatorio: true } : CAMPO_EMAIL, resposta.email);
    if (email) return { ok: false, erro: email, campo: "email" };
    const referencia = comReferencia ? erroDoCampo(CAMPO_REFERENCIA, resposta.referencia) : "";
    if (referencia) return { ok: false, erro: referencia, campo: "referencia" };
    return null;
  }

  // A senha em claro nunca chega ao diálogo: a interface troca pelo verificador antes.
  function semTextoDeSenha(resposta) {
    return ["senha", "confirmacao", "codigo", "novaSenha", "novaConfirmacao"].some((campo) => resposta[campo] !== undefined);
  }

  function comporRevisao(resposta, atual, manter) {
    if (!Object.hasOwn(ocorrencias.JUSTIFICATIVAS, resposta.justificativa)) return { ok: false, erro: "Escolha uma justificativa", campo: "justificativa" };
    if (manter) return { ok: true, composicao: atual };
    const itens = {};
    for (const campo of financeiro.RUBRICAS) {
      const erro = erroDoCampo({ formato: "moeda", obrigatorio: true }, resposta[campo]);
      if (erro) return { ok: false, erro, campo };
      itens[campo] = Math.round(Number(resposta[campo].trim().replace(",", ".")) * 100);
    }
    if (itens.maoDeObra > 200000) return { ok: false, erro: "Informe até R$ 2.000", campo: "maoDeObra" };
    if (itens.desconto > itens.maoDeObra + itens.deslocamento + itens.adicionais) return { ok: false, erro: "Desconto maior que o serviço", campo: "desconto" };
    return { ok: true, composicao: financeiro.compor(itens) };
  }

  function credencialPronta(credencial) {
    return Boolean(credencial && Number.isInteger(credencial.iteracoes) && typeof credencial.sal === "string" && typeof credencial.verificador === "string");
  }

  function validarAgenda(resposta) {
    if (!dentro(resposta.dias, ["0", "1", "2", "3", "4", "5", "6"]) || !resposta.dias.length
        || !dentro(resposta.periodos, ["manha", "tarde"]) || !resposta.periodos.length) {
      return { ok: false, erro: "Escolha dias e períodos", campo: "dias" };
    }
    const datasEspeciais = {};
    for (const classe of ["sabado", "domingo", "feriado"]) {
      const modo = resposta[classe];
      if (modo == null || modo === "") continue;
      if (!["normal", "indisponivel", "acrescimo"].includes(modo)) return { ok: false, erro: "Escolha uma opção da agenda", campo: classe };
      let valor = 0;
      if (modo === "acrescimo") {
        const texto = resposta[`${classe}Valor`];
        if (typeof texto === "string" && MOEDA.test(texto)) {
          const [reais, centavos = ""] = texto.replace(",", ".").split(".");
          valor = Number(reais) * 100 + Number(centavos.padEnd(2, "0"));
        }
        if (!Number.isSafeInteger(valor) || valor <= 0) return { ok: false, erro: "Informe um acréscimo positivo", campo: `${classe}Valor` };
      }
      datasEspeciais[classe] = { modo, valor };
    }
    return { ok: true, dias: resposta.dias.map(Number), periodos: resposta.periodos, datasEspeciais };
  }

  // Cadastro: credencial já derivada (ou conta de convidado, sem Web Crypto), nunca texto de senha.
  function falhaDoSegredo(resposta) {
    if (semTextoDeSenha(resposta)) return { ok: false, erro: "Tente de novo", campo: "senha" };
    if (resposta.convidado === true) return null;
    if (!credencialPronta(resposta.credencial)) return { ok: false, erro: "Crie uma senha", campo: "senha" };
    return null;
  }

  // Revalidação dos campos na conclusão (o diálogo não confia na tela).
  function validarResposta(definicao, resposta) {
    const falha = (erro, campo) => ({ ok: false, erro, campo });
    const regioes = catalogo.ordemRegioes;
    switch (definicao.id) {
      case "contestacao_valor":
        if (!Object.hasOwn(ocorrencias.MOTIVOS_VALOR, resposta.motivo)) return falha("Escolha um motivo", "motivo");
        if (resposta.descricao != null && (typeof resposta.descricao !== "string" || resposta.descricao.length > 120)) return falha("Até 120 caracteres", "descricao");
        return { ok: true };
      case "revisao_valor":
        return Object.hasOwn(ocorrencias.JUSTIFICATIVAS, resposta.justificativa) ? { ok: true } : falha("Escolha uma justificativa", "justificativa");
      case "cadastro_cliente": {
        const digitados = falhaDosDigitados(resposta, true, true);
        if (digitados) return digitados;
        const segredo = falhaDoSegredo(resposta);
        if (segredo) return segredo;
        if (!regioes.includes(resposta.regiao)) return falha("Escolha uma região", "regiao");
        if (resposta.termos !== true) return falha("Marque para continuar", "termos");
        return { ok: true };
      }
      case "acesso": {
        if (semTextoDeSenha(resposta)) return falha("Tente de novo", "senha");
        if (resposta.acao === "recuperar") {
          if (!resposta.email || typeof resposta.verificadorCodigo !== "string" || !credencialPronta(resposta.credencial)) return falha("Confira os campos", "codigo");
          return { ok: true };
        }
        return resposta.email && typeof resposta.verificador === "string" ? { ok: true } : falha("Digite e-mail e senha", "senha");
      }
      case "cadastro_profissional": {
        const digitados = falhaDosDigitados(resposta, false, true);
        if (digitados) return digitados;
        const segredo = falhaDoSegredo(resposta);
        if (segredo) return segredo;
        if (!dentro(resposta.areas, catalogo.ordemCategorias) || !resposta.areas.length) return falha("Escolha pelo menos um", "areas");
        if (resposta.especialidades && !dentro(resposta.especialidades, especialidadesDasAreas(resposta.areas))) return falha("Confira as especialidades", "especialidades");
        if (!dentro(resposta.regioes, regioes) || !resposta.regioes.length) return falha("Escolha pelo menos um", "regioes");
        if (resposta.recorte !== undefined && (!Object.hasOwn(catalogo.recortes, resposta.recorte)
            || !dentro(resposta.regioes, catalogo.regioesDoRecorte(resposta.recorte)))) return falha("Confira as cidades da região", "regioes");
        if (!dentro(resposta.dias, ["1", "2", "3", "4", "5", "6"]) || !resposta.dias.length) return falha("Escolha pelo menos um", "dias");
        if (!dentro(resposta.periodos, ["manha", "tarde"]) || !resposta.periodos.length) return falha("Escolha pelo menos um", "periodos");
        if (!Number.isInteger(resposta.valorBase) || resposta.valorBase < 80 || resposta.valorBase > 400) return falha("Entre 80 e 400", "valorBase");
        if (resposta.termos !== true) return falha("Marque para continuar", "termos");
        return { ok: true };
      }
      case "conta_cliente":
        if (resposta.acao === "senha" && (semTextoDeSenha(resposta) || typeof resposta.verificadorAtual !== "string" || !credencialPronta(resposta.credencial))) return falha("Confira as senhas", "senha");
        if (resposta.acao !== "senha" && semTextoDeSenha(resposta)) return falha("Tente de novo", "senha");
        if (resposta.acao === "dados") {
          const digitados = falhaDosDigitados(resposta, true);
          if (digitados) return digitados;
          if (!regioes.includes(resposta.regiao)) return falha("Escolha uma região", "regiao");
        }
        if (resposta.acao === "preferencias" && ![null, "manha", "tarde"].includes(resposta.periodo ?? null)) return falha("Período inválido", "periodo");
        if (resposta.acao === "excluir" && resposta.entendi !== true) return falha("Marque para continuar", "entendi");
        if (resposta.acao === "texto" && (typeof resposta.texto !== "string" || resposta.texto.length > 120)) return falha("Escolha uma ação", "texto");
        return ["texto", "dados", "preferencias", "senha", "encerrar", "excluir"].includes(resposta.acao) ? { ok: true } : falha("Ação inválida", null);
      case "conta_profissional":
        if (resposta.acao === "senha" && (semTextoDeSenha(resposta) || typeof resposta.verificadorAtual !== "string" || !credencialPronta(resposta.credencial))) return falha("Confira as senhas", "senha");
        if (resposta.acao !== "senha" && semTextoDeSenha(resposta)) return falha("Tente de novo", "senha");
        if (resposta.acao === "agenda") return validarAgenda(resposta);
        if (resposta.acao === "perfil" && (!dentro(resposta.regioes, regioes) || !resposta.regioes.length || !Number.isInteger(resposta.valorBase) || resposta.valorBase < 80 || resposta.valorBase > 400)) return falha("Dados inválidos", "regioes");
        if (resposta.acao === "excluir" && resposta.entendi !== true) return falha("Marque para continuar", "entendi");
        return ["texto", "agenda", "perfil", "senha", "encerrar", "excluir"].includes(resposta.acao) ? { ok: true } : falha("Ação inválida", null);
      default:
        return falha("Formulário desconhecido", null);
    }
  }

  const flows = {
    LIMITES, SENHA_MAX, COMPONENTES, erroDoCampo, errosDaDefinicao, errosDeTodas, dadosCompletos, preencher, componentesVisiveis, opcoesDe, linhasDe,
    valorInicial, telaPorId, validarTela, montarResposta, validarResposta, validarAgenda, caminho, semTextoDeSenha, rascunhoProfissional, comporRevisao,
  };
  SeuZe.flows = flows;
  if (typeof module === "object" && module.exports) module.exports = flows;
})(globalThis);
