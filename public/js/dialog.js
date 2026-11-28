"use strict";

/*
 * Motor de conversa (seções 5, 6.3 e 6.4). Funções puras, sem DOM.
 * responder(sessao, entrada, contexto) devolve { sessao, saidas }, em que
 * saidas são as mensagens novas, nas duas conversas, na ordem de emissão.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const configPadrao = dep("config", "./config.js");
  const clock = dep("clock", "./clock.js");
  const catalogoPadrao = dep("catalogo", "./data/catalogo.js");
  const profissionaisPadrao = dep("profissionais", "./data/profissionais.js");
  const agenda = dep("agenda", "./agenda.js");
  const model = dep("model", "./model.js");
  const nlu = dep("nlu", "./nlu.js");

  const LIMITES = Object.freeze({ BOTOES: 3, TITULO_BOTAO: 20, ROTULO_LISTA: 20, LINHAS: 10, TITULO_LINHA: 24, DESCRICAO_LINHA: 72 });
  const VENCIDA = "Essa opção era de uma mensagem anterior e não vale mais.";
  const VENCIDA_PRO = "Esse pedido foi alterado ou cancelado pelo cliente.";

  function criarSessao() {
    return {
      seq: 0,
      pedidoSeq: 0,
      tokenSeq: 0,
      mensagens: [],
      pedidos: [],
      atualId: null,
      fluxo: {},
      fotos: {},
      iniciada: false,
      naoEntendidos: 0,
      emergencia: null,
      emergenciaPro: null,
      confirmacao: null,
      relay: null,
      aguardandoRelato: null,
      aguardandoValor: null,
      proAtivo: null,
      planoProOferecido: false,
    };
  }

  function clonar(valor) {
    return typeof structuredClone === "function" ? structuredClone(valor) : JSON.parse(JSON.stringify(valor));
  }

  // ---------- Contexto de execução ----------

  function criarCtx(sessao, contexto) {
    const config = contexto.config || configPadrao;
    const catalogo = contexto.catalogo || catalogoPadrao;
    const lista = contexto.profissionais || profissionaisPadrao.lista;
    return {
      s: clonar(sessao),
      agora: typeof contexto.agora === "number" ? contexto.agora : contexto.agora.getTime(),
      config,
      catalogo,
      lista,
      saidas: [],
    };
  }

  function contextoAgenda(ctx, extra = {}) {
    return { agora: ctx.agora, config: ctx.config, profissionais: ctx.lista, catalogo: ctx.catalogo, ...extra };
  }

  function pessoa(ctx, id) {
    return ctx.lista.find((item) => item.id === id) || null;
  }

  function nome(item) {
    return profissionaisPadrao.primeiroNome(item.nome);
  }

  function oNome(item) {
    return `${profissionaisPadrao.artigo(item)} ${nome(item)}`;
  }

  function paraONome(item) {
    return `para ${oNome(item)}`;
  }

  function ela(item) {
    return profissionaisPadrao.ela(item);
  }

  function pelo(item) {
    return item.genero === "f" ? "pela" : "pelo";
  }

  function capitalizar(texto) {
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  function moeda(valor, centavos = false) {
    return model.formatarMoeda(valor, centavos);
  }

  // ---------- Mensagens ----------

  function emitir(ctx, base) {
    ctx.s.seq += 1;
    const id = `m${ctx.s.seq}`;
    const mensagem = {
      id,
      conversa: "cliente",
      profissionalId: null,
      autor: "ze",
      tipo: "texto",
      texto: "",
      em: ctx.agora,
      status: null,
      acoes: [],
      vinculo: null,
      usada: false,
      escolhida: null,
      exibida: false,
      ...base,
    };
    if (mensagem.autor !== "ze" && !mensagem.status) mensagem.status = "enviada";
    mensagem.acoes = (base.acoes || []).map((acao, indice) => ({ id: `${id}a${indice + 1}`, ...acao }));
    if (mensagem.lista) {
      let indice = 0;
      mensagem.lista = {
        ...mensagem.lista,
        secoes: mensagem.lista.secoes.map((secao) => ({
          titulo: secao.titulo || "",
          acoes: secao.linhas.map(() => {
            indice += 1;
            return `${id}a${indice}`;
          }),
        })),
      };
    }
    ctx.s.mensagens.push(mensagem);
    ctx.saidas.push(mensagem);
    return mensagem;
  }

  function ze(ctx, texto, extra = {}) {
    return emitir(ctx, { texto, ...extra });
  }

  function zeBotoes(ctx, texto, botoes, vinculo, extra = {}) {
    return emitir(ctx, { tipo: "botoes", texto, acoes: botoes, vinculo, ...extra });
  }

  function zeLista(ctx, texto, rotulo, secoes, vinculo, extra = {}) {
    const acoes = [];
    for (const secao of secoes) for (const linha of secao.linhas) acoes.push(linha);
    return emitir(ctx, { tipo: "lista", texto, acoes, lista: { rotulo, titulo: extra.tituloLista || rotulo, secoes }, vinculo, ...extra });
  }

  function proMsg(ctx, profissionalId, texto, extra = {}) {
    return emitir(ctx, { conversa: "profissional", profissionalId, texto, ...extra });
  }

  function proBotoes(ctx, profissionalId, texto, botoes, vinculo, extra = {}) {
    return emitir(ctx, { conversa: "profissional", profissionalId, tipo: "botoes", texto, acoes: botoes, vinculo, ...extra });
  }

  function proLista(ctx, profissionalId, texto, rotulo, secoes, vinculo) {
    const acoes = [];
    for (const secao of secoes) for (const linha of secao.linhas) acoes.push(linha);
    return emitir(ctx, { conversa: "profissional", profissionalId, tipo: "lista", texto, acoes, lista: { rotulo, titulo: rotulo, secoes }, vinculo });
  }

  function eco(ctx, conversa, texto, extra = {}) {
    return emitir(ctx, {
      conversa,
      profissionalId: conversa === "profissional" ? ctx.s.proAtivo : null,
      autor: conversa === "profissional" ? "profissional" : "cliente",
      texto,
      ...extra,
    });
  }

  function vinculoPedido(p, estados, extra = {}) {
    return { pedidoId: p.id, versao: p.versao, estadosValidos: estados, ...extra };
  }

  function novoToken(ctx) {
    ctx.s.tokenSeq += 1;
    return `t${ctx.s.tokenSeq}`;
  }

  // ---------- Pedidos ----------

  function atual(ctx) {
    return ctx.s.pedidos.find((item) => item.id === ctx.s.atualId) || null;
  }

  function pedidoPorId(ctx, id) {
    return ctx.s.pedidos.find((item) => item.id === id) || null;
  }

  function salvar(ctx, pedido) {
    ctx.s.pedidos = ctx.s.pedidos.map((item) => (item.id === pedido.id ? pedido : item));
    return pedido;
  }

  function fluxo(ctx, pedido) {
    if (!ctx.s.fluxo[pedido.id]) {
      ctx.s.fluxo[pedido.id] = {
        etapa: "problema", contextoPerguntado: false, fotoPerguntada: false, sinal: false, sinalPerguntado: false,
        periodoLivre: false, opcoes: [], excluir: [], ordem: "padrao", aguardandoAlteracao: false, avaliando: false,
        textoRecusa: null,
      };
    }
    return ctx.s.fluxo[pedido.id];
  }

  function novoPedido(ctx) {
    ctx.s.pedidoSeq += 1;
    const pedido = model.criarPedido(`P${ctx.s.pedidoSeq}`);
    ctx.s.pedidos.push(pedido);
    ctx.s.atualId = pedido.id;
    fluxo(ctx, pedido);
    return pedido;
  }

  function pedidoComDados(pedido) {
    return Boolean(pedido && (pedido.categoria || pedido.problema));
  }

  function ativos(ctx) {
    return ctx.s.pedidos.filter((item) => model.ativoOuReservado(item) && (pedidoComDados(item) || item.estado !== "draft"));
  }

  function enviadoAoProfissional(pedido) {
    return ["pending", "countered", "accepted", "reserved"].includes(pedido.estado);
  }

  // ---------- Textos ----------

  function regiaoDe(ctx, id) {
    return ctx.catalogo.regioes[id];
  }

  function descricaoProblema(ctx, pedido) {
    const problema = pedido.problemaId && ctx.catalogo.problema(pedido.problemaId);
    if (problema) return problema.titulo.charAt(0).toLowerCase() + problema.titulo.slice(1);
    const texto = String(pedido.problema || "").trim().replace(/[.!?]+$/, "");
    if (!texto) return "";
    const curto = texto.length > 60 ? `${texto.slice(0, 57).trim()}...` : texto;
    return curto.charAt(0).toLowerCase() + curto.slice(1);
  }

  function servicoTexto(ctx, pedido) {
    const categoria = ctx.catalogo.categorias[pedido.categoria];
    const problema = descricaoProblema(ctx, pedido);
    return problema ? `${categoria.nome}, ${problema}` : categoria.nome;
  }

  function quandoPreferencia(ctx, pedido) {
    if (pedido.urgencia === "urgente") return "o horário mais cedo";
    const { dia, periodo, horario, depoisDe, antesDe } = pedido.preferencia;
    const partes = [];
    if (dia) partes.push(clock.descreverDia(dia, ctx.agora));
    if (horario) partes.push(`às ${horario}`);
    else {
      if (periodo === "noite") partes.push("à noite");
      else if (periodo && !depoisDe && !antesDe) partes.push(agenda.periodoEm(periodo));
      if (depoisDe) partes.push(`depois das ${depoisDe}`);
      if (antesDe) partes.push(`antes das ${antesDe}`);
    }
    if (!partes.length) return "os próximos dias";
    if (!dia) partes.push("nos próximos dias");
    return partes.join(" ");
  }

  function quandoTexto(ctx, pedido) {
    const texto = quandoPreferencia(ctx, pedido);
    if (texto === "o horário mais cedo") return "o quanto antes";
    return texto === "os próximos dias" ? "nos próximos dias" : texto;
  }

  function linhaFaz(item) {
    const rotulos = item.especialidades.map((chave) => catalogoPadrao.especialidades[chave]).filter(Boolean);
    if (rotulos.length <= 1) return rotulos.join("");
    return `${rotulos.slice(0, -1).join(", ")} e ${rotulos[rotulos.length - 1]}`;
  }

  function estimativaTexto(valor) {
    return `Estimativa de mão de obra: ${moeda(valor)} (ilustrativa). Materiais à parte.`;
  }

  function valores(ctx, pedido) {
    return model.calcularValores(pedido, ctx.config);
  }

  function fraseStatus(ctx) {
    const pedido = atual(ctx);
    const reservadoExtra = ctx.s.pedidos.find((item) => item.estado === "reserved" && (!pedido || item.id !== pedido.id));
    let frase;
    if (!pedido || (!pedidoComDados(pedido) && pedido.estado === "draft")) {
      frase = "Você ainda não tem nenhum pedido. Me conta o que está acontecendo aí.";
    } else {
      const item = pessoa(ctx, pedido.profissionalId);
      switch (pedido.estado) {
        case "draft":
          frase = ["opcoes", "sem_opcoes"].includes(fluxo(ctx, pedido).etapa)
            ? "Seu pedido ainda não foi enviado. Falta escolher um profissional."
            : "Seu pedido ainda não foi enviado. Estou reunindo as informações.";
          break;
        case "selected":
          frase = `Você escolheu ${oNome(item)}, mas o pedido ainda não foi enviado.`;
          break;
        case "pending":
          frase = `O pedido foi enviado ${paraONome(item)} e ainda aguarda a resposta ${item.genero === "f" ? "dela" : "dele"}.`;
          break;
        case "countered":
          frase = `${capitalizar(oNome(item))} propôs outro horário: ${agenda.descreverVaga(pedido.vagaProposta, ctx.agora)}. Falta você responder.`;
          break;
        case "accepted":
          frase = `${capitalizar(oNome(item))} aceitou. Falta só você confirmar.`;
          break;
        case "declined":
          frase = `${capitalizar(oNome(item))} não pôde atender. Você pode escolher outra opção.`;
          break;
        case "reserved":
          frase = `Está confirmado com ${oNome(item)}, ${agenda.descreverVaga(pedido.vaga, ctx.agora)}.`;
          break;
        case "completed":
          frase = `O serviço com ${oNome(item)} foi concluído.`;
          break;
        default:
          frase = "Seu último pedido foi cancelado.";
      }
    }
    if (reservadoExtra && pedido && pedido.estado !== "reserved") {
      const item = pessoa(ctx, reservadoExtra.profissionalId);
      frase += ` Você também tem um atendimento confirmado com ${oNome(item)}, ${agenda.descreverVaga(reservadoExtra.vaga, ctx.agora)}.`;
    }
    return frase;
  }

  // ---------- Etapas do cliente ----------

  function temPreferencia(pedido) {
    return Object.values(pedido.preferencia).some(Boolean);
  }

  function proximaEtapa(ctx, pedido) {
    const estado = fluxo(ctx, pedido);
    if (!pedido.categoria && !pedido.problema) return "problema";
    if (estado.ambiguo && !pedido.categoria) return "ambiguo";
    if (!pedido.categoria) return "categoria";
    if (!pedido.problema) return "problema";
    if (!estado.contextoPerguntado && pedido.contexto === null) return "contexto";
    if (pedido.urgencia === null && estado.sinal && !estado.sinalPerguntado) return "sinal";
    if (pedido.urgencia === null && !temPreferencia(pedido)) return "quando";
    if (!pedido.regiao) return "regiao";
    if (pedido.urgencia !== "urgente") {
      if (!pedido.preferencia.dia) return "dia";
      const p = pedido.preferencia;
      if (!p.periodo && !p.horario && !p.depoisDe && !p.antesDe && !estado.periodoLivre) return "periodo";
    }
    if (!estado.fotoPerguntada && !pedido.fotos.length) return "foto";
    return "resumo";
  }

  const EXEMPLOS = {
    hidraulica: "torneira pingando ou cano vazando",
    eletricidade: "tomada sem energia ou chuveiro que não esquenta",
    reparos: "porta arrastando ou prateleira para instalar",
  };

  function listaServicos(ctx) {
    return ctx.catalogo.ordemCategorias.map((id) => ({
      titulo: ctx.catalogo.categorias[id].nome,
      linhas: ctx.catalogo.servicosComuns[id].map((problemaId) => {
        const problema = ctx.catalogo.problema(problemaId);
        return { titulo: problema.titulo, descricao: problema.descricao, comando: { tipo: "servico", problemaId } };
      }),
    }));
  }

  function regioesLista(ctx) {
    return [{
      titulo: "Regiões de demonstração",
      linhas: ctx.catalogo.ordemRegioes.map((id) => ({
        titulo: ctx.catalogo.regioes[id].nome,
        descricao: "Região de exemplo desta demonstração",
        comando: { tipo: "regiao", regiao: id },
      })),
    }];
  }

  function rotuloPeriodo(ctx, periodo) {
    const dados = ctx.config.PERIODOS[periodo];
    const inicio = Number(dados.inicio.slice(0, 2));
    const fim = Number(dados.fim.slice(0, 2));
    return `${dados.nome}, ${inicio}h às ${fim}h`;
  }

  function perguntar(ctx, pedido, etapa) {
    const estado = fluxo(ctx, pedido);
    estado.etapa = etapa;
    const vinculo = vinculoPedido(pedido, ["draft"], { etapa });
    switch (etapa) {
      case "problema": {
        const exemplo = pedido.categoria ? EXEMPLOS[pedido.categoria] : "torneira pingando, tomada sem energia ou porta arrastando";
        ze(ctx, `Me conta o que está acontecendo. Por exemplo: ${exemplo}.`);
        break;
      }
      case "categoria":
        zeBotoes(ctx, "Esse serviço é de hidráulica, eletricidade ou pequenos reparos?", ctx.catalogo.ordemCategorias.map((id) => ({
          titulo: ctx.catalogo.categorias[id].nome, comando: { tipo: "categoria", categoria: id },
        })), vinculo);
        break;
      case "ambiguo":
        zeBotoes(ctx, "O chuveiro não esquenta ou está vazando?", [
          { titulo: "Não esquenta", comando: { tipo: "ambiguo", problemaId: "chuveiro_eletrico" } },
          { titulo: "Está vazando", comando: { tipo: "ambiguo", problemaId: "chuveiro_vazando" } },
        ], vinculo);
        break;
      case "contexto": {
        estado.contextoPerguntado = true;
        const dados = ctx.catalogo.contexto[pedido.categoria];
        zeBotoes(ctx, dados.pergunta, dados.respostas.map((resposta) => ({ titulo: resposta.titulo, comando: { tipo: "contexto", resposta: resposta.id } })), vinculo);
        break;
      }
      case "sinal":
        estado.sinalPerguntado = true;
        zeBotoes(ctx, "Isso parece precisar de atendimento rápido. Quer que eu procure o horário mais cedo possível?", [
          { titulo: "Sim, o quanto antes", comando: { tipo: "urgencia", urgente: true } },
          { titulo: "Pode agendar", comando: { tipo: "urgencia", urgente: false } },
        ], vinculo);
        break;
      case "quando":
        zeBotoes(ctx, "Tem dia e horário de preferência, ou precisa o quanto antes?", [
          { titulo: "O quanto antes", comando: { tipo: "urgencia", urgente: true } },
          { titulo: "Escolher dia", comando: { tipo: "urgencia", urgente: false } },
        ], vinculo);
        break;
      case "regiao":
        emitir(ctx, {
          tipo: "pedido_localizacao",
          texto: "Em qual região é o serviço? Pode digitar o bairro ou a região, ou tocar em Enviar localização.",
          acoes: [{ titulo: "Enviar localização", comando: { tipo: "abrir_localizacao" } }],
          vinculo,
        });
        break;
      case "dia": {
        const dias = agenda.diasComVaga(pedido, contextoAgenda(ctx));
        if (!dias.length) {
          ze(ctx, "Não tenho horários livres nos próximos dias para essa região. Pode me dizer outra região?");
          estado.etapa = "regiao";
          break;
        }
        const descricao = (periodos) => (periodos.length === 2 ? "Manhã e tarde" : periodos[0] === "manha" ? "Só de manhã" : "Só à tarde");
        zeLista(ctx, "Qual dia fica melhor para você?", "Escolher dia", [{
          titulo: "Dias com horário livre",
          linhas: dias.map((item) => ({ titulo: clock.rotuloDia(item.dia, ctx.agora), descricao: descricao(item.periodos), comando: { tipo: "dia", dia: item.dia } })),
        }], vinculo);
        break;
      }
      case "periodo": {
        const periodos = agenda.periodosComVaga(pedido, pedido.preferencia.dia, contextoAgenda(ctx));
        const lista = periodos.length ? periodos : ["manha", "tarde"];
        zeBotoes(ctx, "Qual período fica melhor?", lista.map((periodo) => ({ titulo: rotuloPeriodo(ctx, periodo), comando: { tipo: "periodo", periodo } })), vinculo);
        break;
      }
      case "foto":
        estado.fotoPerguntada = true;
        zeBotoes(ctx, "Se tiver uma foto do problema, pode mandar. Ajuda o profissional a entender antes de ir.", [
          { titulo: "Seguir sem foto", comando: { tipo: "pular_foto" } },
        ], vinculo);
        break;
      case "resumo":
        resumo(ctx, pedido);
        break;
      default:
        break;
    }
  }

  function resumo(ctx, pedido) {
    const estado = fluxo(ctx, pedido);
    estado.etapa = "resumo";
    const regiao = regiaoDe(ctx, pedido.regiao);
    const linhas = [
      "Confere se está tudo certo:",
      `*Serviço:* ${servicoTexto(ctx, pedido)}`,
    ];
    if (pedido.urgencia === "urgente") linhas.push("*Urgência:* o quanto antes");
    else {
      const p = pedido.preferencia;
      let preferencia = "sem urgência";
      if (p.horario) preferencia = `às ${p.horario}`;
      else if (p.depoisDe || p.antesDe) preferencia = [p.depoisDe && `depois das ${p.depoisDe}`, p.antesDe && `antes das ${p.antesDe}`].filter(Boolean).join(" e ");
      else if (estado.periodoLivre && !p.periodo) preferencia = "qualquer horário do dia";
      linhas.push(`*Preferência:* ${preferencia}`);
    }
    linhas.push(`*Região:* ${regiao.nome}`);
    linhas.push(`*Quando:* ${pedido.urgencia === "urgente" ? "primeiro horário disponível" : quandoPreferencia(ctx, pedido)}`);
    linhas.push(`*Fotos:* ${pedido.fotos.length ? pedido.fotos.length : "nenhuma"}`);
    zeBotoes(ctx, linhas.join("\n"), [
      { titulo: "Buscar profissionais", comando: { tipo: "buscar" } },
      { titulo: "Corrigir", comando: { tipo: "corrigir" } },
    ], vinculoPedido(pedido, ["draft"], { etapa: "resumo" }));
  }

  function anunciarEntendi(ctx, pedido, primeira) {
    const categoria = ctx.catalogo.categorias[pedido.categoria];
    const problema = descricaoProblema(ctx, pedido);
    const prefixo = primeira ? "Oi! Sou o Seu Zé. " : "";
    ze(ctx, problema ? `${prefixo}Entendi: ${problema}, serviço de ${categoria.minuscula}.` : `${prefixo}Entendi: serviço de ${categoria.minuscula}.`);
  }

  function avancar(ctx, pedido) {
    const atualizado = pedidoPorId(ctx, pedido.id);
    perguntar(ctx, atualizado, proximaEtapa(ctx, atualizado));
  }

  function contextoDoTexto(ctx, categoria, texto) {
    const dados = ctx.catalogo.contexto[categoria];
    if (!dados || !dados.ja_respondido.test(texto)) return null;
    if (categoria === "hidraulica") {
      if (/\b(escorr\w*|jorr\w*|sem parar)\b/.test(texto)) return dados.respostas[1];
      return dados.respostas[0];
    }
    if (categoria === "eletricidade") return /\b(casa toda|casa inteira|varios)\b/.test(texto) ? dados.respostas[1] : dados.respostas[0];
    return /\bnao tenho\b/.test(texto) ? dados.respostas[1] : dados.respostas[0];
  }

  // Monta o patch a partir dos campos extraídos. Campo já preenchido só muda com correção ou na etapa dele.
  function patchDeCampos(pedido, campos, opcoes = {}) {
    const sobrescrever = new Set(opcoes.sobrescrever || []);
    const correcao = Boolean(opcoes.correcao);
    const pode = (campo, atualValor) => atualValor === null || atualValor === undefined || atualValor === "" || correcao || sobrescrever.has(campo);
    const patch = {};
    if (campos.categoria && pode("categoria", pedido.categoria) && campos.categoria !== pedido.categoria) {
      patch.categoria = campos.categoria;
      patch.problemaId = campos.problemaId || null;
      patch.contexto = null;
    }
    if (campos.problemaId && (pode("problemaId", pedido.problemaId) || patch.categoria)) patch.problemaId = campos.problemaId;
    if (campos.tipo && (pode("tipo", pedido.tipo) || patch.categoria)) patch.tipo = campos.tipo;
    if (campos.urgencia && pode("urgencia", pedido.urgencia)) patch.urgencia = campos.urgencia;
    if (campos.regiao && pode("regiao", pedido.regiao)) patch.regiao = campos.regiao;
    const preferencia = {};
    const novos = campos.preferencia || {};
    for (const campo of model.CAMPOS_PREFERENCIA) {
      if (novos[campo] && pode(campo, pedido.preferencia[campo])) preferencia[campo] = novos[campo];
    }
    const mudouHorario = Object.keys(preferencia).length > 0;
    if (mudouHorario && (correcao || sobrescrever.size)) {
      if (preferencia.periodo || preferencia.horario || preferencia.depoisDe || preferencia.antesDe) {
        for (const campo of ["periodo", "horario", "depoisDe", "antesDe"]) {
          if (!preferencia[campo] && pedido.preferencia[campo]) preferencia[campo] = null;
        }
      }
      if (preferencia.dia && !novos.periodo && pedido.preferencia.periodo && !novos.horario) {
        // Mantém o período quando só o dia muda.
      }
    }
    if (mudouHorario) patch.preferencia = preferencia;
    if (mudouHorario && pedido.urgencia === "urgente" && !campos.urgencia && (correcao || sobrescrever.size)) patch.urgencia = "normal";
    if (mudouHorario && pedido.urgencia === null && !campos.urgencia) patch.urgencia = "normal";
    return patch;
  }

  function descreverMudanca(ctx, antes, depois, campos) {
    const partes = [];
    if (campos.some((campo) => ["dia", "periodo", "horario", "depoisDe", "antesDe"].includes(campo))) partes.push(quandoTexto(ctx, depois));
    if (campos.includes("regiao")) {
      const regiao = regiaoDe(ctx, depois.regiao);
      partes.push(`${regiao.artigo} ${regiao.nome}`);
    }
    if (campos.includes("categoria")) partes.push(ctx.catalogo.categorias[depois.categoria].minuscula);
    if (campos.includes("tipo") && !campos.includes("categoria")) partes.push(ctx.catalogo.tipos[depois.tipo]);
    if (campos.includes("urgencia") && depois.urgencia === "urgente") partes.push("o quanto antes");
    if (!partes.length) return "Certo, atualizei o pedido.";
    return `Certo, mudei para ${partes.join(" e ")}.`;
  }

  function nomeCampos(campos) {
    const nomes = [];
    const mapa = { dia: "o dia", periodo: "o período", horario: "o horário", depoisDe: "o horário", antesDe: "o horário", regiao: "a região", categoria: "o serviço", tipo: "o tipo de serviço", urgencia: "a urgência", profissionalId: "o profissional" };
    for (const campo of campos) {
      const nomeCampo = mapa[campo];
      if (nomeCampo && !nomes.includes(nomeCampo)) nomes.push(nomeCampo);
    }
    if (nomes.length <= 1) return nomes[0] || "o pedido";
    return `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
  }

  // ---------- Busca e opções ----------

  function cartao(ctx, opcao) {
    const item = pessoa(ctx, opcao.profissionalId);
    const categoria = ctx.catalogo.categorias[item.categoria];
    const regiao = regiaoDe(ctx, atual(ctx).regiao);
    const avaliacao = item.avaliacaoSimulada.toFixed(1).replace(".", ",");
    const linhas = [
      `*${item.nome}* · ${categoria.nome} ⭐ ${avaliacao} · ${item.servicosSimulados} serviços (simulado)`,
      `${agenda.descreverVagaMaiuscula(opcao.vaga, ctx.agora)} · atende ${regiao.artigo} ${regiao.nome}`,
      `Estimativa de mão de obra: ${moeda(opcao.estimativa)} (ilustrativa)`,
      `Faz: ${linhaFaz(item)}`,
      item.verificacaoSimulada,
      `Por que indiquei: ${opcao.motivo}`,
    ];
    ze(ctx, linhas.join("\n"), { avatar: { iniciais: profissionaisPadrao.iniciais(item.nome), cor: item.cor }, profissionalCartao: item.id });
  }

  function listaEscolher(ctx, pedido, opcoes, texto) {
    zeLista(ctx, texto || "Qual você prefere? Toque em Escolher ou escreva o nome.", "Escolher", [{
      titulo: "Profissionais",
      linhas: opcoes.map((opcao) => {
        const item = pessoa(ctx, opcao.profissionalId);
        const avaliacao = item.avaliacaoSimulada.toFixed(1).replace(".", ",");
        return {
          titulo: item.nome,
          descricao: `${clock.rotuloDia(opcao.vaga.dia, ctx.agora)} ${opcao.vaga.hora} · ${moeda(opcao.estimativa)} · ⭐ ${avaliacao}`,
          comando: { tipo: "escolher", profissionalId: opcao.profissionalId, vaga: opcao.vaga, estimativa: opcao.estimativa },
        };
      }),
    }], vinculoPedido(pedido, ["draft", "declined"]));
  }

  function buscar(ctx, pedido, opcoes = {}) {
    if (ctx.s.emergencia) {
      lembrarEmergencia(ctx);
      return;
    }
    const estado = fluxo(ctx, pedido);
    if (opcoes.ordem) estado.ordem = opcoes.ordem;
    const excluir = [...estado.excluir];
    const resultado = agenda.buscar(pedido, contextoAgenda(ctx, { ordem: estado.ordem, excluir, preferir: opcoes.preferir || null }));
    estado.opcoes = resultado;
    const regiao = regiaoDe(ctx, pedido.regiao);
    if (!resultado.length) {
      estado.etapa = "sem_opcoes";
      if (opcoes.intro) ze(ctx, opcoes.intro);
      const quando = quandoTexto(ctx, pedido);
      ze(ctx, `Não encontrei ninguém livre ${quando}.`);
      const alternativas = agenda.alternativas(pedido, contextoAgenda(ctx, { excluir }));
      if (!alternativas.length) {
        ze(ctx, "Não tenho horários livres nos próximos dias para essa região. Se quiser, me diga outra região.");
        return;
      }
      zeBotoes(ctx, "Tenho estes horários livres. Se preferir, pode digitar outro dia.", alternativas.map((alternativa) => ({
        titulo: alternativa.titulo, comando: { tipo: "alternativa", dia: alternativa.dia, periodo: alternativa.periodo },
      })), vinculoPedido(pedido, ["draft", "declined"]));
      return;
    }
    estado.etapa = "opcoes";
    const quantidade = resultado.length === 1 ? "1 profissional" : `${resultado.length} profissionais`;
    if (opcoes.intro) ze(ctx, opcoes.intro);
    else if (estado.ordem === "preco" && opcoes.reordenado) ze(ctx, "Ordenei pela estimativa de mão de obra, da menor para a maior:");
    else ze(ctx, `Encontrei ${quantidade} para ${quandoPreferencia(ctx, pedido)} na região ${regiao.nome}:`);
    for (const opcao of resultado) cartao(ctx, opcao);
    listaEscolher(ctx, pedido, resultado);
  }

  function escolher(ctx, pedido, opcao) {
    const escolhido = model.escolher(pedido, opcao.profissionalId, opcao.vaga, opcao.estimativa);
    if (escolhido === pedido) {
      ze(ctx, fraseStatus(ctx));
      return;
    }
    salvar(ctx, escolhido);
    fluxo(ctx, escolhido).etapa = "escolhido";
    const item = pessoa(ctx, opcao.profissionalId);
    zeBotoes(ctx, `Você escolheu ${oNome(item)}: ${agenda.descreverVaga(opcao.vaga, ctx.agora)}, estimativa de ${moeda(opcao.estimativa)} (ilustrativa). Posso enviar o pedido para ${ela(item)}? Nada fica reservado ainda.`, [
      { titulo: "Enviar pedido", comando: { tipo: "enviar" } },
      { titulo: "Ver outras opções", comando: { tipo: "ver_outras" } },
    ], vinculoPedido(escolhido, ["selected"]));
  }

  function escolherPorTexto(ctx, pedido, escolha) {
    const opcoes = fluxo(ctx, pedido).opcoes || [];
    if (!opcoes.length) return false;
    let opcao = null;
    if (escolha.ids) opcao = opcoes.find((item) => escolha.ids.includes(item.profissionalId));
    else if (escolha.criterio === "cedo") opcao = [...opcoes].sort((a, b) => a.vaga.inicio - b.vaga.inicio)[0];
    else if (escolha.criterio === "barato") opcao = [...opcoes].sort((a, b) => a.estimativa - b.estimativa)[0];
    else if (escolha.criterio === "avaliacao") opcao = [...opcoes].sort((a, b) => pessoa(ctx, b.profissionalId).avaliacaoSimulada - pessoa(ctx, a.profissionalId).avaliacaoSimulada)[0];
    else if (typeof escolha.indice === "number") opcao = escolha.indice === -1 ? opcoes[opcoes.length - 1] : opcoes[escolha.indice];
    if (!opcao && escolha.ids) {
      const item = pessoa(ctx, escolha.ids[0]);
      ze(ctx, `${capitalizar(oNome(item))} não está entre as opções para esse pedido. Pode escolher uma das opções da lista.`);
      return true;
    }
    if (!opcao) return false;
    escolher(ctx, pedido, opcao);
    return true;
  }

  // ---------- Profissional: template e respostas ----------

  function enviarTemplate(ctx, pedido, remarcacao = false) {
    const item = pessoa(ctx, pedido.profissionalId);
    const regiao = regiaoDe(ctx, pedido.regiao);
    const categoria = ctx.catalogo.categorias[pedido.categoria];
    const foto = pedido.fotos.length ? ctx.s.fotos[pedido.fotos[0]] : null;
    const linhas = [
      `*Serviço:* ${categoria.nome}${pedido.problemaId ? `, ${descricaoProblema(ctx, pedido)}` : ""}`,
      `*Problema:* ${pedido.problema}`,
      `*Tipo:* ${ctx.catalogo.tipos[pedido.tipo || "reparo"]}`,
      `*Região:* ${regiao.nome}`,
      `*Quando:* ${agenda.descreverVaga(pedido.vaga, ctx.agora)}`,
      `*Urgência:* ${pedido.urgencia === "urgente" ? "Urgente" : "sem urgência"}`,
    ];
    if (pedido.contexto) linhas.push(`*Contexto:* ${pedido.contexto}`);
    linhas.push(`Sua estimativa cadastrada: ${moeda(pedido.estimativa)}`);
    ctx.s.proAtivo = item.id;
    emitir(ctx, {
      conversa: "profissional",
      profissionalId: item.id,
      tipo: "template",
      titulo: remarcacao ? "Remarcação 🔧" : "Novo pedido 🔧",
      cabecalho: foto ? { imagem: { src: foto.src, alt: foto.alt } } : null,
      texto: linhas.join("\n"),
      rodape: "Responda em até 15 min (simulado)",
      acoes: [
        { titulo: "Aceitar", comando: { tipo: "pro_aceitar" } },
        { titulo: "Recusar", comando: { tipo: "pro_recusar" } },
        { titulo: "Outro horário", comando: { tipo: "pro_outro" } },
      ],
      vinculo: vinculoPedido(pedido, ["pending"]),
    });
  }

  function enviar(ctx, pedido) {
    if (ctx.s.emergencia) {
      lembrarEmergencia(ctx);
      return;
    }
    const enviado = model.enviar(pedido);
    if (enviado === pedido) {
      ze(ctx, fraseStatus(ctx));
      return;
    }
    salvar(ctx, enviado);
    const item = pessoa(ctx, enviado.profissionalId);
    ze(ctx, `Pedido enviado ${paraONome(item)}. ${capitalizar(ela(item))} costuma responder em ${item.tempoRespostaSimulado} (simulado). Te aviso aqui assim que ${ela(item)} responder.`);
    enviarTemplate(ctx, enviado);
  }

  function aceitarPeloProfissional(ctx, pedido) {
    const aceito = model.aceitar(pedido);
    if (aceito === pedido) return;
    salvar(ctx, aceito);
    const item = pessoa(ctx, aceito.profissionalId);
    proMsg(ctx, item.id, "Combinado. Avisei o cliente e agora falta ele confirmar.");
    const regiao = regiaoDe(ctx, aceito.regiao);
    zeBotoes(ctx, `Boa notícia: ${oNome(item)} aceitou${aceito.remarcacao ? " a remarcação" : ""}. ${agenda.descreverVagaMaiuscula(aceito.vaga, ctx.agora)}, ${regiao.em}. ${estimativaTexto(aceito.estimativa).replace(" Materiais à parte.", "")} Posso confirmar?`, [
      { titulo: "Confirmar", comando: { tipo: "confirmar" } },
      { titulo: "Trocar profissional", comando: { tipo: "trocar" } },
      { titulo: "Cancelar", comando: { tipo: "cancelar" } },
    ], vinculoPedido(aceito, ["accepted"]));
  }

  function recusarPeloProfissional(ctx, pedido, comLista = true) {
    const recusado = model.recusar(pedido);
    if (recusado === pedido) return;
    salvar(ctx, recusado);
    const item = pessoa(ctx, pedido.profissionalId);
    if (comLista) {
      proLista(ctx, item.id, "Tudo bem, avisei o cliente. Se quiser, me conta o motivo. É opcional.", "Motivo", [{
        titulo: "Motivo da recusa",
        linhas: ["Sem agenda", "Fora da minha região", "Não faço esse serviço", "Outro"].map((motivo) => ({ titulo: motivo, comando: { tipo: "pro_motivo", motivo } })),
      }], vinculoPedido(recusado, ["declined", "draft", "selected", "pending", "countered", "accepted", "reserved"]));
    } else {
      proMsg(ctx, item.id, "Tudo bem, avisei o cliente.");
    }
    const resultado = agenda.buscar(recusado, contextoAgenda(ctx, { ordem: fluxo(ctx, recusado).ordem, excluir: fluxo(ctx, recusado).excluir }));
    if (resultado.length) {
      buscar(ctx, recusado, { intro: `${capitalizar(oNome(item))} não vai conseguir atender. Separei outras opções para você:` });
      fluxo(ctx, recusado).etapa = "opcoes";
    } else {
      buscar(ctx, recusado, { intro: `${capitalizar(oNome(item))} não vai conseguir atender.` });
    }
  }

  function listaOutroHorario(ctx, pedido) {
    const item = pessoa(ctx, pedido.profissionalId);
    const vagas = agenda.vagasDoProfissional(item, contextoAgenda(ctx), pedido.vaga.inicio);
    if (!vagas.length) {
      proMsg(ctx, item.id, "Não encontrei outros horários livres na sua agenda nos próximos dias.");
      return;
    }
    proLista(ctx, item.id, "Qual horário você pode oferecer ao cliente?", "Escolher horário", [{
      titulo: "Seus horários livres",
      linhas: vagas.map((vaga) => ({
        titulo: `${clock.rotuloDia(vaga.dia, ctx.agora)} às ${vaga.hora}`,
        descricao: vaga.periodo === "manha" ? "Manhã" : "Tarde",
        comando: { tipo: "pro_propor", vaga },
      })),
    }], vinculoPedido(pedido, ["pending"]));
  }

  function proporHorario(ctx, pedido, vaga) {
    const proposto = model.proporHorario(pedido, vaga);
    if (proposto === pedido) return;
    salvar(ctx, proposto);
    const item = pessoa(ctx, pedido.profissionalId);
    proMsg(ctx, item.id, "Enviei a proposta ao cliente. Te aviso quando ele responder.");
    const mesmoDia = pedido.vaga.dia === vaga.dia;
    const antes = mesmoDia ? `às ${pedido.vaga.hora}` : agenda.descreverVaga(pedido.vaga, ctx.agora);
    zeBotoes(ctx, `${capitalizar(oNome(item))} não consegue ${antes}, mas pode ${agenda.descreverVaga(vaga, ctx.agora)}. Serve?`, [
      { titulo: "Serve, confirmar", comando: { tipo: "aceitar_proposta" } },
      { titulo: "Ver outras opções", comando: { tipo: "ver_outras" } },
    ], vinculoPedido(proposto, ["countered"]));
  }

  function confirmarReserva(ctx, reservado) {
    const item = pessoa(ctx, reservado.profissionalId);
    const regiao = regiaoDe(ctx, reservado.regiao);
    fluxo(ctx, reservado).etapa = "reservado";
    ze(ctx, `Pronto, está confirmado ✅ ${item.nome}, ${agenda.descreverVaga(reservado.vaga, ctx.agora)}.`);
    ze(ctx, `Nesta demonstração, uso um endereço fictício: ${ctx.config.ENDERECO_DEMONSTRACAO}, ${regiao.nome}. Se precisar remarcar ou cancelar, é só me escrever aqui.`);
    proMsg(ctx, item.id, `Confirmado ✅ Cliente de demonstração. Endereço fictício: ${ctx.config.ENDERECO_DEMONSTRACAO}, ${regiao.nome}. ${agenda.descreverVagaMaiuscula(reservado.vaga, ctx.agora)}.`);
  }

  function confirmar(ctx, pedido) {
    if (ctx.s.emergencia) {
      lembrarEmergencia(ctx);
      return;
    }
    const reservado = model.confirmar(pedido);
    if (reservado === pedido) {
      ze(ctx, fraseStatus(ctx));
      return;
    }
    salvar(ctx, reservado);
    confirmarReserva(ctx, reservado);
  }

  function aceitarProposta(ctx, pedido) {
    if (ctx.s.emergencia) {
      lembrarEmergencia(ctx);
      return;
    }
    const reservado = model.aceitarProposta(pedido);
    if (reservado === pedido) {
      ze(ctx, fraseStatus(ctx));
      return;
    }
    salvar(ctx, reservado);
    confirmarReserva(ctx, reservado);
  }

  function verOutras(ctx, pedido) {
    const antes = pedido;
    const depois = model.verOutras(pedido);
    if (depois === pedido) {
      ze(ctx, fraseStatus(ctx));
      return;
    }
    salvar(ctx, depois);
    const item = pessoa(ctx, antes.profissionalId);
    const estado = fluxo(ctx, depois);
    if (item && !estado.excluir.includes(item.id)) estado.excluir.push(item.id);
    if (antes.estado === "countered") {
      proMsg(ctx, item.id, "O cliente preferiu ver outras opções e esta solicitação foi cancelada.");
    }
    buscar(ctx, depois);
  }

  function pedirConclusao(ctx, pedido) {
    const item = pessoa(ctx, pedido.profissionalId);
    ctx.s.proAtivo = item.id;
    proBotoes(ctx, item.id, "Conseguiu finalizar o serviço?", [{ titulo: "Concluí", comando: { tipo: "pro_concluir" } }], vinculoPedido(pedido, ["reserved"]));
  }

  function perguntarValor(ctx, pedido) {
    const item = pessoa(ctx, pedido.profissionalId);
    ctx.s.aguardandoValor = pedido.id;
    proBotoes(ctx, item.id, "Qual foi o valor final da mão de obra?", [
      { titulo: `Manter ${moeda(pedido.estimativa)}`, comando: { tipo: "pro_valor_manter" } },
      { titulo: "Outro valor", comando: { tipo: "pro_valor_outro" } },
    ], vinculoPedido(pedido, ["reserved"]));
  }

  function concluir(ctx, pedido, valorFinal) {
    const concluido = model.concluir(pedido, valorFinal);
    if (concluido === pedido) return false;
    salvar(ctx, concluido);
    ctx.s.aguardandoValor = null;
    const item = pessoa(ctx, concluido.profissionalId);
    const conta = valores(ctx, concluido);
    proMsg(ctx, item.id, `Registrado. Valor final: ${moeda(conta.valorFinal, true)}. Comissão do Seu Zé (${Math.round(ctx.config.COMISSAO * 100)}%): ${moeda(conta.comissao, true)}. Você recebe: ${moeda(conta.liquido, true)}. Nesta demonstração nada é cobrado.`);
    if (!ctx.s.planoProOferecido) {
      ctx.s.planoProOferecido = true;
      proBotoes(ctx, item.id, `Estamos estudando um plano opcional para profissionais, com perfil e agenda, por ${moeda(ctx.config.PLANO_PRO_MENSAL)} ao mês. Ele não muda a ordem em que você aparece para os clientes. Quer saber mais?`, [
        { titulo: "Saber mais", comando: { tipo: "pro_plano", saber: true } },
        { titulo: "Agora não", comando: { tipo: "pro_plano", saber: false } },
      ], null);
    }
    ze(ctx, `Oi! ${capitalizar(oNome(item))} marcou o serviço como concluído.`);
    ze(ctx, `Valor final de mão de obra informado ${pelo(item)} ${nome(item)}: ${moeda(conta.valorFinal)} (simulado). Materiais, se houver, são combinados diretamente.`);
    zeBotoes(ctx, "Deu tudo certo?", [
      { titulo: "Deu certo", comando: { tipo: "deu_certo" } },
      { titulo: "Tive um problema", comando: { tipo: "tive_problema" } },
    ], vinculoPedido(concluido, ["completed"]));
    fluxo(ctx, concluido).etapa = "pos_servico";
    return true;
  }

  // ---------- Emergência ----------

  const TEXTOS_EMERGENCIA = Object.freeze({
    gas: "Cheiro de gás pode ser perigoso. Não acenda fogo e não ligue nem desligue interruptores ou aparelhos. Saia do local com as pessoas e, já do lado de fora, ligue para o Corpo de Bombeiros (193) ou para o atendimento de emergência da distribuidora de gás.",
    fogo: "Afaste-se e afaste as pessoas do local e ligue agora para o Corpo de Bombeiros (193).",
    choque: "Não toque na pessoa enquanto ela puder estar em contato com a energia. Ligue agora para o SAMU (192) ou para o Corpo de Bombeiros (193).",
    agua_energia: "Mantenha as pessoas longe da água perto de tomadas, fios e aparelhos. Se houver risco, ligue para o Corpo de Bombeiros (193).",
  });
  const SEGUNDA_EMERGENCIA = "Eu não faço atendimento de emergência. Quando o local estiver seguro, posso procurar um profissional para o reparo.";

  function emergencia(ctx, tipo, conversa, texto) {
    const destino = conversa === "profissional" ? ctx.s.proAtivo : null;
    const enviar = (mensagem, extra) => (conversa === "profissional" ? proMsg(ctx, destino, mensagem, extra) : ze(ctx, mensagem, extra));
    if (conversa === "profissional") ctx.s.emergenciaPro = { tipo };
    else ctx.s.emergencia = { tipo, texto: ctx.s.emergencia ? ctx.s.emergencia.texto : texto };
    enviar(TEXTOS_EMERGENCIA[tipo]);
    emitir(ctx, {
      conversa, profissionalId: destino, tipo: "botoes", texto: SEGUNDA_EMERGENCIA,
      acoes: [{ titulo: "Já está seguro", comando: { tipo: conversa === "profissional" ? "seguro_pro" : "seguro" } }],
      vinculo: { emergencia: conversa },
    });
  }

  function lembrarEmergencia(ctx, conversa = "cliente") {
    const destino = conversa === "profissional" ? ctx.s.proAtivo : null;
    emitir(ctx, {
      conversa, profissionalId: destino, tipo: "botoes",
      texto: "Por segurança, só sigo quando o local estiver seguro. Quando estiver, toque em Já está seguro ou me escreva que está seguro.",
      acoes: [{ titulo: "Já está seguro", comando: { tipo: conversa === "profissional" ? "seguro_pro" : "seguro" } }],
      vinculo: { emergencia: conversa },
    });
  }

  function liberarEmergencia(ctx) {
    const registro = ctx.s.emergencia;
    ctx.s.emergencia = null;
    ze(ctx, "Que bom que está tudo seguro. Agora posso procurar um profissional para o reparo.");
    let pedido = atual(ctx);
    if (registro && registro.texto) {
      const analise = nlu.analisar(registro.texto, { agora: ctx.agora, config: ctx.config });
      analise.intencao = { nome: "dados" };
      analise.campos = { ...analise.campos, problemaId: null };
      if ((analise.campos.categoria || analise.campos.ambiguo) && (!pedido || !model.emAndamento(pedido) || !pedidoComDados(pedido))) {
        if (!pedido || !model.emAndamento(pedido)) pedido = novoPedido(ctx);
        receberProblema(ctx, pedido, analise, false);
        return;
      }
    }
    if (pedido && pedido.estado === "draft" && pedidoComDados(pedido)) {
      const etapa = fluxo(ctx, pedido).etapa;
      if (["opcoes", "sem_opcoes"].includes(etapa)) buscar(ctx, pedido);
      else avancar(ctx, pedido);
      return;
    }
    if (pedido && model.ativoOuReservado(pedido) && pedido.estado !== "draft") {
      ze(ctx, fraseStatus(ctx));
      return;
    }
    if (!pedido || !model.emAndamento(pedido)) novoPedido(ctx);
    ze(ctx, "Me conta o que precisa consertar.");
  }

  // ---------- Entrada de texto do cliente ----------

  function receberProblema(ctx, pedido, analise, primeira) {
    const { campos } = analise;
    const etapa = fluxo(ctx, pedido).etapa;
    const patch = patchDeCampos(pedido, campos, { sobrescrever: etapa === "problema" ? ["categoria", "problemaId", "tipo"] : [] });
    if (nlu.descreveProblema(analise)) {
      patch.problema = limparSaudacao(analise.original).slice(0, ctx.config.LIMITE_MENSAGEM);
      if (!pedido.tipo && !patch.tipo) patch.tipo = campos.tipo || "reparo";
    }
    const categoriaAntes = pedido.categoria;
    const atualizado = model.alterar(pedido, patch).pedido;
    salvar(ctx, atualizado);
    const estado = fluxo(ctx, atualizado);
    if (campos.ambiguo && !atualizado.categoria) estado.ambiguo = true;
    if (campos.sinal) estado.sinal = true;
    if (atualizado.categoria && atualizado.contexto === null) {
      const resposta = contextoDoTexto(ctx, atualizado.categoria, analise.corrigido);
      if (resposta) {
        salvar(ctx, model.alterar(atualizado, { contexto: resposta.texto }).pedido);
        estado.contextoPerguntado = true;
        if (resposta.sinal) estado.sinal = true;
      }
    }
    const final = pedidoPorId(ctx, atualizado.id);
    if (final.categoria && (final.categoria !== categoriaAntes || primeira)) anunciarEntendi(ctx, final, primeira);
    else if (primeira) ze(ctx, "Oi! Sou o Seu Zé.");
    if (final.urgencia === "urgente" && pedido.urgencia !== "urgente") ze(ctx, "Vou procurar o horário mais cedo possível.");
    ctx.s.naoEntendidos = 0;
    avancar(ctx, final);
  }

  // "Oi, minha torneira..." vira "Minha torneira..." no texto do problema.
  function limparSaudacao(texto) {
    const limpo = String(texto ?? "").trim()
      .replace(/^(oi+e?|olá|ola|opa|e aí|eai|bom dia|boa tarde|boa noite|seu zé|seu ze)([\s,!.]+(seu zé|seu ze|tudo bem\??))*[\s,!.]+/i, "")
      .trim();
    if (!limpo) return String(texto ?? "").trim();
    return limpo.charAt(0).toUpperCase() + limpo.slice(1);
  }

  function abertura(ctx) {
    ze(ctx, "Oi! Eu sou o Seu Zé 👋");
    zeLista(ctx, "Te ajudo a encontrar encanador, eletricista ou alguém para pequenos reparos. Me conta o que está acontecendo aí.", "Ver serviços", listaServicos(ctx), { servicos: true }, { tituloLista: "Serviços" });
  }

  const REFORMULACOES = {
    problema: "Não entendi bem. Me descreve o problema em poucas palavras, por exemplo: a descarga não para de correr.",
    categoria: "Pode me dizer se é hidráulica, eletricidade ou pequenos reparos? Por exemplo: eletricidade.",
    ambiguo: "É um problema de aquecimento ou de vazamento? Por exemplo: não esquenta.",
    contexto: "Pode responder em poucas palavras, por exemplo: pingando.",
    sinal: "Se quiser o horário mais cedo, responda sim. Se prefere escolher o dia, responda pode agendar.",
    quando: "Pode me dizer o dia e o período? Por exemplo: amanhã à tarde. Ou escreva o quanto antes.",
    regiao: "Pode me dizer a região? Por exemplo: Zona Sul.",
    dia: "Qual dia? Pode escrever, por exemplo: sexta ou amanhã.",
    periodo: "Prefere de manhã ou à tarde?",
    foto: "Pode mandar a foto pelo clipe, ou escrever sem foto para seguir.",
    resumo: "Posso buscar os profissionais? Se algo estiver errado, me diga o que mudar. Por exemplo: muda pra Zona Norte.",
    opcoes: "Qual profissional você prefere? Pode escrever o nome ou, por exemplo, a primeira.",
    sem_opcoes: "Pode tocar em um dos horários ou escrever outro dia, por exemplo: sexta de manhã.",
    selected: "Posso enviar o pedido? Responda sim para enviar ou ver outras para comparar de novo.",
    accepted: "Posso confirmar o atendimento? Responda sim para confirmar.",
    countered: "O novo horário serve? Responda sim para confirmar ou ver outras opções.",
    declined: "Qual outra opção você prefere? Pode escrever o nome.",
    pos_servico: "Deu tudo certo com o serviço? Responda deu certo ou tive um problema.",
    avaliacao: "Que nota você dá, de 1 a 5? Por exemplo: 5.",
  };

  function ultimaDoZe(ctx, conversa = "cliente") {
    for (let i = ctx.s.mensagens.length - 1; i >= 0; i -= 1) {
      const mensagem = ctx.s.mensagens[i];
      if (mensagem.conversa === conversa && mensagem.autor === "ze") return mensagem;
    }
    return null;
  }

  function naoEntendido(ctx) {
    const pedido = atual(ctx);
    ctx.s.naoEntendidos += 1;
    let chave = "problema";
    if (pedido && pedido.estado === "draft") chave = fluxo(ctx, pedido).etapa;
    else if (pedido) chave = fluxo(ctx, pedido).avaliando ? "avaliacao" : (pedido.estado === "completed" ? "pos_servico" : pedido.estado);
    const segunda = ctx.s.naoEntendidos >= 2;
    if (segunda && pedido) {
      ctx.s.naoEntendidos = 0;
      if (pedido.estado === "draft" && !["opcoes", "sem_opcoes"].includes(chave)) {
        perguntar(ctx, pedido, chave);
        return;
      }
      if (pedido.estado === "draft" || pedido.estado === "declined") {
        if (fluxo(ctx, pedido).opcoes.length) listaEscolher(ctx, pedido, fluxo(ctx, pedido).opcoes);
        else buscar(ctx, pedido);
        return;
      }
      if (reenviarInterativa(ctx, pedido)) return;
    }
    if (segunda && !pedido) {
      ctx.s.naoEntendidos = 0;
      abertura(ctx);
      return;
    }
    let texto = REFORMULACOES[chave] || `Não entendi bem. ${fraseStatus(ctx)}`;
    if (["pending", "reserved", "cancelled", "completed"].includes(chave) && !REFORMULACOES[chave]) texto = `${fraseStatus(ctx)} Se precisar mudar algo, é só me escrever.`;
    const ultima = ultimaDoZe(ctx);
    if (ultima && ultima.texto === texto) texto = `Desculpe, ainda não entendi. ${texto}`;
    ze(ctx, texto);
  }

  function reenviarInterativa(ctx, pedido) {
    const item = pessoa(ctx, pedido.profissionalId);
    if (pedido.estado === "selected") {
      escolher(ctx, model.verOutras(pedido), { profissionalId: pedido.profissionalId, vaga: pedido.vaga, estimativa: pedido.estimativa });
      return true;
    }
    if (pedido.estado === "accepted") {
      zeBotoes(ctx, `${capitalizar(oNome(item))} aceitou. Posso confirmar?`, [
        { titulo: "Confirmar", comando: { tipo: "confirmar" } },
        { titulo: "Trocar profissional", comando: { tipo: "trocar" } },
        { titulo: "Cancelar", comando: { tipo: "cancelar" } },
      ], vinculoPedido(pedido, ["accepted"]));
      return true;
    }
    if (pedido.estado === "countered") {
      zeBotoes(ctx, `${capitalizar(oNome(item))} pode ${agenda.descreverVaga(pedido.vagaProposta, ctx.agora)}. Serve?`, [
        { titulo: "Serve, confirmar", comando: { tipo: "aceitar_proposta" } },
        { titulo: "Ver outras opções", comando: { tipo: "ver_outras" } },
      ], vinculoPedido(pedido, ["countered"]));
      return true;
    }
    return false;
  }

  function etapaParaNlu(ctx) {
    const pedido = atual(ctx);
    if (!pedido) return "problema";
    if (pedido.estado === "draft") return fluxo(ctx, pedido).etapa;
    return pedido.estado;
  }

  function textoCliente(ctx, texto) {
    eco(ctx, "cliente", texto);
    const analise = nlu.analisar(texto, { agora: ctx.agora, config: ctx.config, etapa: etapaParaNlu(ctx) });
    const intencao = analise.intencao.nome;
    if (intencao === "emergencia") {
      ctx.s.iniciada = true;
      emergencia(ctx, analise.intencao.tipo, "cliente", texto);
      return;
    }
    if (ctx.s.emergencia) {
      if (intencao === "seguro") liberarEmergencia(ctx);
      else if (intencao === "cancelar") intencaoCancelar(ctx);
      else lembrarEmergencia(ctx);
      return;
    }
    if (ctx.s.aguardandoRelato) {
      const pedido = pedidoPorId(ctx, ctx.s.aguardandoRelato);
      ctx.s.aguardandoRelato = null;
      salvar(ctx, model.relatarProblema(pedido, texto));
      ze(ctx, "Obrigado por contar. Registrei para a equipe (simulado). Quando precisar de outro serviço, é só mandar mensagem.");
      return;
    }
    if (!ctx.s.iniciada) {
      ctx.s.iniciada = true;
      primeiraMensagem(ctx, analise);
      return;
    }
    if (ctx.s.relay && !["cancelar", "trocar_profissional", "alterar", "status", "como_funciona", "preco", "mais_barato", "novo_pedido", "humano", "nao_atendido"].includes(intencao)) {
      repassarResposta(ctx, texto);
      return;
    }
    if (ctx.s.confirmacao && (intencao === "sim" || intencao === "nao")) {
      resolverConfirmacaoPorTexto(ctx, intencao === "sim");
      return;
    }
    if (tratarIntencaoGlobal(ctx, analise)) return;
    porEstado(ctx, analise);
  }

  function primeiraMensagem(ctx, analise) {
    const intencao = analise.intencao.nome;
    if (["saudacao", "agradecimento", "despedida", "desconhecido", "sim", "nao", "nao_sei", "seguro", "pular_foto", "escolha", "status"].includes(intencao)
      && !nlu.temDados(analise.campos)) {
      abertura(ctx);
      return;
    }
    if (tratarIntencaoGlobal(ctx, analise)) return;
    const pedido = novoPedido(ctx);
    receberProblema(ctx, pedido, analise, true);
  }

  function tratarIntencaoGlobal(ctx, analise) {
    const intencao = analise.intencao.nome;
    switch (intencao) {
      case "cancelar":
        intencaoCancelar(ctx);
        return true;
      case "trocar_profissional":
        intencaoTrocar(ctx);
        return true;
      case "alterar":
        intencaoAlterar(ctx, analise);
        return true;
      case "status":
        ze(ctx, fraseStatus(ctx));
        return true;
      case "como_funciona":
        ze(ctx, "Você me conta o que precisa.");
        ze(ctx, "Eu indico até 3 profissionais disponíveis na sua região e horário.");
        ze(ctx, "Você escolhe, o profissional aceita e você confirma. Fazer o pedido não tem custo.");
        retomar(ctx);
        return true;
      case "preco":
        intencaoPreco(ctx);
        return true;
      case "mais_barato":
        intencaoMaisBarato(ctx);
        return true;
      case "novo_pedido":
        intencaoNovo(ctx, analise);
        return true;
      case "humano":
        ze(ctx, "Nesta demonstração não tenho atendente. Posso continuar te ajudando por aqui.");
        return true;
      case "nao_atendido":
        ze(ctx, "Por enquanto eu atendo só hidráulica, eletricidade e pequenos reparos. Quer pedir algum desses?");
        return true;
      case "saudacao": {
        const pedido = atual(ctx);
        if (pedido && pedido.estado === "draft" && pedidoComDados(pedido)) {
          ze(ctx, "Oi! Vamos continuar.");
          retomar(ctx, true);
        } else if (pedido && model.ativoOuReservado(pedido) && pedido.estado !== "draft") {
          ze(ctx, `Oi! ${fraseStatus(ctx)}`);
        } else {
          ze(ctx, "Oi! Me conta o que está acontecendo aí.");
        }
        return true;
      }
      case "agradecimento":
        ze(ctx, "De nada! Se precisar, é só chamar.");
        return true;
      case "despedida":
        ze(ctx, "Até logo! Se precisar, é só chamar.");
        return true;
      default:
        return false;
    }
  }

  // Volta à pergunta pendente depois de uma intenção global.
  function retomar(ctx, repetir = false) {
    const pedido = atual(ctx);
    if (!pedido || !pedidoComDados(pedido) || !model.ativoOuReservado(pedido)) {
      if (!pedido || !model.emAndamento(pedido)) {
        ze(ctx, "Me conta o que está acontecendo aí.");
        return;
      }
      ze(ctx, "Me conta o que está acontecendo aí.");
      return;
    }
    if (pedido.estado === "draft") {
      const etapa = fluxo(ctx, pedido).etapa;
      if (["opcoes", "sem_opcoes"].includes(etapa)) {
        if (fluxo(ctx, pedido).opcoes.length) listaEscolher(ctx, pedido, fluxo(ctx, pedido).opcoes);
        else ze(ctx, REFORMULACOES.sem_opcoes);
        return;
      }
      perguntar(ctx, pedido, etapa);
      return;
    }
    if (repetir) return;
    ze(ctx, fraseStatus(ctx));
  }

  function porEstado(ctx, analise) {
    const intencao = analise.intencao.nome;
    let pedido = atual(ctx);
    if (!pedido || !model.ativoOuReservado(pedido)) {
      if (pedido && pedido.estado === "completed" && fluxo(ctx, pedido).avaliando) {
        if (avaliarPorTexto(ctx, pedido, analise)) return;
      }
      if (pedido && pedido.estado === "completed" && fluxo(ctx, pedido).etapa === "pos_servico") {
        if (/\b(deu certo|tudo certo|deu tudo certo|ficou bom|ficou otimo|sim)\b/.test(analise.corrigido)) {
          comandoCliente(ctx, { tipo: "deu_certo" });
          return;
        }
        if (/\b(problema|nao deu|deu errado|ruim|nao ficou)\b/.test(analise.corrigido)) {
          comandoCliente(ctx, { tipo: "tive_problema" });
          return;
        }
      }
      if (nlu.aceitaComoProblema(analise) && (analise.campos.servicoTermo || nlu.temDados(analise.campos))) {
        pedido = novoPedido(ctx);
        receberProblema(ctx, pedido, analise, false);
        return;
      }
      naoEntendido(ctx);
      return;
    }
    const estado = fluxo(ctx, pedido);
    if (pedido.estado === "draft" && !pedidoComDados(pedido)) {
      receberOuNaoEntender(ctx, pedido, analise);
      return;
    }
    if (estado.aguardandoAlteracao && nlu.temDados(analise.campos)) {
      estado.aguardandoAlteracao = false;
      alterarPedido(ctx, pedido, analise.campos);
      return;
    }
    switch (pedido.estado) {
      case "draft":
        etapaDraft(ctx, pedido, analise);
        return;
      case "selected":
        if (intencao === "sim") enviar(ctx, pedido);
        else if (intencao === "nao" || /\bver outr/.test(analise.corrigido)) verOutras(ctx, pedido);
        else if (intencao === "escolha" && analise.campos.escolha) {
          const voltou = model.verOutras(pedido);
          salvar(ctx, voltou);
          if (!escolherPorTexto(ctx, voltou, analise.campos.escolha)) {
            salvar(ctx, pedido);
            naoEntendido(ctx);
          }
        } else if (nlu.temDados(analise.campos) && temCampoMaterial(analise.campos)) alterarPedido(ctx, pedido, analise.campos);
        else naoEntendido(ctx);
        return;
      case "pending": {
        if (nlu.temDados(analise.campos) && temCampoMaterial(analise.campos) && analise.campos.correcao) {
          alterarPedido(ctx, pedido, analise.campos);
          return;
        }
        const item = pessoa(ctx, pedido.profissionalId);
        ze(ctx, `Ainda estou esperando a resposta ${item.genero === "f" ? "da" : "do"} ${nome(item)}. Te aviso aqui assim que ${ela(item)} responder.`);
        return;
      }
      case "countered":
        if (intencao === "sim") aceitarProposta(ctx, pedido);
        else if (intencao === "nao" || /\bver outr/.test(analise.corrigido)) verOutras(ctx, pedido);
        else if (nlu.temDados(analise.campos) && temCampoMaterial(analise.campos)) alterarPedido(ctx, pedido, analise.campos);
        else naoEntendido(ctx);
        return;
      case "accepted":
        if (intencao === "sim") confirmar(ctx, pedido);
        else if (intencao === "nao") {
          zeBotoes(ctx, "Sem problema. Se quiser, pode trocar de profissional ou cancelar.", [
            { titulo: "Trocar profissional", comando: { tipo: "trocar" } },
            { titulo: "Cancelar", comando: { tipo: "cancelar" } },
          ], vinculoPedido(pedido, ["accepted"]));
        } else if (nlu.temDados(analise.campos) && temCampoMaterial(analise.campos)) alterarPedido(ctx, pedido, analise.campos);
        else naoEntendido(ctx);
        return;
      case "declined":
        if (intencao === "escolha" && analise.campos.escolha && escolherPorTexto(ctx, pedido, analise.campos.escolha)) return;
        if (nlu.temDados(analise.campos) && temCampoMaterial(analise.campos)) alterarPedido(ctx, pedido, analise.campos);
        else naoEntendido(ctx);
        return;
      case "reserved":
        if (nlu.temDados(analise.campos) && temCampoMaterial(analise.campos)) {
          alterarPedido(ctx, pedido, analise.campos);
          return;
        }
        if (nlu.aceitaComoProblema(analise) && analise.campos.categoria && analise.campos.problemaId) {
          intencaoNovo(ctx, analise);
          return;
        }
        ze(ctx, `${fraseStatus(ctx)} Se precisar remarcar ou cancelar, é só me escrever aqui.`);
        return;
      default:
        naoEntendido(ctx);
    }
  }

  function temCampoMaterial(campos) {
    return Boolean(campos.regiao || campos.categoria || campos.urgencia || Object.keys(campos.preferencia || {}).length);
  }

  function receberOuNaoEntender(ctx, pedido, analise) {
    if (nlu.aceitaComoProblema(analise) || analise.campos.categoria || analise.campos.ambiguo) {
      receberProblema(ctx, pedido, analise, false);
      return;
    }
    if (nlu.temDados(analise.campos)) {
      salvar(ctx, model.alterar(pedido, patchDeCampos(pedido, analise.campos)).pedido);
      ze(ctx, "Anotado. E qual é o problema? Me conta o que está acontecendo.");
      return;
    }
    naoEntendido(ctx);
  }

  function etapaDraft(ctx, pedido, analise) {
    const estado = fluxo(ctx, pedido);
    const etapa = estado.etapa;
    const intencao = analise.intencao.nome;
    const { campos } = analise;

    if (etapa === "opcoes" || etapa === "sem_opcoes") {
      if (intencao === "escolha" && campos.escolha && escolherPorTexto(ctx, pedido, campos.escolha)) return;
      if (campos.escolha && campos.escolha.ids && escolherPorTexto(ctx, pedido, campos.escolha)) return;
      if (temCampoMaterial(campos)) {
        alterarPedido(ctx, pedido, campos);
        return;
      }
      if (intencao === "sim" && estado.opcoes.length) {
        listaEscolher(ctx, pedido, estado.opcoes);
        return;
      }
      naoEntendido(ctx);
      return;
    }

    if (etapa === "resumo") {
      if (intencao === "sim" || /\b(buscar|procurar|pode buscar)\b/.test(analise.corrigido)) {
        buscar(ctx, pedido);
        return;
      }
      if (intencao === "nao") {
        comandoCliente(ctx, { tipo: "corrigir" });
        return;
      }
      if (nlu.temDados(campos)) {
        alterarPedido(ctx, pedido, campos);
        return;
      }
      naoEntendido(ctx);
      return;
    }

    coletar(ctx, pedido, analise, etapa);
  }

  function coletar(ctx, pedido, analise, etapa) {
    const estado = fluxo(ctx, pedido);
    const { campos } = analise;
    const intencao = analise.intencao.nome;
    const texto = analise.corrigido;
    const correcao = campos.correcao || intencao === "alterar";
    let sobrescrever = [];
    let respondeu = false;

    switch (etapa) {
      case "problema":
        if (nlu.aceitaComoProblema(analise) || campos.categoria || campos.ambiguo) {
          receberProblema(ctx, pedido, analise, false);
          return;
        }
        break;
      case "categoria": {
        const escolha = campos.categoria || (/\bhidraul/.test(texto) ? "hidraulica" : /\beletric/.test(texto) ? "eletricidade" : /\b(reparo|reparos)\b/.test(texto) ? "reparos" : null);
        if (escolha) {
          salvar(ctx, model.alterar(pedido, { categoria: escolha, tipo: pedido.tipo || "reparo" }).pedido);
          anunciarEntendi(ctx, pedidoPorId(ctx, pedido.id), false);
          respondeu = true;
        }
        break;
      }
      case "ambiguo": {
        const problema = nlu.extrairProblema(`chuveiro ${texto}`);
        if (problema.problemaId) {
          comandoCliente(ctx, { tipo: "ambiguo", problemaId: problema.problemaId });
          return;
        }
        break;
      }
      case "contexto": {
        const resposta = contextoDoTexto(ctx, pedido.categoria, texto) || (intencao === "nao_sei" ? ctx.catalogo.contexto[pedido.categoria].respostas[2] : null)
          || respostaContextoLivre(ctx, pedido.categoria, texto, intencao);
        if (resposta) {
          comandoCliente(ctx, { tipo: "contexto", resposta: resposta.id }, true);
          aplicarExtras(ctx, pedido.id, campos, correcao, []);
          avancar(ctx, pedidoPorId(ctx, pedido.id));
          return;
        }
        if (!nlu.temDados(campos) && analise.palavras >= 2) {
          salvar(ctx, model.alterar(pedido, { contexto: analise.original.trim().slice(0, 200) }).pedido);
          respondeu = true;
        } else if (nlu.temDados(campos)) {
          respondeu = true;
        }
        break;
      }
      case "sinal":
        if (intencao === "sim" || campos.urgencia === "urgente") {
          comandoCliente(ctx, { tipo: "urgencia", urgente: true }, true);
          return;
        }
        if (intencao === "nao" || campos.urgencia === "normal" || Object.keys(campos.preferencia).length) {
          salvar(ctx, model.alterar(pedido, { urgencia: "normal" }).pedido);
          respondeu = true;
        }
        break;
      case "quando":
        if (campos.urgencia === "urgente") {
          comandoCliente(ctx, { tipo: "urgencia", urgente: true }, true);
          aplicarExtras(ctx, pedido.id, campos, correcao, []);
          return;
        }
        if (Object.keys(campos.preferencia).length || campos.urgencia === "normal" || /\b(escolher dia|qualquer|tanto faz|nao tenho preferencia|sem preferencia|agendar)\b/.test(texto)) {
          salvar(ctx, model.alterar(pedido, { urgencia: "normal" }).pedido);
          sobrescrever = ["dia", "periodo", "horario", "depoisDe", "antesDe"];
          respondeu = true;
        }
        break;
      case "regiao":
        if (campos.regiao) {
          sobrescrever = ["regiao"];
          respondeu = true;
        } else if (!nlu.temDados(campos) && intencao !== "nao_sei") {
          zeLista(ctx, "Nesta demonstração eu atendo quatro regiões de exemplo. Qual delas fica mais perto de você?", "Ver regiões", regioesLista(ctx), vinculoPedido(pedido, ["draft"], { etapa: "regiao" }));
          return;
        }
        break;
      case "dia":
        if (campos.preferencia.dia) {
          sobrescrever = ["dia", "periodo", "horario", "depoisDe", "antesDe"].filter((campo) => campos.preferencia[campo]);
          respondeu = true;
        }
        break;
      case "periodo":
        if (campos.preferencia.periodo || campos.preferencia.horario || campos.preferencia.depoisDe || campos.preferencia.antesDe) {
          sobrescrever = ["periodo", "horario", "depoisDe", "antesDe"];
          respondeu = true;
        } else if (/\b(qualquer|tanto faz|qualquer um|os dois|qualquer periodo|qualquer horario)\b/.test(texto)) {
          estado.periodoLivre = true;
          respondeu = true;
        }
        break;
      case "foto":
        if (intencao === "pular_foto" || intencao === "nao" || /\b(nao tenho|sem foto|seguir)\b/.test(texto)) {
          respondeu = true;
        }
        break;
      default:
        break;
    }

    const extras = aplicarExtras(ctx, pedido.id, campos, correcao, sobrescrever);
    if (!respondeu && !extras) {
      naoEntendido(ctx);
      return;
    }
    ctx.s.naoEntendidos = 0;
    avancar(ctx, pedidoPorId(ctx, pedido.id));
  }

  function respostaContextoLivre(ctx, categoria, texto, intencao) {
    const respostas = ctx.catalogo.contexto[categoria].respostas;
    if (categoria === "eletricidade") {
      if (/\b(so|um|nesse|neste|esse|este|apenas|somente)\b/.test(texto)) return respostas[0];
      if (/\b(varios|vario|outros|outras|mais lugares|casa toda|todos|todas|tudo)\b/.test(texto)) return respostas[1];
    }
    if (categoria === "reparos") {
      if (/\b(nao tenho|ainda nao|preciso comprar)\b/.test(texto) || intencao === "nao") return respostas[1];
      if (/\b(ja tenho|tenho|comprei|sim)\b/.test(texto) || intencao === "sim") return respostas[0];
    }
    if (categoria === "hidraulica" && /\b(pinga|gota|gotinha)\b/.test(texto)) return respostas[0];
    return null;
  }

  // Aplica os campos extras de uma mensagem. Devolve true se algo mudou.
  function aplicarExtras(ctx, pedidoId, campos, correcao, sobrescrever) {
    const pedido = pedidoPorId(ctx, pedidoId);
    const patch = patchDeCampos(pedido, campos, { correcao, sobrescrever });
    if (!Object.keys(patch).length) return false;
    const resultado = model.alterar(pedido, patch);
    if (resultado.efeito === "sem_mudanca") return false;
    salvar(ctx, resultado.pedido);
    if (campos.sinal) fluxo(ctx, pedido).sinal = true;
    if (resultado.pedido.urgencia === "urgente" && pedido.urgencia !== "urgente") ze(ctx, "Vou procurar o horário mais cedo possível.");
    return true;
  }

  // ---------- Alterações (5.5) ----------

  function intencaoAlterar(ctx, analise) {
    const pedido = atual(ctx);
    if (!pedido || (!pedidoComDados(pedido) && pedido.estado === "draft")) {
      if (nlu.temDados(analise.campos)) {
        const novo = pedido || novoPedido(ctx);
        receberProblema(ctx, novo, analise, false);
        return;
      }
      ze(ctx, "Você ainda não tem nenhum pedido. Me conta o que está acontecendo aí.");
      return;
    }
    if (model.FINAIS.includes(pedido.estado)) {
      zeBotoes(ctx, `${pedido.estado === "completed" ? "Esse pedido já foi concluído" : "Esse pedido foi cancelado"} e não dá para mudar. Quer abrir um novo pedido?`, [
        { titulo: "Abrir novo pedido", comando: { tipo: "novo_depois" } },
        { titulo: "Agora não", comando: { tipo: "agora_nao" } },
      ], null);
      return;
    }
    if (!temCampoMaterial(analise.campos)) {
      if (pedido.estado === "draft" && fluxo(ctx, pedido).etapa !== "resumo" && !["opcoes", "sem_opcoes"].includes(fluxo(ctx, pedido).etapa)) {
        fluxo(ctx, pedido).aguardandoAlteracao = true;
        ze(ctx, "O que você quer mudar? Pode escrever, por exemplo: sexta de manhã ou muda pra Zona Norte.");
        return;
      }
      if (pedido.estado === "draft") {
        comandoCliente(ctx, { tipo: "corrigir" });
        return;
      }
      fluxo(ctx, pedido).aguardandoAlteracao = true;
      ze(ctx, "Para quando você quer mudar? Pode escrever, por exemplo: sexta de manhã.");
      return;
    }
    if (pedido.estado === "draft" && !["resumo", "opcoes", "sem_opcoes"].includes(fluxo(ctx, pedido).etapa)) {
      const mudou = aplicarExtras(ctx, pedido.id, analise.campos, true, []);
      if (mudou) ze(ctx, descreverMudanca(ctx, pedido, pedidoPorId(ctx, pedido.id), model.camposAlterados(pedido, pedidoPorId(ctx, pedido.id)).materiais));
      avancar(ctx, pedidoPorId(ctx, pedido.id));
      return;
    }
    alterarPedido(ctx, pedido, analise.campos);
  }

  function alterarPedido(ctx, pedido, campos) {
    const patch = patchDeCampos(pedido, campos, { correcao: true });
    if (!Object.keys(patch).length) {
      ze(ctx, "Isso já está assim no pedido.");
      return;
    }
    const resultado = model.alterar(pedido, patch);
    const item = pessoa(ctx, pedido.profissionalId);
    switch (resultado.efeito) {
      case "sem_mudanca":
        ze(ctx, "Isso já está assim no pedido.");
        return;
      case "bloqueado":
        intencaoAlterar(ctx, { campos: {} });
        return;
      case "nao_material":
        salvar(ctx, resultado.pedido);
        ze(ctx, "Certo, atualizei o pedido.");
        return;
      case "atualizado": {
        salvar(ctx, resultado.pedido);
        ze(ctx, descreverMudanca(ctx, pedido, resultado.pedido, resultado.campos));
        const etapa = fluxo(ctx, pedido).etapa;
        if (["opcoes", "sem_opcoes"].includes(etapa)) buscar(ctx, resultado.pedido);
        else if (etapa === "resumo") {
          const proxima = proximaEtapa(ctx, resultado.pedido);
          perguntar(ctx, resultado.pedido, proxima);
        } else avancar(ctx, resultado.pedido);
        return;
      }
      case "desfez_escolha":
        salvar(ctx, resultado.pedido);
        ze(ctx, `${descreverMudanca(ctx, pedido, resultado.pedido, resultado.campos)} Vou buscar de novo.`);
        buscar(ctx, resultado.pedido);
        return;
      case "invalidou":
        salvar(ctx, resultado.pedido);
        ze(ctx, `Como você mudou ${nomeCampos(resultado.campos)}, o pedido anterior ${paraONome(item)} foi cancelado. Vou buscar de novo.`);
        proMsg(ctx, item.id, "O cliente alterou o pedido e esta solicitação foi cancelada.");
        buscar(ctx, resultado.pedido, { preferir: item.id });
        return;
      case "requer_confirmacao": {
        const token = novoToken(ctx);
        ctx.s.confirmacao = { tipo: "alterar", token, pedidoId: pedido.id, versao: pedido.versao, patch, campos: resultado.campos };
        zeBotoes(ctx, `Mudar isso cancela a confirmação atual com ${oNome(item)} e preciso pedir de novo. Quer continuar?`, [
          { titulo: "Sim, mudar", comando: { tipo: "confirmacao", aceitar: true } },
          { titulo: "Manter como está", comando: { tipo: "confirmacao", aceitar: false } },
        ], vinculoPedido(pedido, ["reserved"], { confirmacao: token }));
        return;
      }
      default:
        ze(ctx, fraseStatus(ctx));
    }
  }

  function aplicarAlteracaoReservada(ctx, confirmacao) {
    const pedido = pedidoPorId(ctx, confirmacao.pedidoId);
    const item = pessoa(ctx, pedido.profissionalId);
    let vagaMesmo = null;
    if (model.soHorario(confirmacao.campos)) {
      vagaMesmo = agenda.vagaParaPreferencia(item, model.aplicarPatch(pedido, confirmacao.patch), contextoAgenda(ctx));
    }
    const resultado = model.alterarReservado(pedido, confirmacao.patch, vagaMesmo);
    if (resultado.efeito === "sem_mudanca") {
      ze(ctx, fraseStatus(ctx));
      return;
    }
    salvar(ctx, resultado.pedido);
    if (resultado.efeito === "remarcacao") {
      ze(ctx, `Certo. Pedi ${paraONome(item)} remarcar para ${agenda.descreverVaga(resultado.pedido.vaga, ctx.agora)}. Te aviso aqui quando ${ela(item)} responder.`);
      proMsg(ctx, item.id, "O cliente pediu para remarcar o atendimento.");
      enviarTemplate(ctx, resultado.pedido, true);
      return;
    }
    ze(ctx, `Certo, cancelei a confirmação com ${oNome(item)}. Vou buscar de novo.`);
    proMsg(ctx, item.id, "O cliente alterou o pedido e o atendimento confirmado foi cancelado.");
    buscar(ctx, resultado.pedido, { preferir: item.id });
  }

  // ---------- Cancelar, trocar, preço, novo pedido ----------

  function intencaoCancelar(ctx) {
    const lista = ativos(ctx);
    if (!lista.length) {
      const pedido = atual(ctx);
      if (pedido && pedido.estado === "draft") salvar(ctx, model.cancelar(pedido));
      ze(ctx, "Tudo bem, cancelei. Se precisar, é só chamar.");
      return;
    }
    if (lista.length > 1) {
      zeLista(ctx, "Você tem mais de um pedido. Qual deles quer cancelar?", "Escolher pedido", [{
        titulo: "Seus pedidos",
        linhas: lista.map((pedido) => {
          const item = pessoa(ctx, pedido.profissionalId);
          const categoria = ctx.catalogo.categorias[pedido.categoria];
          const titulo = item ? `${categoria.nome}, ${nome(item)}` : categoria.nome;
          const estadoTexto = { reserved: "confirmado", pending: "aguardando resposta", accepted: "aceito", countered: "outro horário proposto", selected: "não enviado", declined: "não enviado", draft: "não enviado" }[pedido.estado];
          const quando = pedido.vaga ? `${clock.rotuloDia(pedido.vaga.dia, ctx.agora)} ${pedido.vaga.hora} · ` : "";
          return { titulo: titulo.slice(0, 24), descricao: `${quando}${estadoTexto}`, comando: { tipo: "cancelar_pedido", pedidoId: pedido.id, versao: pedido.versao } };
        }),
      }], null);
      return;
    }
    pedirCancelamento(ctx, lista[0]);
  }

  function pedirCancelamento(ctx, pedido) {
    if (enviadoAoProfissional(pedido)) {
      const token = novoToken(ctx);
      ctx.s.confirmacao = { tipo: "cancelar", token, pedidoId: pedido.id, versao: pedido.versao };
      const item = pessoa(ctx, pedido.profissionalId);
      const texto = pedido.estado === "reserved"
        ? `Quer mesmo cancelar o atendimento com ${oNome(item)}, ${agenda.descreverVaga(pedido.vaga, ctx.agora)}?`
        : `Quer mesmo cancelar o pedido enviado ${paraONome(item)}?`;
      zeBotoes(ctx, texto, [
        { titulo: "Sim, cancelar", comando: { tipo: "confirmacao", aceitar: true } },
        { titulo: "Não", comando: { tipo: "confirmacao", aceitar: false } },
      ], vinculoPedido(pedido, [pedido.estado], { confirmacao: token }));
      return;
    }
    executarCancelamento(ctx, pedido);
  }

  function executarCancelamento(ctx, pedido) {
    const cancelado = model.cancelar(pedido);
    if (cancelado === pedido) {
      ze(ctx, fraseStatus(ctx));
      return;
    }
    salvar(ctx, cancelado);
    const item = pessoa(ctx, pedido.profissionalId);
    if (item && enviadoAoProfissional(pedido)) {
      proMsg(ctx, item.id, pedido.estado === "reserved"
        ? `O cliente cancelou o atendimento de ${agenda.descreverVaga(pedido.vaga, ctx.agora)}.`
        : "O cliente cancelou o pedido.");
      ze(ctx, `Pronto, cancelei o pedido com ${oNome(item)}. Se precisar, é só chamar.`);
    } else {
      ze(ctx, "Tudo bem, cancelei. Se precisar, é só chamar.");
    }
    if (ctx.s.relay && ctx.s.relay.pedidoId === pedido.id) ctx.s.relay = null;
  }

  function intencaoTrocar(ctx) {
    const pedido = atual(ctx);
    if (!pedido || !pedido.profissionalId || model.FINAIS.includes(pedido.estado)) {
      if (pedido && pedido.estado === "draft" && fluxo(ctx, pedido).opcoes.length) {
        listaEscolher(ctx, pedido, fluxo(ctx, pedido).opcoes, "Você ainda não escolheu ninguém. Qual você prefere?");
        return;
      }
      ze(ctx, "Você ainda não escolheu um profissional.");
      retomar(ctx, true);
      return;
    }
    const item = pessoa(ctx, pedido.profissionalId);
    if (pedido.estado === "reserved") {
      const token = novoToken(ctx);
      ctx.s.confirmacao = { tipo: "trocar", token, pedidoId: pedido.id, versao: pedido.versao };
      zeBotoes(ctx, `Mudar isso cancela a confirmação atual com ${oNome(item)} e preciso pedir de novo. Quer continuar?`, [
        { titulo: "Sim, mudar", comando: { tipo: "confirmacao", aceitar: true } },
        { titulo: "Manter como está", comando: { tipo: "confirmacao", aceitar: false } },
      ], vinculoPedido(pedido, ["reserved"], { confirmacao: token }));
      return;
    }
    trocar(ctx, pedido);
  }

  function trocar(ctx, pedido, forcar = false) {
    const item = pessoa(ctx, pedido.profissionalId);
    const trocado = model.trocarProfissional(pedido, forcar);
    if (trocado === pedido) {
      ze(ctx, fraseStatus(ctx));
      return;
    }
    salvar(ctx, trocado);
    const estado = fluxo(ctx, trocado);
    if (!estado.excluir.includes(item.id)) estado.excluir.push(item.id);
    if (enviadoAoProfissional(pedido)) {
      proMsg(ctx, item.id, pedido.estado === "reserved"
        ? "O cliente escolheu outro profissional e o atendimento confirmado foi cancelado."
        : "O cliente escolheu outro profissional e esta solicitação foi cancelada.");
      ze(ctx, `Certo, cancelei a solicitação ${paraONome(item)}. Vou buscar outras opções.`);
    }
    buscar(ctx, trocado);
  }

  function intencaoPreco(ctx) {
    const pedido = atual(ctx);
    if (pedido && pedido.profissionalId && pedido.estimativa && !model.FINAIS.includes(pedido.estado)) {
      const item = pessoa(ctx, pedido.profissionalId);
      ze(ctx, `A estimativa de mão de obra ${item.genero === "f" ? "da" : "do"} ${nome(item)} é ${moeda(pedido.estimativa)} (ilustrativa). Materiais à parte. Fazer o pedido não tem custo.`);
      return;
    }
    if (pedido && pedido.estado === "draft" && fluxo(ctx, pedido).etapa === "opcoes" && fluxo(ctx, pedido).opcoes.length) {
      const precos = fluxo(ctx, pedido).opcoes.map((opcao) => opcao.estimativa);
      const menor = Math.min(...precos);
      const maior = Math.max(...precos);
      ze(ctx, `${menor === maior ? `A estimativa de mão de obra é ${moeda(menor)}` : `Nas opções, a estimativa de mão de obra vai de ${moeda(menor)} a ${moeda(maior)}`} (ilustrativa). Materiais à parte. Fazer o pedido não tem custo.`);
      return;
    }
    ze(ctx, "O valor é combinado com o profissional. Nas opções eu mostro uma estimativa de mão de obra de cada um.");
    retomar(ctx, true);
  }

  function intencaoMaisBarato(ctx) {
    const pedido = atual(ctx);
    const etapa = pedido && pedido.estado === "draft" ? fluxo(ctx, pedido).etapa : null;
    if (pedido && (etapa === "opcoes" || pedido.estado === "declined" || pedido.estado === "selected")) {
      let base = pedido;
      if (pedido.estado === "selected") {
        base = model.verOutras(pedido);
        salvar(ctx, base);
      }
      buscar(ctx, base, { ordem: "preco", reordenado: true });
      return;
    }
    intencaoPreco(ctx);
  }

  function intencaoNovo(ctx, analise) {
    const pedido = atual(ctx);
    if (pedido && model.emAndamento(pedido) && pedidoComDados(pedido)) {
      const token = novoToken(ctx);
      ctx.s.confirmacao = { tipo: "novo", token, pedidoId: pedido.id, versao: pedido.versao, texto: analise.original };
      zeBotoes(ctx, "É um pedido novo ou quer mudar o atual?", [
        { titulo: "Pedido novo", comando: { tipo: "confirmacao", aceitar: true } },
        { titulo: "Mudar o atual", comando: { tipo: "confirmacao", aceitar: false } },
      ], vinculoPedido(pedido, [pedido.estado], { confirmacao: token }));
      return;
    }
    abrirNovo(ctx, analise.original, pedido && pedido.estado === "reserved" ? pedido : null);
  }

  function abrirNovo(ctx, texto, reservado, cancelouAnterior = false) {
    const novo = novoPedido(ctx);
    if (cancelouAnterior) {
      ze(ctx, "Certo, cancelei o pedido anterior e vamos começar um novo.");
    } else if (reservado) {
      const item = pessoa(ctx, reservado.profissionalId);
      ze(ctx, `Certo, vamos abrir outro pedido. O atendimento com ${oNome(item)} continua confirmado.`);
    } else {
      ze(ctx, "Certo, vamos abrir um pedido novo.");
    }
    if (texto) {
      const analise = nlu.analisar(texto, { agora: ctx.agora, config: ctx.config, etapa: "problema" });
      if (analise.campos.categoria || analise.campos.ambiguo || analise.campos.problemaId) {
        receberProblema(ctx, novo, analise, false);
        return;
      }
    }
    perguntar(ctx, novo, "problema");
  }

  function resolverConfirmacaoPorTexto(ctx, aceitar) {
    comandoCliente(ctx, { tipo: "confirmacao", aceitar });
  }

  function resolverConfirmacao(ctx, aceitar) {
    const confirmacao = ctx.s.confirmacao;
    ctx.s.confirmacao = null;
    if (!confirmacao) {
      ze(ctx, fraseStatus(ctx));
      return;
    }
    const pedido = pedidoPorId(ctx, confirmacao.pedidoId);
    if (!pedido || pedido.versao !== confirmacao.versao) {
      ze(ctx, `${VENCIDA} ${fraseStatus(ctx)}`);
      return;
    }
    switch (confirmacao.tipo) {
      case "cancelar":
        if (aceitar) executarCancelamento(ctx, pedido);
        else ze(ctx, `Tudo certo, mantive o pedido. ${fraseStatus(ctx)}`);
        return;
      case "alterar":
        if (aceitar) aplicarAlteracaoReservada(ctx, confirmacao);
        else ze(ctx, `Tudo bem, mantive como está. ${fraseStatus(ctx)}`);
        return;
      case "trocar":
        if (aceitar) trocar(ctx, pedido, true);
        else ze(ctx, `Tudo bem, mantive como está. ${fraseStatus(ctx)}`);
        return;
      case "novo":
        if (aceitar) {
          if (model.emAndamento(pedido)) {
            const item = pessoa(ctx, pedido.profissionalId);
            const cancelado = model.cancelar(pedido);
            salvar(ctx, cancelado);
            if (item && enviadoAoProfissional(pedido)) proMsg(ctx, item.id, "O cliente cancelou o pedido.");
          }
          abrirNovo(ctx, confirmacao.texto, null, true);
        } else if (pedido.estado === "draft") {
          comandoCliente(ctx, { tipo: "corrigir" });
        } else {
          fluxo(ctx, pedido).aguardandoAlteracao = true;
          ze(ctx, "O que você quer mudar? Pode escrever, por exemplo: sexta de manhã ou muda pra Zona Norte.");
        }
        return;
      default:
        ze(ctx, fraseStatus(ctx));
    }
  }

  // ---------- Relay de perguntas do profissional ----------

  function repassarResposta(ctx, texto) {
    const relay = ctx.s.relay;
    ctx.s.relay = null;
    const item = pessoa(ctx, relay.profissionalId);
    ze(ctx, `Passei sua resposta ${paraONome(item)}.`);
    proMsg(ctx, item.id, `O cliente respondeu: ${texto}`);
  }

  // ---------- Comandos (botões e listas) ----------

  function avaliarPorTexto(ctx, pedido, analise) {
    const texto = analise.corrigido;
    const mapa = { excelente: 5, otimo: 5, bom: 4, regular: 3, ruim: 2, "muito ruim": 1, pessimo: 1 };
    let nota = null;
    const numero = /\b([1-5])\b/.exec(texto);
    if (numero) nota = Number(numero[1]);
    else if (/\bmuito ruim\b/.test(texto)) nota = 1;
    else for (const [palavra, valor] of Object.entries(mapa)) if (new RegExp(`\\b${palavra}\\b`).test(texto)) nota = valor;
    if (!nota) return false;
    comandoCliente(ctx, { tipo: "avaliar", nota });
    return true;
  }

  const NOMES_NOTA = { 5: "Excelente", 4: "Bom", 3: "Regular", 2: "Ruim", 1: "Muito ruim" };

  function comandoCliente(ctx, comando, silencioso = false) {
    const pedido = atual(ctx);
    const bloqueados = ["buscar", "escolher", "enviar", "confirmar", "aceitar_proposta", "alternativa", "dia", "periodo"];
    if (ctx.s.emergencia && bloqueados.includes(comando.tipo)) {
      lembrarEmergencia(ctx);
      return;
    }
    switch (comando.tipo) {
      case "servico": {
        let alvo = pedido;
        if (!alvo || !model.emAndamento(alvo) || pedidoComDados(alvo)) {
          if (alvo && model.emAndamento(alvo) && pedidoComDados(alvo)) {
            ze(ctx, VENCIDA);
            return;
          }
          alvo = novoPedido(ctx);
        }
        const problema = ctx.catalogo.problema(comando.problemaId);
        salvar(ctx, model.alterar(alvo, { categoria: problema.categoria, problemaId: problema.id, problema: problema.titulo, tipo: problema.tipo }).pedido);
        ctx.s.iniciada = true;
        anunciarEntendi(ctx, pedidoPorId(ctx, alvo.id), false);
        avancar(ctx, pedidoPorId(ctx, alvo.id));
        return;
      }
      case "categoria":
        salvar(ctx, model.alterar(pedido, { categoria: comando.categoria, tipo: pedido.tipo || "reparo" }).pedido);
        anunciarEntendi(ctx, pedidoPorId(ctx, pedido.id), false);
        avancar(ctx, pedido);
        return;
      case "ambiguo": {
        const problema = ctx.catalogo.problema(comando.problemaId);
        salvar(ctx, model.alterar(pedido, { categoria: problema.categoria, problemaId: problema.id, tipo: pedido.tipo || problema.tipo }).pedido);
        fluxo(ctx, pedido).ambiguo = false;
        anunciarEntendi(ctx, pedidoPorId(ctx, pedido.id), false);
        avancar(ctx, pedido);
        return;
      }
      case "contexto": {
        const resposta = ctx.catalogo.contexto[pedido.categoria].respostas.find((item) => item.id === comando.resposta);
        salvar(ctx, model.alterar(pedido, { contexto: resposta.texto }).pedido);
        const estado = fluxo(ctx, pedido);
        estado.contextoPerguntado = true;
        if (resposta.sinal) estado.sinal = true;
        if (!silencioso) avancar(ctx, pedido);
        return;
      }
      case "urgencia": {
        const urgente = comando.urgente;
        const resultado = model.alterar(pedido, { urgencia: urgente ? "urgente" : "normal" });
        salvar(ctx, resultado.pedido);
        if (urgente) ze(ctx, "Vou procurar o horário mais cedo possível.");
        avancar(ctx, pedido);
        return;
      }
      case "regiao":
        salvar(ctx, model.alterar(pedido, { regiao: comando.regiao }).pedido);
        if (fluxo(ctx, pedido).etapa !== "regiao" && pedido.estado === "draft") {
          ze(ctx, descreverMudanca(ctx, pedido, pedidoPorId(ctx, pedido.id), ["regiao"]));
        }
        avancarOuResumo(ctx, pedido);
        return;
      case "dia": {
        const pref = { dia: comando.dia };
        salvar(ctx, model.alterar(pedido, { preferencia: pref, urgencia: pedido.urgencia === "urgente" ? "normal" : (pedido.urgencia || "normal") }).pedido);
        avancarOuResumo(ctx, pedido);
        return;
      }
      case "periodo":
        salvar(ctx, model.alterar(pedido, { preferencia: { periodo: comando.periodo, horario: null, depoisDe: null, antesDe: null } }).pedido);
        avancarOuResumo(ctx, pedido);
        return;
      case "pular_foto":
        fluxo(ctx, pedido).fotoPerguntada = true;
        avancar(ctx, pedido);
        return;
      case "buscar":
        buscar(ctx, pedido);
        return;
      case "corrigir":
        fluxo(ctx, pedido).etapa = "corrigir";
        zeLista(ctx, "O que você quer corrigir?", "Corrigir", [{
          titulo: "Campos do pedido",
          linhas: [
            { titulo: "Serviço", descricao: servicoTexto(ctx, pedido).slice(0, 72), comando: { tipo: "corrigir_campo", campo: "problema" } },
            { titulo: "Urgência", descricao: pedido.urgencia === "urgente" ? "O quanto antes" : "Com dia marcado", comando: { tipo: "corrigir_campo", campo: "quando" } },
            { titulo: "Região", descricao: pedido.regiao ? regiaoDe(ctx, pedido.regiao).nome : "Não informada", comando: { tipo: "corrigir_campo", campo: "regiao" } },
            { titulo: "Dia", descricao: pedido.preferencia.dia ? clock.rotuloDia(pedido.preferencia.dia, ctx.agora) : "Não informado", comando: { tipo: "corrigir_campo", campo: "dia" } },
            { titulo: "Período", descricao: pedido.preferencia.periodo ? ctx.config.PERIODOS[pedido.preferencia.periodo]?.nome || "Noite" : "Não informado", comando: { tipo: "corrigir_campo", campo: "periodo" } },
            { titulo: "Fotos", descricao: pedido.fotos.length ? `${pedido.fotos.length} foto(s)` : "Nenhuma", comando: { tipo: "corrigir_campo", campo: "foto" } },
          ],
        }], vinculoPedido(pedido, ["draft"], { etapa: "corrigir" }));
        return;
      case "corrigir_campo": {
        const campo = comando.campo;
        if (campo === "problema") {
          salvar(ctx, model.alterar(pedido, { problema: "" }).pedido);
          fluxo(ctx, pedido).contextoPerguntado = true;
        }
        if (campo === "dia" && pedido.urgencia === "urgente") salvar(ctx, model.alterar(pedido, { urgencia: "normal" }).pedido);
        perguntar(ctx, pedidoPorId(ctx, pedido.id), campo);
        return;
      }
      case "alternativa": {
        const resultado = model.alterar(pedido, { preferencia: { dia: comando.dia, periodo: comando.periodo, horario: null, depoisDe: null, antesDe: null }, urgencia: "normal" });
        let atualizado = resultado.pedido;
        if (atualizado.estado === "declined") atualizado = model.verOutras(atualizado);
        salvar(ctx, atualizado);
        buscar(ctx, atualizado);
        return;
      }
      case "escolher": {
        let base = pedido;
        if (pedido.estado === "selected") {
          base = model.verOutras(pedido);
          salvar(ctx, base);
        }
        escolher(ctx, base, comando);
        return;
      }
      case "enviar":
        enviar(ctx, pedido);
        return;
      case "ver_outras":
        verOutras(ctx, pedido);
        return;
      case "confirmar":
        confirmar(ctx, pedido);
        return;
      case "aceitar_proposta":
        aceitarProposta(ctx, pedido);
        return;
      case "trocar":
        intencaoTrocar(ctx);
        return;
      case "cancelar":
        pedirCancelamento(ctx, pedido);
        return;
      case "cancelar_pedido": {
        const alvo = pedidoPorId(ctx, comando.pedidoId);
        if (!alvo || alvo.versao !== comando.versao || !model.ativoOuReservado(alvo)) {
          ze(ctx, `${VENCIDA} ${fraseStatus(ctx)}`);
          return;
        }
        pedirCancelamento(ctx, alvo);
        return;
      }
      case "confirmacao":
        resolverConfirmacao(ctx, comando.aceitar);
        return;
      case "deu_certo":
        fluxo(ctx, pedido).avaliando = true;
        zeLista(ctx, `Que bom! Como você avalia o atendimento ${pessoa(ctx, pedido.profissionalId).genero === "f" ? "da" : "do"} ${nome(pessoa(ctx, pedido.profissionalId))}?`, "Avaliar", [{
          titulo: "Sua nota",
          linhas: [5, 4, 3, 2, 1].map((nota) => ({ titulo: `${nota} ${NOMES_NOTA[nota]}`, descricao: "⭐".repeat(nota), comando: { tipo: "avaliar", nota } })),
        }], vinculoPedido(pedido, ["completed"]));
        return;
      case "tive_problema":
        ctx.s.aguardandoRelato = pedido.id;
        ze(ctx, "Sinto muito. Me conta o que aconteceu que eu passo para a equipe (simulado).");
        return;
      case "avaliar": {
        const avaliado = model.avaliar(pedido, comando.nota);
        if (avaliado === pedido) {
          ze(ctx, "Você já avaliou este atendimento. Obrigado!");
          return;
        }
        salvar(ctx, avaliado);
        fluxo(ctx, pedido).avaliando = false;
        ze(ctx, "Obrigado! Quando precisar de outro serviço, é só mandar mensagem.");
        proMsg(ctx, pedido.profissionalId, `O cliente avaliou o atendimento: ${comando.nota} ${NOMES_NOTA[comando.nota]}.`);
        return;
      }
      case "seguro":
        liberarEmergencia(ctx);
        return;
      case "novo_depois":
        abrirNovo(ctx, "", null);
        return;
      case "agora_nao":
        ze(ctx, "Tudo bem. Se precisar, é só chamar.");
        return;
      case "abrir_localizacao":
        return;
      default:
        ze(ctx, fraseStatus(ctx));
    }
  }

  function avancarOuResumo(ctx, pedido) {
    const atualizado = pedidoPorId(ctx, pedido.id);
    const etapa = fluxo(ctx, atualizado).etapa;
    if (["opcoes", "sem_opcoes"].includes(etapa)) {
      buscar(ctx, atualizado);
      return;
    }
    avancar(ctx, atualizado);
  }

  // ---------- Validação de ações ----------

  function acaoValida(sessao, mensagem) {
    const vinculo = mensagem.vinculo;
    if (!vinculo) return true;
    if (vinculo.emergencia) return vinculo.emergencia === "profissional" ? Boolean(sessao.emergenciaPro) : Boolean(sessao.emergencia);
    if (vinculo.servicos) {
      const pedido = sessao.pedidos.find((item) => item.id === sessao.atualId);
      return !pedido || !model.emAndamento(pedido) || !(pedido.categoria || pedido.problema);
    }
    const pedido = sessao.pedidos.find((item) => item.id === vinculo.pedidoId);
    if (!pedido) return false;
    if (pedido.versao !== vinculo.versao) return false;
    if (!vinculo.estadosValidos.includes(pedido.estado)) return false;
    if (vinculo.etapa) {
      const etapa = sessao.fluxo[pedido.id] && sessao.fluxo[pedido.id].etapa;
      if (vinculo.etapa !== etapa) return false;
    }
    if (vinculo.confirmacao && (!sessao.confirmacao || sessao.confirmacao.token !== vinculo.confirmacao)) return false;
    return true;
  }

  function acao(ctx, entrada) {
    const indice = ctx.s.mensagens.findIndex((item) => item.id === entrada.mensagemId);
    if (indice < 0) return;
    const mensagem = ctx.s.mensagens[indice];
    const escolhida = mensagem.acoes.find((item) => item.id === entrada.acaoId);
    if (!escolhida || mensagem.usada) return;
    const valida = acaoValida(ctx.s, mensagem);
    ctx.s.mensagens[indice] = { ...mensagem, usada: true, escolhida: valida ? escolhida.id : null, vencida: !valida };
    ctx.saidas.push({ atualizacao: true, id: mensagem.id });
    const conversa = mensagem.conversa;
    if (escolhida.comando.tipo === "abrir_localizacao") {
      ctx.s.mensagens[indice] = mensagem;
      ctx.saidas.pop();
      return;
    }
    if (!valida) {
      eco(ctx, conversa, escolhida.titulo, { resposta: mensagem.id });
      if (conversa === "profissional") proMsg(ctx, mensagem.profissionalId, VENCIDA_PRO);
      else ze(ctx, `${VENCIDA} ${fraseStatus(ctx)}`);
      return;
    }
    if (conversa === "profissional" && mensagem.profissionalId) ctx.s.proAtivo = mensagem.profissionalId;
    eco(ctx, conversa, escolhida.titulo, { resposta: mensagem.id, descricaoResposta: escolhida.descricao || null });
    if (conversa === "profissional") comandoProfissional(ctx, escolhida.comando, mensagem);
    else {
      ctx.s.iniciada = true;
      if (mensagem.vinculo && mensagem.vinculo.pedidoId) ctx.s.atualId = mensagem.vinculo.pedidoId;
      comandoCliente(ctx, escolhida.comando);
    }
  }

  // ---------- Profissional ----------

  function pedidoDoProfissional(ctx, profissionalId) {
    if (!profissionalId) return null;
    const lista = ctx.s.pedidos.filter((item) => item.profissionalId === profissionalId
      || item.profissionalAnterior === profissionalId || item.recusas.includes(profissionalId));
    return lista.length ? lista[lista.length - 1] : null;
  }

  function comandoProfissional(ctx, comando, mensagem) {
    const pedido = mensagem.vinculo ? pedidoPorId(ctx, mensagem.vinculo.pedidoId) : pedidoDoProfissional(ctx, ctx.s.proAtivo);
    const proId = mensagem.profissionalId;
    const bloqueados = ["pro_aceitar", "pro_outro", "pro_propor", "pro_concluir"];
    if (ctx.s.emergenciaPro && bloqueados.includes(comando.tipo)) {
      lembrarEmergencia(ctx, "profissional");
      return;
    }
    switch (comando.tipo) {
      case "pro_aceitar":
        aceitarPeloProfissional(ctx, pedido);
        return;
      case "pro_recusar":
        recusarPeloProfissional(ctx, pedido);
        return;
      case "pro_outro":
        listaOutroHorario(ctx, pedido);
        return;
      case "pro_propor":
        proporHorario(ctx, pedido, comando.vaga);
        return;
      case "pro_motivo":
        salvar(ctx, model.registrarMotivo(pedido, comando.motivo));
        proMsg(ctx, proId, "Obrigado, anotei o motivo.");
        return;
      case "pro_concluir":
        if (ctx.agora < pedido.vaga.inicio) {
          proMsg(ctx, proId, `O atendimento está marcado para ${agenda.descreverVaga(pedido.vaga, ctx.agora)}. Depois desse horário, você pode me avisar por aqui.`);
          return;
        }
        perguntarValor(ctx, pedido);
        return;
      case "pro_valor_manter":
        concluir(ctx, pedido, pedido.estimativa);
        return;
      case "pro_valor_outro":
        ctx.s.aguardandoValor = pedido.id;
        proMsg(ctx, proId, "Digite o valor final da mão de obra, em reais, um número inteiro entre 50 e 2000.");
        return;
      case "pro_plano":
        if (comando.saber) {
          proMsg(ctx, proId, "A ideia é um perfil com fotos dos seus trabalhos e uma agenda que você mesmo atualiza.");
          proMsg(ctx, proId, "É só uma proposta em estudo, que ainda vamos validar com profissionais. Nesta demonstração nada é cobrado e não existe assinatura.");
        } else {
          proMsg(ctx, proId, "Tudo bem. Bom trabalho!");
        }
        return;
      case "seguro_pro":
        ctx.s.emergenciaPro = null;
        proMsg(ctx, proId, "Que bom que está tudo seguro. Quando quiser, pode continuar por aqui.");
        return;
      default:
        proMsg(ctx, proId, "Pode responder pelos botões do pedido.");
    }
  }

  const PRO = {
    endereco: /\b(endereco|onde (e|fica)|qual (a )?rua|que rua|numero da casa|localizacao exata|cep)\b/,
    foto: /\b(tem foto|foto|fotos|imagem|imagens)\b/,
    pagamento: /\b(quanto (paga|pagam|ganho|recebo|vou receber|vou ganhar|e o servico)|comissao|taxa|pagamento|quanto fica pra mim|valor|quanto e)\b/,
    aceitar: /^(aceito|aceitar|posso|posso sim|consigo|consigo sim|pode ser|topo|fechado|sim|bora|vou sim|vou|pode marcar|aceito sim)\b/,
    recusar: /\b(recuso|recusar|nao posso|nao consigo|nao vou poder|nao da|nao aceito|nao tenho agenda)\b/,
    outro: /\b(outro horario|outro dia|outra hora|mais tarde|so (consigo|posso) (mais tarde|outro|em outro))\b/,
    concluir: /\b(conclui|concluido|concluida|terminei|finalizei|acabei|servico feito|ja fiz|feito|pronto|terminado)\b/,
    saberMais: /^(saber mais|quero saber|me conta|conta mais|sim)$/,
    agoraNao: /^(agora nao|nao|nao obrigado|depois)$/,
  };

  function textoProfissional(ctx, texto) {
    const proId = ctx.s.proAtivo;
    eco(ctx, "profissional", texto);
    const analise = nlu.analisar(texto, { agora: ctx.agora, config: ctx.config });
    const normal = analise.corrigido;
    if (analise.intencao.nome === "emergencia") {
      emergencia(ctx, analise.intencao.tipo, "profissional", texto);
      return;
    }
    if (ctx.s.emergenciaPro) {
      if (analise.intencao.nome === "seguro") comandoProfissional(ctx, { tipo: "seguro_pro" }, { profissionalId: proId, vinculo: null });
      else lembrarEmergencia(ctx, "profissional");
      return;
    }
    const pedido = pedidoDoProfissional(ctx, proId);
    if (!proId || !pedido) {
      proMsg(ctx, proId, "Por aqui eu te aviso quando chegar um pedido na sua região.");
      return;
    }
    const meu = pedido.profissionalId === proId && pedido.estado !== "cancelled";
    if (!meu && !(pedido.estado === "completed")) {
      proMsg(ctx, proId, "Esse pedido foi encerrado ou passou para outro profissional. Te aviso quando chegar um pedido novo.");
      return;
    }
    if (ctx.s.aguardandoValor && ctx.s.aguardandoValor === pedido.id) {
      if (/^(manter|mantem|mesmo valor|o mesmo|isso|sim|pode manter|manter o valor)\b/.test(normal)) {
        concluir(ctx, pedido, pedido.estimativa);
        return;
      }
      const valor = nlu.lerValor(texto);
      if (!model.valorValido(valor)) {
        proMsg(ctx, proId, "Não entendi o valor. Digite só o número, entre 50 e 2000. Por exemplo: 200.");
        return;
      }
      concluir(ctx, pedido, valor);
      return;
    }
    const regiao = regiaoDe(ctx, pedido.regiao);
    if (PRO.endereco.test(normal)) {
      proMsg(ctx, proId, pedido.estado === "reserved"
        ? `Endereço fictício desta demonstração: ${ctx.config.ENDERECO_DEMONSTRACAO}, ${regiao.nome}.`
        : `O endereço vai para você depois que o cliente confirmar. Por enquanto: região ${regiao.nome}.`);
      return;
    }
    if (PRO.foto.test(normal)) {
      if (pedido.fotos.length) {
        for (const ref of pedido.fotos) {
          const foto = ctx.s.fotos[ref];
          if (foto) proMsg(ctx, proId, foto.legenda || "", { tipo: "imagem", imagem: { src: foto.src, alt: foto.alt } });
        }
      } else {
        proMsg(ctx, proId, "O cliente não enviou foto deste problema.");
      }
      return;
    }
    if (PRO.pagamento.test(normal)) {
      const conta = valores(ctx, pedido);
      proMsg(ctx, proId, `A estimativa cadastrada para este serviço é ${moeda(pedido.estimativa)}. O valor final é você quem informa ao concluir.`);
      proMsg(ctx, proId, `O Seu Zé fica com ${Math.round(ctx.config.COMISSAO * 100)}% sobre o serviço concluído. Com esse valor, a comissão seria ${moeda(conta.comissao, true)} e você receberia ${moeda(conta.liquido, true)}. Nesta demonstração nada é cobrado.`);
      return;
    }
    if (pedido.estado === "pending" && PRO.recusar.test(normal)) {
      recusarPeloProfissional(ctx, pedido);
      return;
    }
    if (pedido.estado === "pending" && PRO.outro.test(normal)) {
      listaOutroHorario(ctx, pedido);
      return;
    }
    if (pedido.estado === "pending" && PRO.aceitar.test(normal) && !analise.pergunta) {
      aceitarPeloProfissional(ctx, pedido);
      return;
    }
    if (pedido.estado === "reserved" && PRO.concluir.test(normal)) {
      comandoProfissional(ctx, { tipo: "pro_concluir" }, { profissionalId: proId, vinculo: { pedidoId: pedido.id } });
      return;
    }
    if (pedido.estado === "completed" && PRO.saberMais.test(normal)) {
      comandoProfissional(ctx, { tipo: "pro_plano", saber: true }, { profissionalId: proId, vinculo: null });
      return;
    }
    if (pedido.estado === "completed" && PRO.agoraNao.test(normal)) {
      comandoProfissional(ctx, { tipo: "pro_plano", saber: false }, { profissionalId: proId, vinculo: null });
      return;
    }
    if (analise.intencao.nome === "saudacao") {
      proMsg(ctx, proId, pedido.estado === "pending" ? "Oi! Você tem um pedido aguardando resposta. Pode usar os botões do pedido." : "Oi! Por aqui eu te aviso sobre os pedidos.");
      return;
    }
    if (["agradecimento", "despedida"].includes(analise.intencao.nome)) {
      proMsg(ctx, proId, "Por nada. Bom trabalho!");
      return;
    }
    if (analise.pergunta && model.ativoOuReservado(pedido)) {
      const item = pessoa(ctx, proId);
      ctx.s.relay = { pedidoId: pedido.id, profissionalId: proId };
      proMsg(ctx, proId, "Vou perguntar ao cliente.");
      ze(ctx, `${capitalizar(oNome(item))} perguntou: ${texto}`);
      return;
    }
    proMsg(ctx, proId, model.ativoOuReservado(pedido)
      ? "Pode responder pelos botões do pedido ou me mandar uma pergunta para o cliente."
      : "Esse pedido já foi encerrado. Te aviso quando chegar um pedido novo.");
  }

  // ---------- Imagens e localização ----------

  function imagem(ctx, entrada) {
    const { conversa } = entrada;
    const dados = entrada.imagem;
    if (conversa === "profissional") {
      eco(ctx, "profissional", dados.legenda || "", { tipo: "imagem", imagem: { src: dados.src, alt: dados.alt } });
      proMsg(ctx, ctx.s.proAtivo, "Recebi a imagem. Nesta demonstração, o cliente não recebe fotos do profissional.");
      return;
    }
    eco(ctx, "cliente", dados.legenda || "", { tipo: "imagem", imagem: { src: dados.src, alt: dados.alt } });
    ctx.s.iniciada = true;
    if (ctx.s.emergencia) {
      lembrarEmergencia(ctx);
      return;
    }
    let pedido = atual(ctx);
    if (!pedido || !model.ativoOuReservado(pedido)) {
      pedido = novoPedido(ctx);
    }
    if (pedido.fotos.length >= ctx.config.MAX_FOTOS) {
      ze(ctx, `Já recebi ${ctx.config.MAX_FOTOS} fotos, que é o máximo por pedido.`);
      return;
    }
    const ref = `foto${Object.keys(ctx.s.fotos).length + 1}`;
    ctx.s.fotos[ref] = { src: dados.src, alt: dados.alt, legenda: dados.legenda || "" };
    const resultado = model.alterar(pedido, { fotos: [...pedido.fotos, ref] });
    salvar(ctx, resultado.pedido);
    const item = pessoa(ctx, pedido.profissionalId);
    if (item && enviadoAoProfissional(pedido)) {
      proMsg(ctx, item.id, "O cliente enviou uma foto.");
      proMsg(ctx, item.id, dados.legenda || "", { tipo: "imagem", imagem: { src: dados.src, alt: dados.alt } });
    }
    if (!pedidoComDados(pedido)) {
      ze(ctx, "Recebi a foto. Me conta o que está acontecendo aí?");
      return;
    }
    if (pedido.estado === "draft" && fluxo(ctx, pedido).etapa === "foto") {
      ze(ctx, "Recebi a foto 👍");
      fluxo(ctx, pedido).fotoPerguntada = true;
      avancar(ctx, pedido);
      return;
    }
    ze(ctx, item && enviadoAoProfissional(pedido) ? `Recebi a foto e mostrei ${paraONome(item)}.` : "Recebi a foto e juntei ao pedido.");
  }

  function localizacao(ctx, entrada) {
    if (entrada.conversa === "profissional") {
      eco(ctx, "profissional", "", { tipo: "localizacao", local: { titulo: "Localização atual", subtitulo: entrada.precisao ? `Precisão de cerca de ${entrada.precisao} m` : "" } });
      proMsg(ctx, ctx.s.proAtivo, "Nesta demonstração, a localização do profissional não é usada.");
      return;
    }
    ctx.s.iniciada = true;
    if (entrada.modo === "atual") {
      eco(ctx, "cliente", "", { tipo: "localizacao", local: { titulo: "Localização atual", subtitulo: `Precisão de cerca de ${Math.max(1, Math.round(entrada.precisao || 0))} m` } });
      let pedido = atual(ctx);
      if (!pedido || !model.emAndamento(pedido)) pedido = novoPedido(ctx);
      salvar(ctx, model.alterar(pedido, { localizacaoCompartilhada: true }).pedido);
      zeLista(ctx, "Recebi sua localização. Nesta demonstração os profissionais são fictícios e eu atendo quatro regiões de exemplo. Qual delas fica mais perto de você?", "Ver regiões", regioesLista(ctx), vinculoPedido(pedidoPorId(ctx, pedido.id), ["draft"]));
      return;
    }
    const regiao = regiaoDe(ctx, entrada.regiao);
    eco(ctx, "cliente", "", { tipo: "localizacao", local: { titulo: regiao.nome, subtitulo: "Região de demonstração" } });
    let pedido = atual(ctx);
    if (!pedido || !model.emAndamento(pedido)) pedido = novoPedido(ctx);
    if (pedido.estado !== "draft") {
      alterarPedido(ctx, pedido, { regiao: regiao.id, preferencia: {} });
      return;
    }
    const etapa = fluxo(ctx, pedido).etapa;
    salvar(ctx, model.alterar(pedido, { regiao: regiao.id }).pedido);
    if (!pedidoComDados(pedido)) {
      ze(ctx, `Anotei: ${regiao.nome}. Me conta o que está acontecendo aí?`);
      return;
    }
    if (etapa !== "regiao" && etapa !== "problema") ze(ctx, descreverMudanca(ctx, pedido, pedidoPorId(ctx, pedido.id), ["regiao"]));
    avancarOuResumo(ctx, pedido);
  }

  function localizacaoFalhou(ctx) {
    ze(ctx, "Não consegui pegar sua localização. Pode digitar a região ou escolher uma região de demonstração.");
  }

  // ---------- Controles de demonstração ----------

  function pendenteMaisRecente(sessao) {
    return [...sessao.pedidos].reverse().find((item) => item.estado === "pending") || null;
  }

  function reservadoMaisRecente(sessao) {
    return [...sessao.pedidos].reverse().find((item) => item.estado === "reserved") || null;
  }

  function estadoDemo(sessao, agora) {
    const pendente = pendenteMaisRecente(sessao);
    const reservado = reservadoMaisRecente(sessao);
    return {
      simular: Boolean(pendente || (reservado && agora >= reservado.vaga.inicio)),
      avancar: Boolean(reservado),
      reservado: reservado ? { id: reservado.id, inicio: reservado.vaga.inicio } : null,
    };
  }

  function marcarTemplateUsado(ctx, pedido, titulo) {
    for (let i = ctx.s.mensagens.length - 1; i >= 0; i -= 1) {
      const mensagem = ctx.s.mensagens[i];
      if (mensagem.conversa === "profissional" && mensagem.vinculo && mensagem.vinculo.pedidoId === pedido.id && !mensagem.usada
        && mensagem.acoes.some((item) => item.titulo === titulo)) {
        const acaoUsada = mensagem.acoes.find((item) => item.titulo === titulo);
        ctx.s.mensagens[i] = { ...mensagem, usada: true, escolhida: acaoUsada.id };
        ctx.saidas.push({ atualizacao: true, id: mensagem.id });
        return mensagem.id;
      }
    }
    return null;
  }

  function demo(ctx, entrada) {
    if (entrada.acao === "avancar_servico") {
      const reservado = reservadoMaisRecente(ctx.s);
      if (!reservado) return;
      ctx.s.atualId = reservado.id;
      pedirConclusao(ctx, reservado);
      return;
    }
    if (entrada.acao === "simular_resposta") {
      const pendente = pendenteMaisRecente(ctx.s);
      if (pendente) {
        const item = pessoa(ctx, pendente.profissionalId);
        ctx.s.proAtivo = item.id;
        ctx.s.atualId = pendente.id;
        if (item.respostaSimulada === "recusa") {
          const resposta = marcarTemplateUsado(ctx, pendente, "Recusar");
          eco(ctx, "profissional", "Recusar", { resposta });
          recusarPeloProfissional(ctx, pendente, false);
        } else if (item.respostaSimulada === "outro_horario") {
          const vaga = agenda.proximaVagaDepois(item, pendente.vaga, contextoAgenda(ctx));
          const resposta = marcarTemplateUsado(ctx, pendente, "Outro horário");
          eco(ctx, "profissional", "Outro horário", { resposta });
          if (vaga) {
            eco(ctx, "profissional", `${clock.rotuloDia(vaga.dia, ctx.agora)} às ${vaga.hora}`);
            proporHorario(ctx, pendente, vaga);
          } else {
            recusarPeloProfissional(ctx, pendente, false);
          }
        } else {
          const resposta = marcarTemplateUsado(ctx, pendente, "Aceitar");
          eco(ctx, "profissional", "Aceitar", { resposta });
          aceitarPeloProfissional(ctx, pendente);
        }
        return;
      }
      const reservado = reservadoMaisRecente(ctx.s);
      if (reservado && ctx.agora >= reservado.vaga.inicio) {
        const item = pessoa(ctx, reservado.profissionalId);
        ctx.s.proAtivo = item.id;
        ctx.s.atualId = reservado.id;
        const resposta = marcarTemplateUsado(ctx, reservado, "Concluí");
        if (!resposta) proMsg(ctx, item.id, "Conseguiu finalizar o serviço?");
        eco(ctx, "profissional", "Concluí", { resposta });
        concluir(ctx, reservado, reservado.estimativa);
      }
    }
  }

  // ---------- Entrada principal ----------

  function responder(sessao, entrada, contexto) {
    const ctx = criarCtx(sessao || criarSessao(), contexto || {});
    switch (entrada.tipo) {
      case "texto": {
        const texto = String(entrada.texto ?? "").slice(0, ctx.config.LIMITE_MENSAGEM);
        if (!texto.trim()) break;
        if (entrada.conversa === "profissional") textoProfissional(ctx, texto);
        else textoCliente(ctx, texto);
        break;
      }
      case "acao":
        acao(ctx, entrada);
        break;
      case "imagem":
        imagem(ctx, entrada);
        break;
      case "localizacao":
        localizacao(ctx, entrada);
        break;
      case "localizacao_falhou":
        localizacaoFalhou(ctx);
        break;
      case "demo":
        demo(ctx, entrada);
        break;
      default:
        break;
    }
    return { sessao: ctx.s, saidas: ctx.saidas.filter((item) => !item.atualizacao), atualizadas: ctx.saidas.filter((item) => item.atualizacao).map((item) => item.id) };
  }

  // Verifica os limites do nível A (seção 8.1) numa mensagem interativa.
  function violacoesNivelA(mensagem) {
    const erros = [];
    if (mensagem.tipo === "botoes" || mensagem.tipo === "template") {
      if (mensagem.acoes.length > LIMITES.BOTOES) erros.push(`${mensagem.id}: mais de 3 botões`);
      for (const item of mensagem.acoes) if (item.titulo.length > LIMITES.TITULO_BOTAO) erros.push(`${mensagem.id}: botão "${item.titulo}" com mais de 20 caracteres`);
    }
    if (mensagem.tipo === "pedido_localizacao" && mensagem.acoes.length !== 1) erros.push(`${mensagem.id}: pedido de localização sem um único botão`);
    if (mensagem.tipo === "lista") {
      if (mensagem.lista.rotulo.length > LIMITES.ROTULO_LISTA) erros.push(`${mensagem.id}: rótulo da lista longo`);
      if (mensagem.acoes.length > LIMITES.LINHAS) erros.push(`${mensagem.id}: mais de 10 linhas`);
      for (const item of mensagem.acoes) {
        if (item.titulo.length > LIMITES.TITULO_LINHA) erros.push(`${mensagem.id}: linha "${item.titulo}" longa`);
        if ((item.descricao || "").length > LIMITES.DESCRICAO_LINHA) erros.push(`${mensagem.id}: descrição de "${item.titulo}" longa`);
      }
    }
    const interativos = ["botoes", "lista", "pedido_localizacao", "template"].includes(mensagem.tipo) ? 1 : 0;
    if (!interativos && mensagem.acoes.length) erros.push(`${mensagem.id}: ações fora de componente interativo`);
    return erros;
  }

  const dialog = {
    LIMITES, VENCIDA, VENCIDA_PRO, TEXTOS_EMERGENCIA, SEGUNDA_EMERGENCIA,
    criarSessao, responder, acaoValida, estadoDemo, violacoesNivelA, fraseStatusSessao: (sessao, contexto) => fraseStatus(criarCtx(sessao, contexto)),
  };

  SeuZe.dialog = dialog;
  if (typeof module === "object" && module.exports) module.exports = dialog;
})(globalThis);
