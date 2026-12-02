"use strict";

/*
 * Negociação de preço na conversa (V5, "Contratação e negociação bilateral").
 *
 * Cada proposta é imutável e versionada (negocio/propostas.js): autor,
 * destinatário, mão de obra em centavos, vaga e validade (D7, 15 minutos da
 * demonstração). Só o destinatário aceita, recusa ou contrapõe; até 3
 * revisões depois da oferta inicial. O valor aceito vira a estimativa
 * combinada do pedido (base do fechamento).
 *
 * Modo individual: quando a outra parte não é o perfil ativo, o motor responde
 * por ela com uma política explícita (aceitar, contrapor ou recusar),
 * registrando a origem "automacao". Nunca responde pelo perfil ativo.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const propostas = dep("propostas", "../negocio/propostas.js");
  const eventos = dep("eventos", "../negocio/eventos.js");
  const clock = dep("clock", "../clock.js");
  const agenda = dep("agenda", "../agenda.js");
  const contasDemo = dep("contasDemo", "../data/contas-demo.js");

  const MINUTO = 60 * 1000;
  const financeiro = dep("financeiro", "../negocio/financeiro.js");
  const reais = financeiro.formatar;

  function negociavel(sessao, pedido) {
    return Boolean(pedido && ["pending", "accepted", "countered"].includes(pedido.estado)
      && !pedido.reservaAnterior && !financeiro.preReservaConfirmada(sessao.financeiro || {}, pedido.id));
  }

  // O preço sozinho não indica se a pessoa está oferecendo ou perguntando.
  function consultaComercial(normal) {
    const rubricas = [];
    if (/\b(materia(?:l|is)|pecas?|insumos?)\b/.test(normal)) rubricas.push("materiais");
    if (/\b(deslocamento|transporte|viagem)\b/.test(normal)) rubricas.push("deslocamento");
    if ((rubricas.length && /\b(inclu\w*|contem|considera\w*|cobr\w*|quanto|custa\w*|a parte|por fora|compreende)\b/.test(normal))
        || /\b(explic\w*|esclarec\w*|detalh\w*|composicao)\b.*\b(preco|valor|orcamento)\b|\bo que (?:esta |vem )?inclus[oa]\b/.test(normal)) return { tipo: "composicao", rubricas };
    if (/\b(descontos?|negoci\w*|car[oa]|mais barat[oa]|(?:melhorar|baixar|reduzir|diminuir)\b.{0,22}\b(?:valor|preco))\b/.test(normal)) {
      return { tipo: /\b(horario|dia|tarde|manha|hora)\b/.test(normal) ? "horario" : "desconto" };
    }
    return null;
  }

  function condicoes(texto) {
    const normal = texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const itens = {};
    for (const [campo, nome] of Object.entries({ materiais: "materia(?:l|is)|peca", deslocamento: "deslocamento", desconto: "desconto", adicionais: "adiciona(?:l|is)" })) {
      const mencao = new RegExp(`\\b(?:${nome})\\b`).exec(normal);
      if (!mencao) continue;
      const numero = /^\s*(?:de|:|=)?\s*(?:r\$\s*)?(\d{1,4}(?:,\d{1,2})?)(?!\d|[,.]\d)/.exec(normal.slice(mencao.index + mencao[0].length));
      if (!numero) return { incompleta: true };
      itens[campo] = Math.round(Number(numero[1].replace(",", ".")) * 100);
    }
    return { itens, diagnostico: /\b(?:visita de )?diagnostico\b/.test(normal) };
  }

  function combinarTermos(anterior, novos) {
    if (!novos) return anterior || null;
    return { diagnostico: Boolean(novos.diagnostico || anterior?.diagnostico), itens: { ...anterior?.itens, ...novos.itens } };
  }

  function resumoTermos(termos) {
    if (!termos) return "";
    const partes = termos.diagnostico ? ["visita de diagnóstico, sem incluir o reparo"] : [];
    for (const [campo, valor] of Object.entries(termos.itens || {})) partes.push(`${financeiro.NOMES_RUBRICAS[campo]}: ${reais(valor)}`);
    return partes.length ? ` (${partes.join(", ")})` : "";
  }

  function resumoComposicao(proposta) {
    const total = proposta.composicao?.total;
    return total == null ? "" : ` Total: ${reais(total)} · versão ${proposta.rev + 1}.${resumoData(proposta.vaga)}`;
  }

  function resumoData(vaga) {
    if (!vaga) return "";
    const acrescimo = vaga.acrescimoData ? ` Acréscimo de ${agenda.DATAS_ESPECIAIS[vaga.classeData].toLowerCase()}: ${reais(vaga.acrescimoData)}.` : "";
    const feriado = vaga.feriado === "ficticio" ? " Feriado fictício da demonstração." : "";
    return `${acrescimo}${feriado}`;
  }

  /*
   * Valor proposto num texto já normalizado: "consigo 150", "faz por 160?",
   * "ofereço 150 reais", "pode ser 140". Horas ("às 16", "16h") não contam.
   */
  const PROPOSTA = /\b(orcamento(?: maximo)?(?: e)?(?: de)?|meu limite(?: e)?|proponho|nao aceitar?|consigo|consegue|posso pagar|pago|ofere\w*|oferta|topo|topa|fecha\w*|faz(er)?( por)?|aceita\w* (fazer )?por|pode ser|que tal|por|da pra fazer por)\b[^0-9]{0,12}(?:r\$ ?)?(\d{2,4})(?![0-9]|h\b| ?horas?\b| ?hs?\b)/;
  function valorProposto(normal, original = normal) {
    const literal = original.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const mao = /\b(?:mao de obra|visita de diagnostico)\s*(?:de|por|:|=)?\s*(?:r\$\s*)?(\d{1,4}(?:,\d{1,2})?)(?!\d|[,.]\d)/.exec(literal);
    if (mao) {
      const valor = Number(mao[1].replace(",", "."));
      return valor >= 50 && valor <= 2000 ? valor : null;
    }
    const achado = PROPOSTA.exec(normal);
    if (!achado) return null;
    if (/\b(as|ate as|depois das|antes das)\s+\d/.test(normal.slice(Math.max(0, achado.index - 12), achado.index + achado[0].length))) return null;
    const inteiro = achado.at(-1);
    const fracao = new RegExp(`\\b${inteiro},(\\d{1,2})\\b`).exec(literal);
    const valor = Number(fracao ? `${inteiro}.${fracao[1]}` : inteiro);
    return valor >= 50 && valor <= 2000 ? valor : null;
  }

  /*
   * Política da outra parte no modo individual (explícita e documentada), em
   * centavos: a partir de 90% da referência aceita; de 70% a 90% contrapõe a
   * média (arredondada para R$ 5, devolvida em reais); abaixo de 70% recusa.
   */
  function politica(propostaCentavos, referenciaCentavos) {
    if (propostaCentavos >= referenciaCentavos * 0.9) return { acao: "aceitar" };
    if (propostaCentavos >= referenciaCentavos * 0.7) return { acao: "contrapor", valor: Math.round((propostaCentavos + referenciaCentavos) / 2 / 500) * 5 };
    return { acao: "recusar" };
  }

  function criar(kit) {
    const { ze, zeBotoes, proMsg, proBotoes, salvar, pessoa, naConversaDe, oNome, capitalizar, vinculoPedido, nomeClienteDoPedido, model, aceitarPeloProfissional, mensagemAceite, contextoAgenda } = kit;

    const contaDoPro = (pedido) => contasDemo.contaIdDe(contasDemo.perfilDoProfissional(pedido.profissionalId));

    function registrar(ctx, pedido, origem, papel, proposta) {
      eventos.registrar(ctx.s, {
        tipo: "proposta_enviada", pedidoId: pedido.id, papel, origem, categoria: pedido.categoria, municipioId: pedido.regiao,
        emReal: ctx.agoraReal, emDemo: ctx.agora, valor: proposta.maoDeObra, revisaoId: proposta.id, chave: proposta.id,
      });
    }

    function enviar(ctx, pedido, autorPapel, valor, vaga, origem, finalidade = "condicoes", termos) {
      const vigente = propostas.vigente(ctx.s, pedido.id);
      const inicial = !propostas.doPedido(ctx.s, pedido.id).length;
      const autorId = autorPapel === "cliente" ? pedido.clienteId : contaDoPro(pedido);
      const destinatarioId = autorPapel === "cliente" ? contaDoPro(pedido) : pedido.clienteId;
      return propostas.enviar(ctx.s, {
        pedidoId: pedido.id, finalidade, termos: termos || vigente?.termos || ctx.s.propostas?.[pedido.acordoId]?.termos || null, autorPapel, autorId, destinatarioId, maoDeObra: Math.round(valor * 100), vaga, em: ctx.agora,
        validadeMs: ctx.config.PRAZOS.PROPOSTA_MIN * MINUTO, revisaoBase: vigente ? vigente.rev : null, origem, inicial,
      });
    }

    function limite(ctx, pedido, vigente, conversa) {
      const texto = `Chegamos ao limite de propostas deste pedido.${vigente ? ` A última foi ${reais(vigente.maoDeObra)}.` : ""}`;
      if (conversa === "cliente") ze(ctx, `${texto} Dá para aceitar a última, ver outro profissional ou cancelar.`);
      else proMsg(ctx, pedido.profissionalId, `${texto} Dá para aceitar a última ou recusar.`);
    }

    // Cliente propõe um valor para um pedido enviado (aguardando resposta) ou aceito (antes de confirmar).
    function clientePropoe(ctx, pedido, { valor, preferencia, propostaBaseId, confirmarInicio, termos }) {
      if (!negociavel(ctx.s, pedido) || !model.valorValido(valor)) return false;
      const vigente = propostas.vigente(ctx.s, pedido.id);
      if ((vigente?.id || null) !== (propostaBaseId || null)) {
        ze(ctx, "A proposta mudou. Confira as condições atuais antes de enviar outra.");
        return true;
      }
      if (vigente && vigente.destinatarioId !== pedido.clienteId) {
        ze(ctx, "Sua proposta já foi enviada. O profissional pode aceitar, recusar ou enviar uma contraproposta.");
        return true;
      }
      termos = combinarTermos(vigente?.termos || ctx.s.propostas?.[pedido.acordoId]?.termos, termos);
      const item = pessoa(ctx, pedido.profissionalId);
      const origem = "participante";
      const contexto = contextoAgenda(ctx, { excetoPedidoId: pedido.id });
      const novaJanela = ["dia", "periodo", "horario", "depoisDe", "antesDe"].some((campo) => preferencia?.[campo]);
      const base = vigente?.vaga || pedido.vagaProposta || pedido.vaga;
      const vaga = novaJanela
        ? agenda.vagaParaPreferencia(item, { regiao: pedido.regiao, preferencia: { ...preferencia, dia: preferencia.dia || base.dia } }, contexto)
        : base;
      if (!agenda.vagaLivre(vaga, contexto, pedido)) {
        const hora = preferencia?.horario ? ` às ${preferencia.horario}` : "";
        ze(ctx, `${capitalizar(oNome(item))} não tem vaga${hora} no período pedido. A proposta de ${reais(valor * 100)} não foi enviada. Quer indicar outro horário?`);
        return true;
      }
      if (propostas.revisoesUsadas(ctx.s, pedido.id) >= propostas.MAX_REVISOES) {
        limite(ctx, pedido, vigente, "cliente");
        return true;
      }
      if (confirmarInicio !== vaga.inicio) {
        zeBotoes(ctx, `Você quer propor ${reais(valor * 100)} de mão de obra${resumoTermos(termos)} para ${agenda.descreverVaga(vaga, ctx.agora)}? A proposta vale por ${ctx.config.PRAZOS.PROPOSTA_MIN} minutos depois do envio.`, [
          { titulo: "Enviar proposta", comando: { tipo: "propor_valor_texto", pedidoId: pedido.id, valor, preferencia, propostaBaseId, termos, confirmarInicio: vaga.inicio, vaga } },
          { titulo: "Descartar", comando: { tipo: "descartar_proposta" } },
        ], vinculoPedido(pedido, ["pending", "accepted", "countered"]));
        return true;
      }
      const resultado = enviar(ctx, pedido, "cliente", valor, vaga, origem, "condicoes", termos);
      if (!resultado.ok) {
        if (resultado.motivo === "limite_revisoes") limite(ctx, pedido, resultado.vigente, "cliente");
        else ze(ctx, "Esse valor não deu certo. Digite só o número, por exemplo: consigo 150.");
        return true;
      }
      const proposta = resultado.proposta;
      pedido = salvar(ctx, model.criarPedido(pedido.id, { ...pedido, versao: pedido.versao + 1 }));
      registrar(ctx, pedido, origem, "cliente", proposta);
      const horario = novaJanela ? `, ${agenda.descreverVaga(vaga, ctx.agora)}` : "";
      ze(ctx, `Mandei sua proposta para ${oNome(item)}: mão de obra de ${reais(proposta.maoDeObra)}${resumoTermos(proposta.termos)}${horario}.${resumoComposicao(proposta)} Vale por ${ctx.config.PRAZOS.PROPOSTA_MIN} minutos. Te aviso quando ${kit.ela(item)} responder.`);
      ofertaAoProfissional(ctx, pedido, proposta);
      return true;
    }

    function ofertaAoProfissional(ctx, pedido, proposta) {
      const horario = `, ${agenda.descreverVaga(proposta.vaga || pedido.vaga, ctx.agora)}`;
      proBotoes(ctx, pedido.profissionalId, `${capitalizar(nomeClienteDoPedido(ctx, pedido))} propôs ${reais(proposta.maoDeObra)} de mão de obra${resumoTermos(proposta.termos)}${horario} para este pedido.${resumoComposicao(proposta)}`, [
        { titulo: `Aceitar ${reais(proposta.maoDeObra)}`, comando: { tipo: "pro_proposta", propostaId: proposta.id, acao: "aceitar", pedidoId: pedido.id } },
        { titulo: "Contrapropor", comando: { tipo: "pro_proposta", propostaId: proposta.id, acao: "contrapor", pedidoId: pedido.id } },
        { titulo: "Recusar proposta", comando: { tipo: "pro_proposta", propostaId: proposta.id, acao: "recusar", pedidoId: pedido.id } },
      ], vinculoPedido(pedido, ["pending", "accepted", "countered"]), { propostaId: proposta.id });
    }

    // Estimativa combinada: o pedido passa a usar o valor aceito.
    function combinar(ctx, pedido, proposta, origem = "participante") {
      const valor = proposta.maoDeObra / 100;
      const horarioAceito = pedido.estado === "countered" ? { estado: "accepted", vagaProposta: null } : {};
      const novo = model.criarPedido(pedido.id, { ...pedido, ...horarioAceito, acordoId: proposta.id, estimativa: valor, valorAcordado: valor, vaga: proposta.vaga || pedido.vaga, versao: pedido.versao + 1, atualizadoEm: ctx.agora });
      const papel = proposta.autorPapel === "cliente" ? "profissional" : "cliente";
      eventos.registrar(ctx.s, { tipo: "proposta_respondida", pedidoId: pedido.id, papel, origem, revisaoId: proposta.id, para: "aceita", emReal: ctx.agoraReal, emDemo: ctx.agora, valor: proposta.maoDeObra });
      return salvar(ctx, novo);
    }

    // Profissional responde à proposta do cliente.
    function podeResponder(ctx, pedido, proposta, contaId) {
      return proposta && proposta.pedidoId === pedido.id && proposta.destinatarioId === contaId
        && negociavel(ctx.s, pedido);
    }

    function vagaDaPropostaLivre(ctx, pedido, proposta) {
      return agenda.vagaLivre(proposta.vaga || pedido.vaga, contextoAgenda(ctx, { excetoPedidoId: pedido.id }), pedido);
    }

    function proResponde(ctx, pedido, comando, origem = "participante") {
      const proposta = ctx.s.propostas?.[comando.propostaId];
      if (!["aceitar", "recusar", "contrapor"].includes(comando.acao) || !podeResponder(ctx, pedido, proposta, contaDoPro(pedido))) return;
      const item = pessoa(ctx, pedido.profissionalId);
      if (comando.acao === "contrapor") {
        if (proposta.estado !== "enviada" || proposta.validaAte <= ctx.agora) {
          proMsg(ctx, item.id, "Essa proposta não está mais aberta.");
          return;
        }
        if (propostas.revisoesUsadas(ctx.s, pedido.id) >= propostas.MAX_REVISOES) {
          limite(ctx, pedido, proposta, "profissional");
          return;
        }
        ctx.s.aguardandoContraproposta = { pedidoId: pedido.id, propostaId: proposta.id };
        proMsg(ctx, item.id, "Qual valor de mão de obra você propõe? Digite só o número, por exemplo: 170.");
        return;
      }
      if (comando.acao === "aceitar" && proposta.estado === "enviada" && proposta.validaAte > ctx.agora && !vagaDaPropostaLivre(ctx, pedido, proposta)) {
        propostas.expirarProposta(proposta, ctx.agora);
        proMsg(ctx, item.id, "O horário da proposta ficou indisponível. O pedido continua com as condições anteriores.");
        naConversaDe(ctx, pedido, () => ze(ctx, "O horário da proposta ficou indisponível. Quer propor outro?"));
        return;
      }
      const resposta = propostas.responder(ctx.s, { propostaId: proposta.id, contaId: contaDoPro(pedido), aceitar: comando.acao === "aceitar", em: ctx.agora });
      if (!resposta.ok) {
        proMsg(ctx, item.id, resposta.motivo === "expirada" ? "Essa proposta venceu. Se quiser, o cliente pode mandar outra." : "Essa proposta não está mais aberta.");
        return;
      }
      if (comando.acao === "aceitar") {
        const combinado = combinar(ctx, pedido, proposta, origem);
        if (combinado.estado === "pending") {
          proMsg(ctx, item.id, `Combinado: ${reais(proposta.maoDeObra)} de mão de obra.`);
          aceitarPeloProfissional(ctx, combinado);
        } else {
          proMsg(ctx, item.id, `Combinado: ${reais(proposta.maoDeObra)} de mão de obra. Avisei ${nomeClienteDoPedido(ctx, pedido)}.`);
          naConversaDe(ctx, combinado, () => {
            ctx.s.atualId = combinado.id;
            ze(ctx, `${capitalizar(oNome(item))} aceitou ${reais(proposta.maoDeObra)} de mão de obra.`);
            mensagemAceite(ctx, combinado);
          });
        }
        return;
      }
      eventos.registrar(ctx.s, { tipo: "proposta_respondida", pedidoId: pedido.id, revisaoId: proposta.id, para: "recusada",
        papel: "profissional", origem: origem, emReal: ctx.agoraReal, emDemo: ctx.agora });
      proMsg(ctx, item.id, "Tudo bem, avisei que a proposta não foi aceita.");
      naConversaDe(ctx, pedido, () => {
        ctx.s.atualId = pedido.id;
        zeBotoes(ctx, `${capitalizar(oNome(item))} não aceitou ${reais(proposta.maoDeObra)}; a estimativa continua ${reais(Math.round(pedido.estimativa * 100))}. Quer seguir assim?`, [
          { titulo: "Seguir assim", comando: { tipo: "seguir_estimativa" } },
          { titulo: "Ver outras opções", comando: { tipo: "ver_outras" } },
        ], vinculoPedido(pedido, ["pending", "accepted", "countered"]));
      });
    }

    // Profissional digita o valor da contraproposta.
    function proContrapoe(ctx, pedido, valor, propostaId, origem = "participante", confirmado = false, condicao = {}) {
      ctx.s.aguardandoContraproposta = null;
      const item = pessoa(ctx, pedido.profissionalId);
      const base = ctx.s.propostas?.[propostaId];
      const vigente = propostas.vigente(ctx.s, pedido.id);
      if (pedido.estado === "reserved") {
        if (vigente || propostaId || origem !== "participante" || !model.valorValido(valor)
            || (ctx.s.financeiro && financeiro.fechamentoVigente(ctx.s.financeiro, pedido.id))) {
          proMsg(ctx, item.id, "O ajuste não está mais disponível. Confira as condições atuais do atendimento.");
          return;
        }
        const termos = combinarTermos(ctx.s.propostas?.[pedido.acordoId]?.termos, condicao.termos);
        if ((termos?.itens.desconto || 0) > Math.round(valor * 100) + (termos?.itens.deslocamento || 0) + (termos?.itens.adicionais || 0)) {
          proMsg(ctx, item.id, "Confira o desconto informado antes de enviar.");
          return;
        }
        if (!confirmado) {
          proBotoes(ctx, item.id, `Enviar ajuste para ${nomeClienteDoPedido(ctx, pedido)} no pedido ${pedido.id}? Mão de obra: ${reais(valor * 100)}${resumoTermos(termos)}. Aguarde o aceite antes do trabalho adicional.`, [
            { titulo: "Enviar proposta", comando: { tipo: "pro_contraproposta", pedidoId: pedido.id, valor, confirmado: true, termos } },
            { titulo: "Descartar", comando: { tipo: "pro_descartar_proposta" } },
          ], vinculoPedido(pedido, ["reserved"]));
          return;
        }
        const { proposta } = enviar(ctx, pedido, "profissional", valor, pedido.vaga, origem, "ajuste_execucao", termos);
        if (!proposta) {
          limite(ctx, pedido, vigente, "profissional");
          return;
        }
        registrar(ctx, pedido, origem, "profissional", proposta);
        proMsg(ctx, item.id, "Enviei o ajuste. Aguarde a resposta do cliente antes de executar o trabalho adicional.");
        naConversaDe(ctx, pedido, () => ofertaAoCliente(ctx, pedido, proposta));
        return;
      }
      if ((vigente?.id || null) !== (propostaId || null) || !negociavel(ctx.s, pedido)
        || (base && (!podeResponder(ctx, pedido, base, contaDoPro(pedido)) || base.estado !== "enviada" || base.validaAte <= ctx.agora))) {
        proMsg(ctx, item.id, "Essa proposta não está mais aberta.");
        return;
      }
      const contexto = contextoAgenda(ctx, { excetoPedidoId: pedido.id });
      const anterior = base?.vaga || pedido.vagaProposta || pedido.vaga;
      const pref = condicao.preferencia;
      const vaga = pref && Object.values(pref).some(Boolean)
        ? agenda.vagaParaPreferencia(item, { regiao: pedido.regiao, preferencia: { ...pref, dia: pref.dia || anterior.dia } }, contexto) : anterior;
      if (!agenda.vagaLivre(vaga, contexto, pedido) || (confirmado && condicao.inicio !== vaga.inicio)) {
        proMsg(ctx, item.id, "O horário da proposta ficou indisponível. O pedido continua com as condições anteriores.");
        return;
      }
      const termos = combinarTermos(base?.termos || ctx.s.propostas?.[pedido.acordoId]?.termos, condicao.termos);
      if (origem === "participante" && !confirmado) {
        proBotoes(ctx, item.id, `Enviar a contraproposta de ${reais(valor * 100)} de mão de obra${resumoTermos(termos)} para ${agenda.descreverVaga(vaga, ctx.agora)}?`, [
          { titulo: "Enviar proposta", comando: { tipo: "pro_contraproposta", pedidoId: pedido.id, propostaId, valor, confirmado: true, inicio: vaga.inicio, preferencia: pref, termos, vaga } },
          { titulo: "Descartar", comando: { tipo: "pro_descartar_proposta" } },
        ], vinculoPedido(pedido, ["pending", "accepted", "countered"]));
        return;
      }
      const resultado = enviar(ctx, pedido, "profissional", valor, vaga, origem, "condicoes", termos);
      if (!resultado.ok) {
        if (resultado.motivo === "limite_revisoes") limite(ctx, pedido, resultado.vigente, "profissional");
        else proMsg(ctx, item.id, "Esse valor não deu certo. Digite só o número, por exemplo: 170.");
        return;
      }
      const proposta = resultado.proposta;
      pedido = salvar(ctx, model.criarPedido(pedido.id, { ...pedido, versao: pedido.versao + 1 }));
      registrar(ctx, pedido, origem, "profissional", proposta);
      proMsg(ctx, item.id, `Mandei ${reais(proposta.maoDeObra)} para ${nomeClienteDoPedido(ctx, pedido)}. Vale por ${ctx.config.PRAZOS.PROPOSTA_MIN} minutos.`);
      naConversaDe(ctx, pedido, () => {
        ctx.s.atualId = pedido.id;
        ofertaAoCliente(ctx, pedido, proposta);
      });
    }

    function ofertaAoCliente(ctx, pedido, proposta) {
      const item = pessoa(ctx, pedido.profissionalId);
      const horario = `, ${agenda.descreverVaga(proposta.vaga || pedido.vaga, ctx.agora)}`;
      if (proposta.finalidade === "ajuste_execucao") {
        zeBotoes(ctx, `Ajuste do pedido ${pedido.id} com ${oNome(item)}. Mão de obra: ${reais(proposta.maoDeObra)}${resumoTermos(proposta.termos)}.${resumoComposicao(proposta)} Responda até ${clock.hora(proposta.validaAte)}.`, [
          { titulo: "Aceitar ajuste", comando: { tipo: "proposta_cliente", pedidoId: pedido.id, propostaId: proposta.id, aceitar: true } },
          { titulo: "Recusar ajuste", comando: { tipo: "proposta_cliente", pedidoId: pedido.id, propostaId: proposta.id, aceitar: false } },
        ], vinculoPedido(pedido, ["reserved"]), { propostaId: proposta.id });
        return;
      }
      zeBotoes(ctx, `${capitalizar(oNome(item))} propôs ${reais(proposta.maoDeObra)} de mão de obra${resumoTermos(proposta.termos)}${horario}.${resumoComposicao(proposta)} Responda até ${clock.hora(proposta.validaAte)}.`, [
        { titulo: `Aceitar ${reais(proposta.maoDeObra)}`, comando: { tipo: "proposta_cliente", propostaId: proposta.id, aceitar: true } },
        { titulo: "Negociar valor", comando: { tipo: "negociar_valor", propostaId: proposta.id } },
        { titulo: "Recusar", comando: { tipo: "proposta_cliente", propostaId: proposta.id, aceitar: false } },
      ], vinculoPedido(pedido, ["pending", "accepted", "countered"]), { propostaId: proposta.id });
    }

    function retomar(ctx, pedido, conversa) {
      const proposta = propostas.vigente(ctx.s, pedido.id);
      if (!proposta || proposta.finalidade === "horario" || proposta.validaAte <= ctx.agora) return false;
      if (proposta.autorPapel === conversa) {
        const texto = `Sua proposta de ${reais(proposta.maoDeObra)} para ${agenda.descreverVaga(proposta.vaga || pedido.vaga, ctx.agora)} ainda espera resposta.`;
        if (conversa === "cliente") ze(ctx, texto);
        else proMsg(ctx, pedido.profissionalId, texto);
      } else if (conversa === "cliente") ofertaAoCliente(ctx, pedido, proposta);
      else ofertaAoProfissional(ctx, pedido, proposta);
      return true;
    }

    // Cliente responde à contraproposta do profissional.
    function clienteResponde(ctx, pedido, comando) {
      const proposta = ctx.s.propostas?.[comando.propostaId];
      if (proposta?.finalidade === "ajuste_execucao") {
        if (pedido.estado !== "reserved" || proposta.pedidoId !== pedido.id || propostas.vigente(ctx.s, pedido.id)?.id !== proposta.id
            || (ctx.s.financeiro && financeiro.fechamentoVigente(ctx.s.financeiro, pedido.id))) return;
        const resposta = propostas.responder(ctx.s, { propostaId: proposta.id, contaId: pedido.clienteId, aceitar: comando.aceitar === true, em: ctx.agora });
        if (!resposta.ok) return;
        if (comando.aceitar) combinar(ctx, pedido, proposta);
        else eventos.registrar(ctx.s, { tipo: "proposta_respondida", pedidoId: pedido.id, revisaoId: proposta.id, origem: "participante", papel: "cliente", para: "recusada", emReal: ctx.agoraReal, emDemo: ctx.agora });
        ze(ctx, comando.aceitar ? `Você aceitou o ajuste do pedido ${pedido.id}. Avisei o prestador.` : `Você recusou o ajuste. O acordo do pedido ${pedido.id} continua como estava.`);
        proMsg(ctx, pedido.profissionalId, comando.aceitar ? `O cliente aceitou o ajuste do pedido ${pedido.id}.` : `O cliente recusou o ajuste do pedido ${pedido.id}. Siga apenas o acordo anterior.`);
        return;
      }
      if (!podeResponder(ctx, pedido, proposta, pedido.clienteId)) return;
      if (comando.aceitar && proposta.estado === "enviada" && proposta.validaAte > ctx.agora && !vagaDaPropostaLivre(ctx, pedido, proposta)) {
        propostas.expirarProposta(proposta, ctx.agora);
        ze(ctx, "O horário da proposta ficou indisponível. Quer propor outro?");
        return;
      }
      const item = pessoa(ctx, pedido.profissionalId);
      const resposta = propostas.responder(ctx.s, { propostaId: proposta.id, contaId: pedido.clienteId, aceitar: comando.aceitar === true, em: ctx.agora });
      if (!resposta.ok) {
        ze(ctx, resposta.motivo === "expirada" ? "Essa proposta venceu. Se quiser, me diga outro valor." : "Essa proposta não está mais aberta.");
        return;
      }
      if (comando.aceitar) {
        const combinado = combinar(ctx, pedido, proposta);
        proMsg(ctx, item.id, `${capitalizar(nomeClienteDoPedido(ctx, pedido))} aceitou ${reais(proposta.maoDeObra)}.`);
        if (combinado.estado === "pending") aceitarPeloProfissional(ctx, combinado);
        else mensagemAceite(ctx, combinado);
        return;
      }
      eventos.registrar(ctx.s, { tipo: "proposta_respondida", pedidoId: pedido.id, revisaoId: proposta.id, para: "recusada",
        papel: "cliente", origem: "participante", emReal: ctx.agoraReal, emDemo: ctx.agora });
      proMsg(ctx, item.id, `${capitalizar(nomeClienteDoPedido(ctx, pedido))} não aceitou ${reais(proposta.maoDeObra)}.`);
      zeBotoes(ctx, `Tudo bem. A estimativa continua ${reais(Math.round(pedido.estimativa * 100))}. Quer seguir assim ou ver outras opções?`, [
        { titulo: "Seguir assim", comando: { tipo: "seguir_estimativa" } },
        { titulo: "Ver outras opções", comando: { tipo: "ver_outras" } },
      ], vinculoPedido(pedido, ["pending", "accepted", "countered"]));
    }

    /*
     * Modo individual: responde pela outra parte, se houver proposta aberta para
     * ela. Devolve true quando respondeu.
     */
    function simular(ctx, pedido) {
      const vigente = propostas.vigente(ctx.s, pedido.id);
      if (!vigente || vigente.finalidade === "horario" || vigente.validaAte <= ctx.agora) return false;
      const referencia = Math.round((pessoa(ctx, pedido.profissionalId) || {}).precoReferencia || pedido.estimativa) * 100;
      if (vigente.autorPapel === "cliente") {
        const decisao = politica(vigente.maoDeObra, referencia);
        if (decisao.acao === "contrapor" && propostas.revisoesUsadas(ctx.s, pedido.id) >= propostas.MAX_REVISOES) decisao.acao = "recusar";
        if (decisao.acao === "contrapor") {
          // A contraproposta substitui a anterior ao ser enviada, como na resposta manual.
          proContrapoe(ctx, pedido, decisao.valor, vigente.id, "automacao");
        } else {
          proResponde(ctx, pedido, { propostaId: vigente.id, acao: decisao.acao }, "automacao");
        }
        return true;
      }
      return false;
    }

    return { enviar, valorProposto, clientePropoe, proResponde, proContrapoe, clienteResponde, simular, retomar };
  }

  const negociacao = { criar, valorProposto, negociavel, consultaComercial, condicoes, resumoTermos, resumoData, politica };
  SeuZe.conversaNegociacao = negociacao;
  if (typeof module === "object" && module.exports) module.exports = negociacao;
})(globalThis);
