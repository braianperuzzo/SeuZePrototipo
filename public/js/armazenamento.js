"use strict";

/*
 * Persistência local transacional da V5 (D5). Único arquivo do protótipo
 * que usa armazenamento do navegador:
 * - IndexedDB, banco "seuze": um registro por rodada (ambiente de avaliação),
 *   gravado numa única transação readwrite com conferência de revisão
 *   (compare-and-set). Se outra aba gravou antes, a gravação é recusada e a
 *   aba recebe o estado atual para recarregar. BroadcastChannel só avisa.
 * - sessionStorage: identificador da aba, seleção de perfis e escolhas estruturadas do cadastro.
 * - localStorage: só para ler e apagar a chave da V4 na migração.
 *
 * Nada é gravado sem passar por limpar(), uma lista positiva de campos:
 * nunca mensagens, áudio, fotos, endereços blob, coordenadas, senhas, códigos
 * de recuperação em claro, descrições livres de ocorrência ou comentários.
 * Sem IndexedDB, o protótipo funciona só em memória e avisa antes de começar.
 *
 * Isto não é segurança de produção: quem controla o aparelho controla os dados.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const catalogo = dep("catalogo", "./data/catalogo.js");
  const contasDemo = dep("contasDemo", "./data/contas-demo.js");
  const flows = dep("flows", "./flows.js");
  const eventos = dep("eventos", "./negocio/eventos.js");

  const BANCO = "seuze";
  const VERSAO = 2;
  const CHAVE_V4 = "seuze.v4";
  const CHAVES_ANTIGAS = Object.freeze(["seuze.v3", CHAVE_V4]);
  const RODADA_PADRAO = "R0001";
  const TEMAS = Object.freeze(["claro", "escuro", "auto"]);
  const CHAVES_RAIZ = Object.freeze(["versao", "revisao", "rodada", "aparelho", "contas", "enderecos", "pedidos", "agenda", "propostas", "financeiro", "assinaturas", "ocorrencias", "avaliacoes", "eventos", "eventosPerdidos", "avisos", "seqs"]);
  const ESTADOS = Object.freeze(["draft", "selected", "pending", "countered", "accepted", "declined", "reserved", "completed", "cancelled"]);
  const MOTIVOS_RECUSA = Object.freeze(["Sem agenda", "Fora da minha região", "Não faço esse serviço", "Outro"]);
  // Identificadores e códigos: sem espaço, o que impede texto livre.
  const CODIGO = /^[A-Za-z0-9_:.-]{1,48}$/;
  const DIA = /^\d{4}-\d{2}-\d{2}$/;
  const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
  const MES = /^\d{4}-\d{2}$/;
  const BASE64 = /^[A-Za-z0-9+/=]{8,128}$/;
  // Nome digitado no cadastro (fictício, orientado na tela): letras, espaço, apóstrofo e hífen.
  const NOME = /^(?=.{2,60}$)\p{L}[\p{L}' -]*$/u;
  const EMAIL = /^[^\s@]{1,64}@[^\s@.]+(\.[^\s@.]+)+$/;
  // Texto curto de endereço de demonstração (bairro, apelido, complemento).
  const TEXTO_CURTO = /^[\p{L}\p{N} ',.ºª°/-]{1,60}$/u;

  const ehNumero = (valor) => typeof valor === "number" && Number.isFinite(valor);
  const ehInteiro = (valor) => Number.isSafeInteger(valor);
  const ehCodigo = (valor) => typeof valor === "string" && CODIGO.test(valor);
  const cod = (valor) => (ehCodigo(valor) ? valor : null);
  const num = (valor) => (ehNumero(valor) ? valor : null);
  const textoCurto = (valor, max = 60) => (typeof valor === "string" && valor.length <= max && TEXTO_CURTO.test(valor) ? valor : null);
  const entre = (valor, lista, padrao) => (lista.includes(valor) ? valor : padrao);

  function codigos(lista, teste = ehCodigo, limite = 40) {
    return Array.isArray(lista) ? lista.filter(teste).slice(0, limite) : [];
  }

  function mapa(objeto, limpador, limite = 2000) {
    const resultado = {};
    if (!objeto || typeof objeto !== "object") return resultado;
    for (const [chave, valor] of Object.entries(objeto).slice(-limite)) {
      if (!ehCodigo(chave)) continue;
      const limpo = limpador(valor);
      if (limpo) resultado[chave] = limpo;
    }
    return resultado;
  }

  function limparVaga(vaga) {
    if (!vaga || typeof vaga !== "object") return null;
    if (!ehCodigo(vaga.profissionalId) || !DIA.test(vaga.dia) || !HORA.test(vaga.hora) || !ehNumero(vaga.inicio)) return null;
    return {
      profissionalId: vaga.profissionalId, dia: vaga.dia, hora: vaga.hora, inicio: vaga.inicio, fim: num(vaga.fim),
      periodo: entre(vaga.periodo, ["manha", "tarde"], null),
      acrescimoData: ehInteiro(vaga.acrescimoData) && vaga.acrescimoData > 0 ? vaga.acrescimoData : 0,
      sabado: typeof vaga.sabado === "boolean" ? vaga.sabado : null, domingo: typeof vaga.domingo === "boolean" ? vaga.domingo : null,
      classeData: entre(vaga.classeData, ["sabado", "domingo", "feriado"], null), feriado: entre(vaga.feriado, ["desconhecido", "ficticio"], null),
    };
  }

  function limparQuando(quando) {
    const resultado = { dia: null, periodo: null, depoisDe: null, antesDe: null, horario: null };
    if (!quando || typeof quando !== "object") return resultado;
    if (DIA.test(quando.dia || "")) resultado.dia = quando.dia;
    resultado.periodo = entre(quando.periodo, ["manha", "tarde", "noite"], null);
    for (const campo of ["depoisDe", "antesDe", "horario"]) if (HORA.test(quando[campo] || "")) resultado[campo] = quando[campo];
    return resultado;
  }

  function detalheValido(codigo) {
    if (typeof codigo !== "string") return false;
    if (codigo.startsWith("lugar:")) return Boolean(catalogo.lugares[codigo.slice(6)]);
    if (codigo.startsWith("mais:")) return Boolean(catalogo.problema(codigo.slice(5)));
    return ["sem_parar", "pingando", "casa_toda", "um_ponto", "recorrente", "material_comprado", "umidade", "aquecendo", "mancha_molhada", "mancha_seca"].includes(codigo);
  }

  function limparReservaAnterior(reserva) {
    const vaga = limparVaga(reserva?.vaga);
    if (!vaga) return null;
    return { vaga, acordoId: cod(reserva.acordoId), preferencia: limparQuando(reserva.preferencia), estimativa: num(reserva.estimativa), valorAcordado: num(reserva.valorAcordado) };
  }

  function limparPedido(pedido) {
    if (!pedido || typeof pedido !== "object" || !ehCodigo(pedido.id) || !ESTADOS.includes(pedido.estado)) return null;
    if (pedido.problemaId && !catalogo.problema(pedido.problemaId)) return null;
    if (pedido.categoria && !catalogo.categorias[pedido.categoria]) return null;
    return {
      id: pedido.id,
      chave: cod(pedido.chave),
      clienteId: cod(pedido.clienteId),
      profissionalId: cod(pedido.profissionalId),
      versao: ehInteiro(pedido.versao) && pedido.versao > 0 ? pedido.versao : 1,
      estado: pedido.estado,
      exigeSinal: pedido.exigeSinal === true,
      ofertasAnteriores: (Array.isArray(pedido.ofertasAnteriores) ? pedido.ofertasAnteriores : []).flatMap((oferta) => {
        if (!oferta || !catalogo.regioes[oferta.regiao] || !ehInteiro(oferta.versao) || !ehNumero(oferta.em)) return [];
        const opcoes = (Array.isArray(oferta.opcoes) ? oferta.opcoes : []).slice(0, 3).flatMap((item) => {
          const vaga = limparVaga(item?.vaga);
          return vaga && ehNumero(item.estimativa) ? [{ vaga, estimativa: item.estimativa }] : [];
        });
        return opcoes.length ? [{ versao: oferta.versao, regiao: oferta.regiao, em: oferta.em, opcoes }] : [];
      }),
      problemaId: pedido.problemaId || null,
      categoria: pedido.categoria || null,
      detalhes: codigos(pedido.detalhes, detalheValido, 8),
      tipo: catalogo.tipos[pedido.tipo] ? pedido.tipo : null,
      urgencia: entre(pedido.urgencia, ["urgente", "normal"], null),
      regiao: pedido.regiao && catalogo.regioes[pedido.regiao] ? pedido.regiao : null,
      bairro: textoCurto(pedido.bairro, 40),
      enderecoId: cod(pedido.enderecoId),
      quando: limparQuando(pedido.quando),
      vaga: limparVaga(pedido.vaga),
      vagaProposta: limparVaga(pedido.vagaProposta),
      estimativa: num(pedido.estimativa),
      valorAcordado: num(pedido.valorAcordado), acordoId: cod(pedido.acordoId),
      valorFinal: num(pedido.valorFinal),
      fotos: ehInteiro(pedido.fotos) && pedido.fotos >= 0 ? Math.min(pedido.fotos, 3) : 0,
      audios: ehInteiro(pedido.audios) && pedido.audios >= 0 ? Math.min(pedido.audios, 10) : 0,
      avaliacao: ehInteiro(pedido.avaliacao) && pedido.avaliacao >= 1 && pedido.avaliacao <= 5 ? pedido.avaliacao : null,
      recusas: codigos(pedido.recusas),
      profissionalAnterior: cod(pedido.profissionalAnterior),
      remarcacao: pedido.remarcacao === true,
      reservaAnterior: limparReservaAnterior(pedido.reservaAnterior),
      motivoRecusa: entre(pedido.motivoRecusa, MOTIVOS_RECUSA, null),
      problemaRelatado: pedido.problemaRelatado === true,
      realizacaoConfirmada: pedido.realizacaoConfirmada === true,
      historicoV4: pedido.historicoV4 === true,
      clienteRemovido: pedido.clienteRemovido === true,
      profissionalRemovido: pedido.profissionalRemovido === true,
      localizacaoCompartilhada: pedido.localizacaoCompartilhada === true,
      origemPedido: entre(pedido.origemPedido, ["texto", "audio", "toque", "recontratacao"], null),
      eventos: Array.isArray(pedido.eventos)
        ? pedido.eventos.filter((evento) => evento && ehCodigo(evento.tipo) && ehNumero(evento.em) && ehCodigo(evento.por))
          .slice(-60).map((evento) => ({ tipo: evento.tipo, em: evento.em, por: evento.por }))
        : [],
      criadoEm: num(pedido.criadoEm),
      atualizadoEm: num(pedido.atualizadoEm),
    };
  }

  // Credencial derivada (senha ou código de recuperação): nunca o segredo em claro.
  function limparCredencial(credencial) {
    if (!credencial || typeof credencial !== "object") return null;
    if (!ehInteiro(credencial.versao) || !ehInteiro(credencial.iteracoes) || !BASE64.test(credencial.sal || "") || !BASE64.test(credencial.verificador || "")) return null;
    return { versao: credencial.versao, iteracoes: credencial.iteracoes, sal: credencial.sal, verificador: credencial.verificador };
  }

  function limparSessaoConta(sessao) {
    if (!sessao || !ehNumero(sessao.criadaEm)) return null;
    return {
      criadaEm: sessao.criadaEm, expiraEm: num(sessao.expiraEm), lembrar: sessao.lembrar === true,
      abaId: cod(sessao.abaId), encerrada: sessao.encerrada === true,
    };
  }

  // Os demais nomes alterados na V6-01 pertencem às personas dos roteiros.
  const nomesDeFabricaAntigos = { helena: "Helena Krause", otavio: "Otávio Lemos", ana: "Ana Ribeiro", rita: "Rita Souto" };

  function limparConta(conta) {
    if (!conta || typeof conta !== "object" || !ehCodigo(conta.id) || !["cliente", "profissional"].includes(conta.tipo)) return null;
    if (!contasDemo.perfis[conta.perfilDemo] || contasDemo.contaIdDe(conta.perfilDemo) !== conta.id) return null;
    if (typeof conta.nome !== "string" || !NOME.test(conta.nome)) return null;
    // Conta de convidado (navegador sem Web Crypto) fica só na memória da aba.
    if (conta.convidado === true) return null;
    const resultado = {
      id: conta.id, tipo: conta.tipo, perfilDemo: conta.perfilDemo, nome: conta.nome, dadosDigitados: conta.dadosDigitados === true,
      email: typeof conta.email === "string" && conta.email.length <= 120 && EMAIL.test(conta.email) ? conta.email : null,
      regiao: conta.regiao && catalogo.regioes[conta.regiao] ? conta.regiao : null,
      enderecoPadraoId: cod(conta.enderecoPadraoId),
      preferencias: { periodo: entre(conta.preferencias && conta.preferencias.periodo, ["manha", "tarde"], null) },
      lembrarPreferencias: conta.lembrarPreferencias === true,
      credencial: limparCredencial(conta.credencial),
      recuperacao: limparCredencial(conta.recuperacao),
      consentimento: conta.consentimento && ehInteiro(conta.consentimento.versao) && ehNumero(conta.consentimento.em) ? { versao: conta.consentimento.versao, em: conta.consentimento.em } : null,
      fabrica: conta.fabrica === true,
      sessao: limparSessaoConta(conta.sessao),
      tentativas: ehInteiro(conta.tentativas) ? Math.max(0, Math.min(conta.tentativas, 10)) : 0,
      bloqueadaAte: num(conta.bloqueadaAte),
      criadaEm: num(conta.criadaEm),
    };
    const antigo = nomesDeFabricaAntigos[conta.perfilDemo];
    if (resultado.fabrica && !resultado.dadosDigitados && antigo && resultado.nome === antigo) {
      resultado.nome = contasDemo.perfis[conta.perfilDemo].conta.nome;
    }
    if (conta.tipo === "profissional") {
      const p = conta.profissional || {};
      if (!ehCodigo(p.id)) return null;
      const situacao = entre(p.situacao, ["em_analise", "aprovado", "pendencia", "rejeitado", "suspenso", "inativo"], "em_analise");
      resultado.profissional = {
        id: p.id,
        situacao,
        identidadeVerificada: situacao === "aprovado" && p.identidadeVerificada === true,
        catalogo: p.catalogo === true,
        areas: codigos(p.areas, (valor) => Boolean(catalogo.categorias[valor])),
        especialidades: codigos(p.especialidades, (valor) => Boolean(catalogo.especialidades[valor])),
        regioes: codigos(p.regioes, (valor) => Boolean(catalogo.regioes[valor])),
        dias: Array.isArray(p.dias) ? p.dias.filter((dia) => ehInteiro(dia) && dia >= 0 && dia <= 6) : [],
        periodos: codigos(p.periodos, (valor) => ["manha", "tarde"].includes(valor)),
        valorBase: ehInteiro(p.valorBase) && p.valorBase >= 80 && p.valorBase <= 400 ? p.valorBase : null,
        motivoSituacao: cod(p.motivoSituacao),
        historicoSituacao: Array.isArray(p.historicoSituacao)
          ? p.historicoSituacao.filter((item) => item && ehCodigo(item.situacao) && ehNumero(item.em)).slice(-20)
            .map((item) => ({ situacao: item.situacao, em: item.em, autor: cod(item.autor), motivo: cod(item.motivo) }))
          : [],
      };
    }
    return resultado;
  }

  function limparEndereco(endereco) {
    if (!endereco || !ehCodigo(endereco.id) || !ehCodigo(endereco.titularId) || !catalogo.regioes[endereco.municipioId]) return null;
    return {
      id: endereco.id, titularId: endereco.titularId, alias: textoCurto(endereco.alias, 30) || "Endereço", municipioId: endereco.municipioId,
      bairro: textoCurto(endereco.bairro, 40), complemento: textoCurto(endereco.complemento, 60),
      origem: entre(endereco.origem, ["manual", "dispositivo", "cep", "seed"], "manual"), confirmado: endereco.confirmado === true,
      favorito: endereco.favorito === true,
    };
  }

  // Comando pendente de autenticação: só tipos e códigos, sem texto livre.
  function limparValor(valor, profundidade = 0) {
    if (valor === null || typeof valor === "boolean" || ehNumero(valor)) return valor;
    if (typeof valor === "string") return ehCodigo(valor) || DIA.test(valor) || HORA.test(valor) ? valor : undefined;
    if (profundidade < 2 && valor && typeof valor === "object" && !Array.isArray(valor)) {
      const resultado = {};
      for (const [chave, item] of Object.entries(valor).slice(0, 12)) {
        if (!ehCodigo(chave)) continue;
        const limpo = limparValor(item, profundidade + 1);
        if (limpo !== undefined) resultado[chave] = limpo;
      }
      return resultado;
    }
    return undefined;
  }

  function limparPendente(pendente) {
    if (!pendente || typeof pendente !== "object" || !pendente.comando || !ehCodigo(pendente.comando.tipo)) return null;
    const comando = limparValor(pendente.comando);
    if (["propor_valor_texto", "pro_contraproposta"].includes(comando.tipo) && pendente.comando.termos) {
      const termos = pendente.comando.termos;
      comando.termos = { diagnostico: termos.diagnostico === true, itens: Object.fromEntries(
        ["materiais", "deslocamento", "adicionais", "desconto"].filter(k => ehInteiro(termos.itens?.[k]) && termos.itens[k] >= 0)
          .map(k => [k, termos.itens[k]])) };
    }
    const campo = { alterar_reservado: "patch", alterar_campos: "campos" }[comando.tipo];
    const preferencia = campo && pendente.comando[campo]?.preferencia;
    if (preferencia && comando[campo]) {
      comando[campo].preferencia = Object.fromEntries(Object.entries(limparQuando(preferencia))
        .filter(([nome]) => Object.hasOwn(preferencia, nome)));
    }
    return {
      comando, contaId: cod(pendente.contaId), pedidoId: cod(pendente.pedidoId),
      versaoPedido: ehInteiro(pendente.versaoPedido) ? pendente.versaoPedido : null, criadoEm: ehNumero(pendente.criadoEm) ? pendente.criadoEm : 0,
      estadoPedido: entre(pendente.estadoPedido, ESTADOS, null),
      flowToken: cod(pendente.flowToken),
      proposito: cod(pendente.proposito), operacao: cod(pendente.operacao),
    };
  }

  function limparAparelho(aparelho) {
    const resultado = {
      perfilCliente: "bruno", perfilProfissional: "lia", perspectiva: "cliente", relogio: null, pendentes: {}, materializados: [], seq: { pedido: 0 },
      tema: "auto", atendimentoId: null, modo: "moderado", automacao: true,
    };
    if (!aparelho || typeof aparelho !== "object") return resultado;
    if (contasDemo.perfis[aparelho.perfilCliente] && contasDemo.perfis[aparelho.perfilCliente].tipo === "cliente") resultado.perfilCliente = aparelho.perfilCliente;
    if (contasDemo.perfis[aparelho.perfilProfissional] && contasDemo.perfis[aparelho.perfilProfissional].tipo === "profissional") resultado.perfilProfissional = aparelho.perfilProfissional;
    resultado.perspectiva = entre(aparelho.perspectiva, ["cliente", "profissional", "operacao"], "cliente");
    const relogio = aparelho.relogio;
    if (relogio && ["real", "url", "cenario"].includes(relogio.modo) && ehNumero(relogio.agoraMs) && (relogio.origem === null || ehCodigo(relogio.origem))) {
      resultado.relogio = { modo: relogio.modo, origem: relogio.origem, agoraMs: relogio.agoraMs, deslocamentoMs: ehNumero(relogio.deslocamentoMs) ? relogio.deslocamentoMs : 0 };
    }
    resultado.pendentes = mapa(aparelho.pendentes, limparPendente, 50);
    resultado.materializados = codigos(aparelho.materializados, (valor) => Boolean(contasDemo.perfis[valor]), contasDemo.ordem.length);
    if (aparelho.seq && ehInteiro(aparelho.seq.pedido) && aparelho.seq.pedido >= 0) resultado.seq.pedido = aparelho.seq.pedido;
    resultado.tema = entre(aparelho.tema, TEMAS, "auto");
    resultado.atendimentoId = cod(aparelho.atendimentoId);
    resultado.modo = entre(aparelho.modo, ["individual", "moderado"], "moderado");
    if (typeof aparelho.automacao === "boolean") resultado.automacao = aparelho.automacao;
    return resultado;
  }

  function limparAgenda(agenda) {
    const resultado = { ajustes: {}, ocupadas: [] };
    if (!agenda || typeof agenda !== "object") return resultado;
    resultado.ajustes = mapa(agenda.ajustes, (ajuste) => (ajuste && typeof ajuste === "object" ? {
      dias: Array.isArray(ajuste.dias) ? ajuste.dias.filter((dia) => ehInteiro(dia) && dia >= 0 && dia <= 6) : null,
      periodos: Array.isArray(ajuste.periodos) ? ajuste.periodos.filter((valor) => ["manha", "tarde"].includes(valor)) : null,
      datasEspeciais: Object.fromEntries(["sabado", "domingo", "feriado"].flatMap((classe) => {
        const regra = ajuste.datasEspeciais?.[classe];
        if (["indisponivel", "normal"].includes(regra?.modo)) return [[classe, { modo: regra.modo, valor: 0 }]];
        if (regra?.modo === "acrescimo" && ehInteiro(regra.valor) && regra.valor > 0) return [[classe, { modo: regra.modo, valor: regra.valor }]];
        return [];
      })),
      inativo: ajuste.inativo === true,
      semanas: ehInteiro(ajuste.semanas) ? Math.min(Math.max(ajuste.semanas, 1), 8) : null,
      emLote: ajuste.emLote === true,
      lote: ajuste.lote && DIA.test(ajuste.lote.de) && DIA.test(ajuste.lote.ate) && Array.isArray(ajuste.lote.dias) && Array.isArray(ajuste.lote.periodos) ? {
        de: ajuste.lote.de, ate: ajuste.lote.ate, dias: ajuste.lote.dias.filter((d) => ehInteiro(d) && d >= 1 && d <= 6),
        periodos: ajuste.lote.periodos.filter((v) => ["manha", "tarde"].includes(v)),
      } : null,
    } : null), 200);
    if (Array.isArray(agenda.ocupadas)) {
      resultado.ocupadas = agenda.ocupadas.filter((item) => item && ehCodigo(item.profissionalId) && ehNumero(item.inicio))
        .slice(-80).map((item) => ({ profissionalId: item.profissionalId, inicio: item.inicio, fim: num(item.fim) }));
    }
    return resultado;
  }

  function limparProposta(p) {
    if (!p || !ehCodigo(p.id) || !ehCodigo(p.pedidoId) || !ehInteiro(p.maoDeObra)) return null;
    return {
      id: p.id, pedidoId: p.pedidoId, finalidade: entre(p.finalidade, ["condicoes", "horario", "ajuste_execucao"], "condicoes"), rev: ehInteiro(p.rev) ? p.rev : 0, parentId: cod(p.parentId),
      composicao: limparComposicao(p.composicao),
      termos: p.termos ? { diagnostico: p.termos.diagnostico === true,
        itens: Object.fromEntries(["materiais", "deslocamento", "adicionais", "desconto"].filter((k) => ehInteiro(p.termos.itens?.[k]) && p.termos.itens[k] >= 0).map((k) => [k, p.termos.itens[k]])) } : null,
      autorPapel: entre(p.autorPapel, ["cliente", "profissional"], "cliente"), autorId: cod(p.autorId), destinatarioId: cod(p.destinatarioId),
      maoDeObra: p.maoDeObra, vaga: limparVaga(p.vaga), criadaEm: ehNumero(p.criadaEm) ? p.criadaEm : 0, validaAte: ehNumero(p.validaAte) ? p.validaAte : 0,
      estado: entre(p.estado, ["enviada", "aceita", "recusada", "expirada", "substituida", "retirada"], "retirada"),
      origem: entre(p.origem, ["participante", "automacao", "coordenador", "seed"], "participante"), respondidaEm: num(p.respondidaEm),
    };
  }

  function limparComposicao(c) {
    if (!c || !c.itens) return null;
    const itens = {};
    for (const rubrica of ["maoDeObra", "deslocamento", "adicionais", "materiais", "desconto"]) itens[rubrica] = ehInteiro(c.itens[rubrica]) ? c.itens[rubrica] : 0;
    const inteiro = (valor) => (ehInteiro(valor) ? valor : 0);
    return { itens, base: inteiro(c.base), total: inteiro(c.total), comissao: inteiro(c.comissao), liquido: inteiro(c.liquido), reembolso: itens.materiais };
  }

  function limparFinanceiro(fin) {
    const vazio = { seq: 0, fechamentos: {}, preReservas: {}, obrigacoes: {}, cobrancas: {}, lancamentos: [], repasses: {}, estornos: {}, divergencias: {}, eventosProcessados: [] };
    if (!fin || typeof fin !== "object") return vazio;
    return {
      seq: ehInteiro(fin.seq) ? fin.seq : 0,
      fechamentos: mapa(fin.fechamentos, (f) => (f && ehCodigo(f.id) && ehCodigo(f.pedidoId) ? {
        id: f.id, pedidoId: f.pedidoId, profissionalId: cod(f.profissionalId), clienteId: cod(f.clienteId), rev: ehInteiro(f.rev) ? f.rev : 1,
        composicao: limparComposicao(f.composicao), composicaoAcordada: limparComposicao(f.composicaoAcordada), acordado: ehInteiro(f.acordado) ? f.acordado : null,
        estado: entre(f.estado, ["declarado", "aprovado", "contestado", "substituido", "proposta", "recusada"], "declarado"),
        declaradoEm: num(f.declaradoEm), quitacaoEm: num(f.quitacaoEm), lembradoEm: num(f.lembradoEm), aprovadoEm: num(f.aprovadoEm), contestadoEm: num(f.contestadoEm), motivoContestacao: cod(f.motivoContestacao),
        acordoId: cod(f.acordoId), anteriorId: cod(f.anteriorId), conclusaoEm: num(f.conclusaoEm), aprovadoPor: cod(f.aprovadoPor), obrigacaoFechamentoId: cod(f.obrigacaoFechamentoId),
        autor: entre(f.autor, ["profissional", "operador"], null), autorId: cod(f.autorId), justificativa: cod(f.justificativa),
        aceitouNovasCondicoes: f.aceitouNovasCondicoes === true,
        respostaProfissional: f.respostaProfissional && ehCodigo(f.respostaProfissional.autorId)
          ? { autorId: f.respostaProfissional.autorId, aceitar: f.respostaProfissional.aceitar === true, em: num(f.respostaProfissional.em) } : null,
        competencia: MES.test(f.competencia || "") ? f.competencia : null,
      } : null), Infinity),
      preReservas: mapa(fin.preReservas, (h) => (h && ehCodigo(h.id) && ehCodigo(h.pedidoId) && ehCodigo(h.obrigacaoId) && limparVaga(h.vaga) ? {
        id: h.id, pedidoId: h.pedidoId, propostaId: cod(h.propostaId), obrigacaoId: h.obrigacaoId, cobrancaId: cod(h.cobrancaId),
        pagadorId: cod(h.pagadorId), profissionalId: cod(h.profissionalId), versaoPedido: num(h.versaoPedido), composicao: limparComposicao(h.composicao),
        vaga: limparVaga(h.vaga), criadaEm: num(h.criadaEm), venceEm: num(h.venceEm), encerradaEm: num(h.encerradaEm),
        estado: entre(h.estado, ["vigente", "expirada", "cancelada", "confirmada"], "cancelada"),
      } : null), Infinity),
      obrigacoes: mapa(fin.obrigacoes, (o) => (o && ehCodigo(o.id) && ehCodigo(o.objetoId) && ehInteiro(o.valor) && o.valor > 0
        && ["sinal", "saldo", "assinatura"].includes(o.finalidade) && o.moeda === "BRL" ? {
          id: o.id, objetoId: o.objetoId, finalidade: o.finalidade, revisaoId: cod(o.revisaoId), valor: o.valor, moeda: o.moeda,
          pagadorId: cod(o.pagadorId), recebedorId: cod(o.recebedorId), criadaEm: num(o.criadaEm),
        } : null), Infinity),
      cobrancas: mapa(fin.cobrancas, (c) => (c && ehCodigo(c.id) && ehCodigo(c.objetoId) && ehInteiro(c.valor) ? {
        id: c.id, finalidade: entre(c.finalidade, ["servico", "assinatura", "sinal"], "servico"), objetoId: c.objetoId, fechamentoId: cod(c.fechamentoId), obrigacaoId: cod(c.obrigacaoId),
        transacaoId: cod(c.transacaoId), meio: entre(c.meio, ["pix", "cartao"], null),
        valor: c.valor, pagadorId: cod(c.pagadorId), recebedorId: cod(c.recebedorId), tentativa: ehInteiro(c.tentativa) ? c.tentativa : 1,
        estado: entre(c.estado, ["pendente", "confirmada", "liquidada", "falhou", "expirada", "cancelada", "estornada"], "cancelada"),
        codigo: cod(c.codigo), criadaEm: num(c.criadaEm), venceEm: num(c.venceEm), solicitadaEm: num(c.solicitadaEm), confirmadaEm: num(c.confirmadaEm),
        liquidadaEm: num(c.liquidadaEm), eventoProvedorId: cod(c.eventoProvedorId), invalidadaEm: num(c.invalidadaEm),
      } : null), Infinity),
      lancamentos: Array.isArray(fin.lancamentos)
        ? fin.lancamentos.filter((l) => l && ehCodigo(l.id) && ehCodigo(l.tipo) && ehInteiro(l.valor) && MES.test(l.competencia || "")).map((l) => ({
          id: l.id, tipo: l.tipo, valor: l.valor, competencia: l.competencia, data: num(l.data), pedidoId: cod(l.pedidoId), assinaturaId: cod(l.assinaturaId),
          fechamentoId: cod(l.fechamentoId), cobrancaId: cod(l.cobrancaId), repasseId: cod(l.repasseId), estornoId: cod(l.estornoId),
          obrigacaoId: cod(l.obrigacaoId), transacaoId: cod(l.transacaoId),
          contaId: cod(l.contaId), revertido: l.revertido === true, reverteId: cod(l.reverteId),
        }))
        : [],
      repasses: mapa(fin.repasses, (r) => (r && ehCodigo(r.id) && ehCodigo(r.pedidoId) && ehInteiro(r.valor) ? {
        id: r.id, pedidoId: r.pedidoId, cobrancaId: cod(r.cobrancaId), cobrancasIds: codigos(r.cobrancasIds, ehCodigo, Infinity), profissionalId: cod(r.profissionalId), valor: r.valor,
        estado: entre(r.estado, ["aguardando_liquidacao", "pendente", "bloqueado", "confirmado", "falhou", "cancelado"], "pendente"),
        bloqueado: r.bloqueado === true, motivoBloqueio: cod(r.motivoBloqueio), liberavelEm: num(r.liberavelEm), confirmadoEm: num(r.confirmadoEm),
        solicitadoEm: num(r.solicitadoEm),
        canceladoEm: num(r.canceladoEm), tentativas: ehInteiro(r.tentativas) ? r.tentativas : 0,
      } : null), Infinity),
      estornos: mapa(fin.estornos, (e) => (e && ehCodigo(e.id) && ehCodigo(e.cobrancaId) ? {
        id: e.id, cobrancaId: e.cobrancaId, pedidoId: cod(e.pedidoId), valor: ehInteiro(e.valor) ? e.valor : 0, solicitanteId: cod(e.solicitanteId), motivo: cod(e.motivo),
        estado: entre(e.estado, ["em_analise", "aprovado", "indeferido", "estornado", "encaminhado", "falhou"], "em_analise"), solicitadoEm: num(e.solicitadoEm),
        ajusteId: cod(e.ajusteId), divergenciaId: cod(e.divergenciaId), transacaoId: cod(e.transacaoId), meio: entre(e.meio, ["pix", "cartao"], null),
        tentativas: ehInteiro(e.tentativas) ? e.tentativas : 0,
        alocacao: e.alocacao ? Object.fromEntries(["maoDeObra", "deslocamento", "adicionais", "materiais", "desconto"]
          .filter((r) => ehInteiro(e.alocacao[r]) && e.alocacao[r] > 0).map((r) => [r, e.alocacao[r]])) : null,
        decididoEm: num(e.decididoEm), estornadoEm: num(e.estornadoEm),
        decisao: e.decisao && ehCodigo(e.decisao.autor) ? { autor: e.decisao.autor, fundamento: cod(e.decisao.fundamento) } : null,
      } : null), Infinity),
      divergencias: mapa(fin.divergencias, (d) => (d && ehCodigo(d.id) && ehCodigo(d.tipo) ? {
        id: d.id, tipo: d.tipo, estado: entre(d.estado, ["aberta", "resolvida"], "aberta"), cobrancaId: cod(d.cobrancaId), objetoId: cod(d.objetoId),
        valor: ehInteiro(d.valor) ? d.valor : null, repasseId: cod(d.repasseId), eventoId: cod(d.eventoId), em: num(d.em), estadoCobranca: cod(d.estadoCobranca),
        transacaoId: cod(d.transacaoId), moeda: cod(d.moeda),
      } : null), Infinity),
      eventosProcessados: codigos(fin.eventosProcessados, ehCodigo, Infinity),
      bloqueiosPedido: mapa(fin.bloqueiosPedido, (ativo) => ativo === true ? true : null),
    };
  }

  function limparAssinaturas(estado) {
    const resultado = { seq: 0, lista: {} };
    if (!estado || typeof estado !== "object") return resultado;
    resultado.coortes = mapa(estado.coortes, (c) => !c || !ehNumero(c.desde) || !ehNumero(c.ate) ? null : {
      desde: c.desde, ate: c.ate, elegiveis: codigos(c.elegiveis, ehCodigo, Infinity), expostos: codigos(c.expostos, ehCodigo, Infinity),
      primeirosObservados: codigos(c.primeirosObservados, ehCodigo, Infinity)
    }, Infinity);
    resultado.seq = ehInteiro(estado.seq) ? estado.seq : 0;
    resultado.lista = mapa(estado.lista, (a) => (a && ehCodigo(a.id) && ehCodigo(a.profissionalId) ? {
      id: a.id, profissionalId: a.profissionalId, plano: "pro", valor: ehInteiro(a.valor) ? a.valor : 0, ciclo: ehInteiro(a.ciclo) ? a.ciclo : 1,
      estado: entre(a.estado, ["aguardando_pagamento", "ativa", "cancelamento_agendado", "expirada", "desistida"], "expirada"),
      criadaEm: num(a.criadaEm), inicioPrevisto: num(a.inicioPrevisto), inicio: num(a.inicio), fim: num(a.fim), pagaEm: num(a.pagaEm), canceladaEm: num(a.canceladaEm),
      cobrancaId: cod(a.cobrancaId), anteriorId: cod(a.anteriorId),
    } : null), Infinity);
    return resultado;
  }

  // Ocorrências: sem a descrição livre (fica só na memória da conversa).
  function limparOcorrencia(o) {
    if (!o || !ehCodigo(o.id) || !/^ZT-\d{4}-\d{4}$/.test(o.protocolo || "")) return null;
    return {
      id: o.id, protocolo: o.protocolo, pedidoId: cod(o.pedidoId), autorId: cod(o.autorId),
      autorPapel: entre(o.autorPapel, ["cliente", "profissional", "operador"], "cliente"), partes: codigos(o.partes, ehCodigo, 4),
      motivo: cod(o.motivo) || "outro", acaoEsperada: cod(o.acaoEsperada),
      status: entre(o.status, ["aberta", "em_analise", "aguardando_parte", "aguardando_provedor", "resolvida"], "aberta"),
      bloqueios: { cobranca: Boolean(o.bloqueios && o.bloqueios.cobranca), repasse: Boolean(o.bloqueios && o.bloqueios.repasse) },
      abertaEm: ehNumero(o.abertaEm) ? o.abertaEm : 0, atualizadaEm: ehNumero(o.atualizadaEm) ? o.atualizadaEm : 0, proximoPasso: cod(o.proximoPasso),
      contestadaId: cod(o.contestadaId), revisaoId: cod(o.revisaoId), motivoValor: cod(o.motivoValor), versao: ehInteiro(o.versao) && o.versao >= 0 ? o.versao : 0,
      lembretes: codigos(o.lembretes, ehCodigo, 80),
      decisao: o.decisao && ehCodigo(o.decisao.codigo) ? { codigo: o.decisao.codigo, autor: cod(o.decisao.autor), autorId: cod(o.decisao.autorId), fundamento: cod(o.decisao.fundamento) || o.decisao.codigo, em: num(o.decisao.em), revisaoId: cod(o.decisao.revisaoId) } : null,
      historico: Array.isArray(o.historico)
        ? o.historico.filter((h) => h && ehNumero(h.em) && ehCodigo(h.status)).slice(-100).map((h) => ({ em: h.em, autor: cod(h.autor), autorId: cod(h.autorId),
          acao: cod(h.acao), fundamento: cod(h.fundamento), decisao: cod(h.decisao), revisaoId: cod(h.revisaoId), status: h.status }))
        : [],
    };
  }

  // Avaliações: nota e moderação, sem comentário livre.
  function limparAvaliacao(a) {
    if (!a || !ehCodigo(a.id) || !ehCodigo(a.pedidoId) || !ehInteiro(a.nota) || a.nota < 1 || a.nota > 5) return null;
    return {
      id: a.id, pedidoId: a.pedidoId, profissionalId: cod(a.profissionalId), clienteId: cod(a.clienteId), nota: a.nota,
      criadaEm: ehNumero(a.criadaEm) ? a.criadaEm : 0, situacao: entre(a.situacao, ["publicada", "em_moderacao", "removida"], "publicada"),
      moderacao: Array.isArray(a.moderacao)
        ? a.moderacao.filter((m) => m && ehCodigo(m.acao) && ehNumero(m.em)).slice(-10).map((m) => ({ acao: m.acao, em: m.em, autor: cod(m.autor), fundamento: cod(m.fundamento) }))
        : [],
    };
  }

  function limparEvento(e) {
    if (!e || !ehCodigo(e.id) || !ehCodigo(e.tipo)) return null;
    return {
      id: e.id, runId: cod(e.runId), scenarioId: cod(e.scenarioId), tipo: e.tipo, pedidoId: cod(e.pedidoId), papel: cod(e.papel), persona: cod(e.persona),
      sabado: typeof e.sabado === "boolean" ? e.sabado : null, domingo: typeof e.domingo === "boolean" ? e.domingo : null,
      feriado: entre(e.feriado, ["ficticio", "desconhecido"], null),
      nota: ehInteiro(e.nota) && e.nota >= 1 && e.nota <= 5 ? e.nota : null,
      versao: e.versao === 2 ? 2 : null, chave: cod(e.chave), contaId: cod(e.contaId), profissionalId: cod(e.profissionalId), clienteId: cod(e.clienteId), ambiente: cod(e.ambiente), build: eventos.identificarBuild(e.build),
      documento: cod(e.documento), relogio: cod(e.relogio),
      participante: entre(e.participante, eventos.PARTICIPANTES, "desconhecido"),
      origem: entre(e.origem, eventos.ORIGENS, "desconhecida"),
      metodo: cod(e.metodo), categoria: cod(e.categoria), municipioId: cod(e.municipioId), de: cod(e.de), para: cod(e.para),
      monotonoMs: num(e.monotonoMs), duracaoMs: num(e.duracaoMs), emReal: num(e.emReal), emDemo: num(e.emDemo), valor: ehInteiro(e.valor) ? e.valor : null,
      revisaoId: cod(e.revisaoId), protocolo: cod(e.protocolo),
      ...Object.fromEntries(Object.keys(eventos.REFERENCIAS).map((chave) => [chave, cod(e[chave])])),
      inicioVigencia: num(e.inicioVigencia), fimVigencia: num(e.fimVigencia),
    };
  }

  function limparRodada(rodada) {
    const base = { runId: RODADA_PADRAO, scenarioId: "livre", participante: "desconhecido", modo: "moderado", ambiente: null, criadaEm: null };
    if (!rodada || typeof rodada !== "object") return base;
    return {
      runId: cod(rodada.runId) || base.runId, scenarioId: cod(rodada.scenarioId) || base.scenarioId,
      participante: entre(rodada.participante, eventos.PARTICIPANTES, "desconhecido"), modo: entre(rodada.modo, ["individual", "moderado"], "moderado"),
      provedor: entre(rodada.provedor, ["automatico", "pausado", "falhar_pagamento", "falhar_repasse", "falhar_estornar"], "automatico"),
      ambiente: entre(rodada.ambiente, ["RS", "SC", "PR"], null), criadaEm: num(rodada.criadaEm),
    };
  }

  function limparSeqs(seqs) {
    const origem = seqs && typeof seqs === "object" ? seqs : {};
    const n = (valor) => (ehInteiro(valor) && valor >= 0 ? valor : 0);
    return { propostas: n(origem.propostas), ocorrencias: n(origem.ocorrencias), enderecos: n(origem.enderecos), avaliacoes: n(origem.avaliacoes) };
  }

  // Valida tudo por lista positiva. Versão desconhecida ou dado corrompido: null (descartado com segurança).
  function limpar(dados) {
    if (!dados || typeof dados !== "object" || Array.isArray(dados) || dados.versao !== VERSAO) return null;
    const pedidos = {};
    for (const pedido of Object.values(dados.pedidos || {})) {
      const limpo = limparPedido(pedido);
      if (limpo) pedidos[limpo.id] = limpo;
    }
    const contas = {};
    for (const conta of Object.values(dados.contas || {})) {
      const limpa = limparConta(conta);
      if (limpa) contas[limpa.id] = limpa;
    }
    const avisos = dados.avisos || {};
    const brutos = Array.isArray(dados.eventos) ? dados.eventos : [];
    const registros = brutos.map(limparEvento).filter(Boolean).slice(-eventos.LIMITE);
    return {
      versao: VERSAO,
      revisao: ehInteiro(dados.revisao) && dados.revisao >= 0 ? dados.revisao : 0,
      rodada: limparRodada(dados.rodada),
      aparelho: limparAparelho(dados.aparelho),
      contas,
      enderecos: mapa(dados.enderecos, limparEndereco, 200),
      pedidos,
      agenda: limparAgenda(dados.agenda),
      propostas: mapa(dados.propostas, limparProposta),
      financeiro: limparFinanceiro(dados.financeiro),
      assinaturas: limparAssinaturas(dados.assinaturas),
      ocorrencias: mapa(dados.ocorrencias, limparOcorrencia, 500),
      avaliacoes: mapa(dados.avaliacoes, limparAvaliacao, 1000),
      eventos: registros,
      eventosPerdidos: (Number.isSafeInteger(dados.eventosPerdidos) && dados.eventosPerdidos > 0 ? dados.eventosPerdidos : 0) + brutos.length - registros.length,
      avisos: { armazenamentoIndisponivel: avisos.armazenamentoIndisponivel === true, retomada: avisos.retomada === true, migracaoV4: avisos.migracaoV4 === true },
      seqs: limparSeqs(dados.seqs),
    };
  }

  /*
   * Migração da V4 (chave seuze.v4, esquema 1). Traz só o tema, a sequência de
   * pedidos e os pedidos reservados ou concluídos das contas de fábrica, com
   * os concluídos marcados como "histórico V4, pagamento sem registro".
   * Nunca cria cobranças, receitas, assinaturas, avaliações ou repasses
   * retroativos. Não importa PIN nem o converte em senha; contas da V4 não
   * vêm junto (na V5 o acesso é por e-mail e senha). A região dos pedidos
   * (zonas fictícias da V4) não tem correspondência nas cidades reais e fica vazia.
   */
  function migrarV4(v4) {
    if (!v4 || typeof v4 !== "object" || Array.isArray(v4) || (v4.versao !== undefined && v4.versao !== 1)) return null;
    const pedidos = {};
    for (const pedido of Object.values(v4.pedidos || {})) {
      if (!pedido || !["reserved", "completed"].includes(pedido.estado)) continue;
      const limpo = limparPedido({ ...pedido, regiao: null, historicoV4: true, avaliacao: null, valorFinal: null });
      if (limpo) pedidos[limpo.id] = limpo;
    }
    const aparelho = v4.aparelho || {};
    return limpar({
      versao: VERSAO, revisao: 0, rodada: { runId: RODADA_PADRAO, scenarioId: "migracao_v4" },
      aparelho: { tema: aparelho.tema, seq: aparelho.seq }, pedidos, avisos: { migracaoV4: true },
    });
  }

  // ---------- Backends ----------

  // Em memória (testes e navegador sem IndexedDB): mesma semântica de compare-and-set.
  function backendMemoria() {
    const rodadas = new Map();
    const meta = new Map();
    const copia = (valor) => (valor === null || valor === undefined ? null : JSON.parse(JSON.stringify(valor)));
    return {
      tipo: "memoria",
      async ler(runId) { return copia(rodadas.get(runId)); },
      async gravar(runId, revisaoEsperada, dados) {
        const atual = rodadas.get(runId) || null;
        const revisao = atual ? atual.revisao : 0;
        if (revisao !== revisaoEsperada) return { ok: false, conflito: true, atual: copia(atual) };
        const novo = { ...copia(dados), revisao: revisao + 1 };
        rodadas.set(runId, novo);
        return { ok: true, revisao: novo.revisao };
      },
      async apagar(runId) { rodadas.delete(runId); },
      async lerMeta(chave) { return meta.has(chave) ? meta.get(chave) : null; },
      async gravarMeta(chave, valor) { meta.set(chave, valor); },
      async listar() { return [...rodadas.keys()]; },
    };
  }

  function requisicao(pedido) {
    return new Promise((resolver, rejeitar) => {
      pedido.onsuccess = () => resolver(pedido.result);
      pedido.onerror = () => rejeitar(pedido.error);
    });
  }

  // IndexedDB: a leitura da revisão e a gravação acontecem na mesma transação readwrite.
  async function backendIndexedDB(fabrica) {
    const abertura = fabrica.open(BANCO, 1);
    abertura.onupgradeneeded = () => {
      const banco = abertura.result;
      if (!banco.objectStoreNames.contains("rodadas")) banco.createObjectStore("rodadas");
      if (!banco.objectStoreNames.contains("meta")) banco.createObjectStore("meta");
    };
    const banco = await requisicao(abertura);
    function transacao(loja, modo, corpo) {
      return new Promise((resolver, rejeitar) => {
        const tx = banco.transaction(loja, modo);
        let resultado;
        tx.oncomplete = () => resolver(resultado);
        tx.onerror = () => rejeitar(tx.error);
        tx.onabort = () => rejeitar(tx.error || new Error("transação abortada"));
        corpo(tx.objectStore(loja), (valor) => { resultado = valor; });
      });
    }
    function ler(loja, chave) {
      return transacao(loja, "readonly", (objetos, devolver) => {
        const pedido = objetos.get(chave);
        pedido.onsuccess = () => devolver(pedido.result === undefined ? null : pedido.result);
      });
    }
    return {
      tipo: "indexeddb",
      ler: (runId) => ler("rodadas", runId),
      gravar: (runId, revisaoEsperada, dados) => transacao("rodadas", "readwrite", (objetos, devolver) => {
        const leitura = objetos.get(runId);
        leitura.onsuccess = () => {
          const atual = leitura.result || null;
          const revisao = atual ? atual.revisao : 0;
          if (revisao !== revisaoEsperada) {
            devolver({ ok: false, conflito: true, atual });
            return;
          }
          const novo = { ...dados, revisao: revisao + 1 };
          objetos.put(novo, runId);
          devolver({ ok: true, revisao: novo.revisao });
        };
      }),
      apagar: (runId) => transacao("rodadas", "readwrite", (objetos) => { objetos.delete(runId); }),
      lerMeta: (chave) => ler("meta", chave),
      gravarMeta: (chave, valor) => transacao("meta", "readwrite", (objetos) => { objetos.put(valor, chave); }),
      listar: () => transacao("rodadas", "readonly", (objetos, devolver) => {
        const pedido = objetos.getAllKeys();
        pedido.onsuccess = () => devolver(pedido.result);
      }),
    };
  }

  // Identificador desta aba (sessão sem "manter conectado"); some ao fechar a aba.
  function abaDoNavegador() {
    const novo = () => `aba${Math.random().toString(36).slice(2, 10)}`;
    try {
      const guardado = root.sessionStorage && root.sessionStorage.getItem("seuze.aba");
      if (guardado && ehCodigo(guardado)) return guardado;
      const id = novo();
      if (root.sessionStorage) root.sessionStorage.setItem("seuze.aba", id);
      return id;
    } catch {
      return novo();
    }
  }

  function lerChaveV4() {
    try {
      const texto = root.localStorage && root.localStorage.getItem(CHAVE_V4);
      return texto ? JSON.parse(texto) : null;
    } catch {
      return null;
    }
  }

  function apagarChavesAntigas() {
    try {
      for (const chave of CHAVES_ANTIGAS) if (root.localStorage) root.localStorage.removeItem(chave);
    } catch {
      // Sem permissão: as chaves antigas ficam, só ignoradas.
    }
  }

  /*
   * opcoes.backend: backend pronto (testes). Sem ele, tenta IndexedDB e cai
   * para memória (disponivel = false, a interface avisa).
   * opcoes.canal: BroadcastChannel ou null. opcoes.lerV4 / apagarV4: acesso à
   * chave da V4 (os testes passam funções próprias). opcoes.abaId: id da aba.
   */
  async function criarArmazenamento(opcoes = {}) {
    let backend = opcoes.backend || null;
    let persistente = Boolean(backend && backend.tipo !== "memoria");
    if (!backend) {
      try {
        if (!root.indexedDB) throw new Error("sem IndexedDB");
        backend = await backendIndexedDB(root.indexedDB);
        persistente = true;
      } catch {
        backend = backendMemoria();
        persistente = false;
      }
    }
    const lerV4 = opcoes.lerV4 || lerChaveV4;
    const apagarV4 = opcoes.apagarV4 || apagarChavesAntigas;
    let canal = opcoes.canal;
    if (canal === undefined) {
      try {
        canal = typeof root.BroadcastChannel === "function" ? new root.BroadcastChannel("seuze") : null;
      } catch {
        canal = null;
      }
    }
    const ouvintes = new Set();
    const cadastros = new Map();
    const prefixoCadastro = "seuze.cadastro.";

    function rascunhoProfissional(rodada, perfil) {
      const chave = `${prefixoCadastro}${rodada}.${perfil}`;
      return {
        ler() {
          if (cadastros.has(chave)) return cadastros.get(chave);
          try { return flows.rascunhoProfissional(JSON.parse(root.sessionStorage?.getItem(chave) || "null")); }
          catch { return {}; }
        },
        salvar(valores) {
          const escolhas = flows.rascunhoProfissional(valores);
          cadastros.set(chave, { ...escolhas, nome: valores.nome, email: valores.email });
          try { root.sessionStorage?.setItem(chave, JSON.stringify(escolhas)); }
          catch { /* A aba conserva o rascunho em memória. */ }
        },
        limpar() {
          cadastros.delete(chave);
          try { root.sessionStorage?.removeItem(chave); } catch { /* Armazenamento indisponível. */ }
        },
      };
    }

    function limparCadastros(rodada) {
      const prefixo = rodada ? `${prefixoCadastro}${rodada}.` : prefixoCadastro;
      for (const chave of cadastros.keys()) if (chave.startsWith(prefixo)) cadastros.delete(chave);
      try {
        for (const chave of Object.keys(root.sessionStorage || {})) {
          if (chave.startsWith(prefixo)) root.sessionStorage.removeItem(chave);
        }
      } catch { /* A parte em memória já foi limpa. */ }
    }
    let runId = cod(await backend.lerMeta("ativa")) || RODADA_PADRAO;
    let revisao = 0;
    if (canal) {
      canal.onmessage = (evento) => {
        const dados = evento.data || {};
        if (dados.runId === runId && dados.revisao > revisao) for (const ouvinte of ouvintes) ouvinte(dados);
      };
    }

    return {
      get disponivel() { return persistente; },
      get tipo() { return backend.tipo; },
      get runId() { return runId; },
      get revisao() { return revisao; },
      abaId: opcoes.abaId || abaDoNavegador(),
      rascunhoProfissional,
      /*
       * Lê a rodada ativa. Sem dado V5, migra a chave da V4 (se houver): grava,
       * relê, confere e só então apaga a origem.
       */
      async carregar() {
        let bruto = await backend.ler(runId);
        let migrado = false;
        if (!bruto) {
          const convertido = (persistente || opcoes.backend) && migrarV4(lerV4());
          if (convertido) {
            let gravado;
            try {
              gravado = await backend.gravar(runId, 0, convertido);
            } catch {
              // Conserva a V4 para repetir a migração no próximo acesso.
              backend = backendMemoria();
              persistente = false;
              await backend.gravar(runId, 0, convertido);
              bruto = await backend.ler(runId);
              gravado = { ok: false };
            }
            const conferido = gravado.ok || gravado.conflito ? await backend.ler(runId) : null;
            if (conferido && limpar(conferido) && conferido.avisos && conferido.avisos.migracaoV4) {
              apagarV4();
              bruto = conferido;
              migrado = true;
            }
          }
        } else if (bruto.avisos?.migracaoV4 && limpar(bruto) && lerV4()) {
          // Uma carga interrompida depois do commit ainda pode ter a chave de origem.
          apagarV4();
        }
        const dados = bruto ? limpar(bruto) : null;
        if (dados) {
          try {
            const visao = JSON.parse(root.sessionStorage?.getItem("seuze.visao") || "null");
            if (visao?.runId === runId) {
              const campos = ["perfilCliente", "perfilProfissional", "perspectiva", "atendimentoId"];
              const aparelho = limparAparelho(visao);
              for (const campo of campos) dados.aparelho[campo] = aparelho[campo];
            }
          } catch { /* O perfil padrão continua disponível quando a aba bloqueia o armazenamento. */ }
        }
        revisao = bruto && ehInteiro(bruto.revisao) ? bruto.revisao : 0;
        return { dados, descartado: Boolean(bruto && !dados), migrado };
      },
      /*
       * Grava o objeto inteiro numa transação, se ninguém gravou depois da
       * revisão que esta aba leu. Conflito: devolve o estado atual (limpo).
       */
      async salvar(dados) {
        const limpo = limpar({ ...dados, versao: VERSAO });
        if (!limpo) return { ok: false, motivo: "invalido" };
        try {
          const resultado = await backend.gravar(runId, revisao, limpo);
          if (!resultado.ok) return { ok: false, conflito: true, atual: resultado.atual ? limpar(resultado.atual) : null };
          revisao = resultado.revisao;
          const { perfilCliente, perfilProfissional, perspectiva, atendimentoId } = limpo.aparelho;
          try { root.sessionStorage?.setItem("seuze.visao", JSON.stringify({ runId, perfilCliente, perfilProfissional, perspectiva, atendimentoId })); }
          catch { /* A transação do pedido já foi concluída. */ }
          if (canal && (persistente || backend === opcoes.backend)) canal.postMessage({ runId, revisao });
          return { ok: true, revisao, dados: limpo };
        } catch (erro) {
          return { ok: false, motivo: "falha" };
        }
      },
      // Relê depois de um conflito ou de aviso de outra aba.
      async reler() {
        const bruto = await backend.ler(runId);
        revisao = bruto && ehInteiro(bruto.revisao) ? bruto.revisao : 0;
        return bruto ? limpar(bruto) : null;
      },
      // Troca de rodada (ambiente RS, SC, PR ou rodada nova); as outras ficam guardadas.
      async usarRodada(novoRunId) {
        if (!ehCodigo(novoRunId)) return runId;
        runId = novoRunId;
        revisao = 0;
        await backend.gravarMeta("ativa", runId);
        return runId;
      },
      async rodadas() {
        return backend.listar();
      },
      // Restaurar demonstração: apaga só a rodada ativa.
      async apagar(rodadaCadastro = runId) {
        await backend.apagar(runId);
        limparCadastros(rodadaCadastro);
        revisao = 0;
      },
      // Encerrar teste: apaga todas as rodadas e as chaves antigas.
      async apagarTudo() {
        for (const chave of await backend.listar()) await backend.apagar(chave);
        limparCadastros();
        runId = RODADA_PADRAO;
        revisao = 0;
        await backend.gravarMeta("ativa", runId);
        apagarV4();
      },
      aoOutraAba(funcao) {
        ouvintes.add(funcao);
      },
    };
  }

  const armazenamento = {
    BANCO, VERSAO, CHAVE_V4, CHAVES_ANTIGAS, CHAVES_RAIZ, TEMAS, RODADA_PADRAO,
    limpar, limparPedido, limparConta, limparEndereco, migrarV4, backendMemoria, criarArmazenamento,
  };
  SeuZe.armazenamento = armazenamento;
  if (typeof module === "object" && module.exports) module.exports = armazenamento;
})(globalThis);
