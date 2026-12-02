"use strict";

/*
 * Interpretador por regras locais (seção 7.1, passo 2). Transforma texto e
 * contexto no objeto estruturado da seção 7.2. Não muda estado nem decide o
 * próximo passo: isso é da orquestração (dialog.js) e dos serviços.
 *
 * As emergências não passam por aqui: as regras de risco são avaliadas antes,
 * em interpretacao.avaliarRisco, e nada neste arquivo pode desligá-las.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const clock = dep("clock", "./clock.js");
  const catalogo = dep("catalogo", "./data/catalogo.js");
  const profissionaisPadrao = dep("profissionais", "./data/profissionais.js");
  const nlu = dep("nlu", "./nlu.js");
  const localizacao = dep("localizacao", "./negocio/localizacao.js");

  const MARCA_TROCA = /\b(esquece|esquecer|deixa|nao e mais|em vez d[aoe]s?|ao inves d[aoe]s?|pensando bem|muda tudo|mudei de ideia|cancela (essa|esse|a|o) (busca|pedido)|nao quero mais|na verdade o problema|prefiro resolver|melhor trocar)\b/;
  const MARCA_NOVO = /\b(tambem|outra coisa|mais uma coisa|aproveitando|alem disso)\b/;
  const REF_PESSOA = /\b(mesm[oa] (profissional|encanador\w*|eletricista\w*|montador\w*|pessoa|moca|moco|rapaz|cara|tecnic[oa]|senhor\w*)|(o|a) mesm[oa] (da|de|do) (ultima vez|antes|sempre|mes passado)|aquel[ea] (profissional|encanador\w*|eletricista|montador\w*|moca|moco|rapaz|cara|senhor\w*|pessoa)|(a|o) (moca|moco|rapaz|cara|pessoa|profissional|senhor\w*|encanador\w*|eletricista|montador\w*) que (veio|fez|montou|consertou|arrumou|instalou|trocou|atendeu|esteve))\b/;
  const REF_COM_NOME = /\b(de novo|novamente|outra vez|da ultima vez|chama|chamar|quero|queria|pode voltar|volta|voltar)\b/;
  const REF_ENDERECO = /\b(mesmo endereco|endereco de sempre|meu endereco|endereco salvo|la em casa|aqui em casa|na minha casa|onde eu moro|mesmo lugar de sempre|no mesmo local)\b/;
  const REF_PEDIDO = /\b(repete|repetir|mesmo (pedido|servico)|ultimo (pedido|servico)|pedido anterior|servico anterior|quanto (eu )?paguei|o que (foi que )?eu (pedi|contratei|chamei))\b/;
  const REORDENAR = /\b(tem|mostra|mostrar|ordena|ordenar|ver|algum|alguem|existe)\b/;

  function quandoVazio() {
    return { dia: null, periodo: null, depoisDe: null, antesDe: null, horario: null };
  }

  function quandoDe(preferencia) {
    const quando = quandoVazio();
    for (const chave of Object.keys(quando)) if (preferencia[chave]) quando[chave] = preferencia[chave];
    if (Array.isArray(preferencia.alternativas) && preferencia.alternativas.length > 1) {
      quando.alternativas = preferencia.alternativas.map((item) => {
        const alternativa = quandoVazio();
        for (const chave of Object.keys(alternativa)) if (item[chave]) alternativa[chave] = item[chave];
        return alternativa;
      });
    }
    return quando;
  }

  // Profissional citado no histórico da conta, pelo nome, pelo problema ou pela área.
  function resolverAnterior(conta, texto, itens, nomes) {
    const historico = conta.historico || [];
    const ids = [...new Set(historico.map((item) => item.profissionalId).filter(Boolean))];
    const porNome = nomes.filter((id) => ids.includes(id));
    if (porNome.length === 1) return { id: porNome[0] };
    const problemas = itens.map((item) => item.problemaId).filter(Boolean);
    const porProblema = historico.filter((item) => problemas.includes(item.problemaId));
    if (porProblema.length) return { id: porProblema[0].profissionalId };
    let categoria = itens.find((item) => item.categoria)?.categoria || null;
    if (!categoria) {
      for (const id of catalogo.ordemCategorias) {
        if (catalogo.categorias[id].profissoes.some((termo) => nlu.contem(texto, termo))) categoria = id;
      }
    }
    const candidatos = historico.filter((item) => !categoria || item.categoria === categoria);
    const distintos = [...new Set(candidatos.map((item) => item.profissionalId))];
    if (distintos.length === 1) return { id: distintos[0] };
    if (distintos.length > 1) return { id: null, opcoes: distintos };
    return { id: null };
  }

  function copiarQuando(quando) {
    const copia = { ...quando };
    if (quando.alternativas) copia.alternativas = quando.alternativas.map((item) => ({ ...item }));
    return copia;
  }

  // Assunto de uma pergunta geral (10.2). Responder antes de seguir o fluxo.
  function assuntoDaPergunta(limpo, pergunta, foraDaArea, nomes) {
    const P = nlu.PADROES;
    if (P.perguntaConfianca.test(limpo)) return "confianca";
    if (P.perguntaTempo.test(limpo)) return "tempo";
    if (P.perguntaPagamento.test(limpo)) return "pagamento";
    if (P.perguntaCobertura.test(limpo) || (foraDaArea && (pergunta || /\b(moro|fico|sou|estou|atend\w*)\b/.test(limpo)))) return "cobertura";
    // V5: "tem vaga em Rio dos Cedros?" é pergunta de cobertura por cidade dos recortes.
    if (pergunta && /\btem (vaga|alguem|gente|profissiona\w*|quem atenda|atendimento)\b/.test(limpo)
      && catalogo.ordemRegioes.some((id) => catalogo.regioes[id].sinonimos.some((termo) => ` ${limpo} `.includes(` ${termo} `)))) return "cobertura";
    if (P.recomendacao.test(limpo) && (pergunta || nomes.length)) return "recomendacao";
    return null;
  }

  function orientacaoDeCanal(texto) {
    const prestador = /\b(prestador\w*|profissiona\w*|eletricista|encanador\w*)\b/.test(texto);
    if (prestador && /\b(login|entrar|acess\w*|minha conta)\b/.test(texto)) return "acesso_prestador";
    if (prestador && /\b(canal|lugar certo|atendimento (dos|aos|para))\b/.test(texto)) return "canal_prestador";
    if (/\b(?:canal|atendimento)\b.*\bclientes?\b|\b(?:aqui|onde)\b.*\b(?:peco|pedir|solicito|contrato)\b.*\bservico\b/.test(texto)) return "canal_cliente";
    if (/\bonde\b.*\b(cadastr\w*|cadastro)\b/.test(texto)) return prestador ? "cadastro_profissional" : "onde_cadastrar";
    if (/\b(?:usar|pelo|no|por|do|preciso d[oe])\s+(?:o )?whatsapp\b|\b(outro (?:aplicativo|numero)|canal (?:certo|errado)|qual (?:e )?o canal)\b/.test(texto)) return "canal";
    return null;
  }

  function interpretar(texto, contexto = {}) {
    const agora = contexto.agora;
    const config = contexto.config;
    const lista = contexto.profissionais || profissionaisPadrao.lista;
    const comPausas = nlu.corrigir(nlu.normalizarComPausas(texto));
    const corrigido = nlu.semPausas(comPausas);
    // A negação não atravessa pausa: um "não" seguido de vírgula responde à pergunta e não nega o que vem depois.
    const lugar = nlu.lerLugar(nlu.removerNegacoes(comPausas));
    const limpoPausas = lugar.texto;
    const limpo = nlu.semPausas(limpoPausas);
    const itens = nlu.extrairProblemas(limpoPausas);
    const preferencia = nlu.extrairPreferencia(limpo, agora, config);
    let regiao = lugar.regiao || null;
    // "zona norte, quer dizer, no centro": com duas regiões e uma correção, vale a última.
    if (!regiao && !lugar.foraDaArea) {
      const partes = limpo.split(/\b(?:quer dizer|alias|ou melhor|melhor|na verdade|digo|mas)\b/);
      for (let i = partes.length - 1; i > 0 && !regiao; i -= 1) regiao = nlu.extrairRegiao(partes[i].trim());
    }
    const foraDaArea = lugar.foraDaArea && !regiao ? lugar.foraDaArea : null;
    // V5: bairro só como a pessoa escreveu ("no Centro", "bairro Velha"); nunca inventado.
    const bairro = localizacao.bairroDito(texto);
    const nomes = nlu.nomesCitados(limpo, lista);
    const escolha = nlu.extrairEscolha(limpo, lista);
    const detalhes = nlu.extrairDetalhes(limpo);
    const pergunta = nlu.ehPergunta(texto, corrigido);
    const hoje = clock.chaveDia(agora);

    // B1: dia ou período explícito vence uma expressão de pressa; "não é urgente" vale como não urgente.
    const urgenciaTexto = nlu.extrairUrgencia(corrigido);
    let urgencia = urgenciaTexto === "urgente" ? true : urgenciaTexto === "normal" ? false : null;
    const sinalGrave = detalhes.includes("aquecendo") || /\bestour\w*\b/.test(limpo);
    if (urgencia === null && sinalGrave && !preferencia.dia && !preferencia.periodo && !preferencia.horario) urgencia = true;
    if (urgencia === true && ((preferencia.dia && preferencia.dia !== hoje) || preferencia.periodo)) urgencia = false;

    const quando = quandoDe(preferencia);
    const tipoBase = nlu.extrairTipo(limpo, itens[0] && itens[0].problemaId);

    // Pedidos: um por área. Dois problemas da mesma área viram um pedido com detalhe "mais:".
    const pedidos = [];
    for (const item of itens) {
      const mesmaArea = item.problemaId && pedidos.find((outro) => outro.problemaId && outro.categoria === item.categoria);
      if (mesmaArea) {
        mesmaArea.detalhes.push(`mais:${item.problemaId}`);
        continue;
      }
      const detalhesDoTrecho = nlu.extrairDetalhes(item.trecho).filter((codigo) => !codigo.startsWith("lugar:"));
      const lugar = nlu.lugarDe(item.trecho);
      pedidos.push({
        categoria: item.categoria,
        problemaId: item.problemaId,
        detalhes: [...(lugar ? [`lugar:${lugar}`] : []), ...detalhesDoTrecho],
        tipo: itens.length > 1 ? nlu.extrairTipo(item.trecho, item.problemaId) : tipoBase,
        urgencia,
        regiao,
        bairro,
        quando: copiarQuando(quando),
        opcoes: item.opcoes,
        confianca: item.confianca,
      });
    }
    if (!pedidos.length && (regiao || bairro || Object.keys(preferencia).length || urgencia !== null)) {
      pedidos.push({ categoria: null, problemaId: null, detalhes, tipo: null, urgencia, regiao, bairro, quando: copiarQuando(quando), opcoes: null, confianca: 0 });
    }
    const servicoTermo = itens.some((item) => item.servicoTermo) || nlu.acharObjetos(limpo).objetos.length > 0;

    const campos = {
      categoria: pedidos[0]?.categoria || null, servicoTermo, regiao, preferencia, urgencia: urgenciaTexto,
      // Correção só existe quando há um pedido em andamento para corrigir.
      correcao: Boolean(contexto.pedido) && nlu.CORRECAO.test(corrigido),
    };

    const referencias = { profissionalAnterior: null, enderecoSalvo: false, pedidoAnterior: null, pronome: null };
    const ambiguidades = [];
    const intencoes = [];
    const conta = contexto.conta || null;
    const P = nlu.PADROES;

    // Pergunta geral sem problema ("como vocês escolhem quem vem aqui em casa?") não pede acesso à conta.
    const assuntoPrevio = assuntoDaPergunta(limpo, pergunta, foraDaArea, nomes);
    const refPessoa = REF_PESSOA.test(limpo) || (nomes.length && REF_COM_NOME.test(limpo) && conta
      && (conta.historico || []).some((item) => nomes.includes(item.profissionalId)));
    const refEndereco = REF_ENDERECO.test(limpo);
    const refPedido = REF_PEDIDO.test(limpo);
    const historico = P.historico.test(limpo);
    const avaliar = P.avaliar.test(limpo) && (nomes.length > 0 || /\b(servico|atendimento)\b/.test(limpo) || !itens.length);

    if (conta) {
      if (refPessoa || avaliar) {
        const anterior = resolverAnterior(conta, limpo, itens, nomes);
        if (anterior.id) referencias.profissionalAnterior = anterior.id;
        else if (anterior.opcoes) ambiguidades.push({ campo: "profissional", opcoes: anterior.opcoes });
      }
      if (refEndereco) referencias.enderecoSalvo = true;
      if (refPedido || historico) {
        const problemas = itens.map((item) => item.problemaId).filter(Boolean);
        const achado = (conta.historico || []).find((item) => problemas.includes(item.problemaId));
        referencias.pedidoAnterior = achado ? achado.pedidoId : (refPedido ? true : null);
      }
    } else if ((refPessoa || refEndereco || refPedido || historico) && !(assuntoPrevio && !itens.length)) {
      if (refPessoa) referencias.profissionalAnterior = true;
      if (refEndereco) referencias.enderecoSalvo = true;
      if (refPedido || historico) referencias.pedidoAnterior = true;
      intencoes.push({ tipo: "precisa_acesso", confianca: 0.9 });
    }
    if (/\b(ela|ele)\b/.test(limpo) && contexto.ultimoProfissional && !nomes.length) referencias.pronome = contexto.ultimoProfissional;

    for (const pedido of pedidos) {
      if (!pedido.problemaId && pedido.opcoes && pedido.opcoes.length > 1) ambiguidades.push({ campo: "problema", opcoes: [...pedido.opcoes] });
    }

    // Mudança de assunto e correções em relação ao pedido em andamento.
    let mudancaDeAssunto = false;
    const correcoes = [];
    const atual = contexto.pedido || null;
    const novo = pedidos[0] || null;
    const troca = MARCA_TROCA.test(corrigido);
    let novoPedido = false;
    if (atual && (atual.problemaId || atual.categoria) && novo) {
      // Pedido só com a área ("preciso de eletricista") e resposta da mesma área ("tomada"): é a resposta, não troca.
      const completaArea = !atual.problemaId && atual.categoria && (novo.categoria === atual.categoria
        || (!novo.categoria && novo.opcoes && novo.opcoes.some((id) => catalogo.problema(id)?.categoria === atual.categoria)));
      const diferente = !completaArea && ((novo.problemaId && novo.problemaId !== atual.problemaId)
        || (novo.categoria && atual.categoria && novo.categoria !== atual.categoria)
        || (!novo.problemaId && novo.opcoes && !novo.opcoes.includes(atual.problemaId)));
      if (diferente) {
        if (MARCA_NOVO.test(corrigido) && !troca) novoPedido = true;
        else if (troca) mudancaDeAssunto = true;
        else if (novo.problemaId && atual.problemaId && !campos.correcao) mudancaDeAssunto = true;
        else if (novo.categoria !== atual.categoria && !novo.problemaId) correcoes.push({ campo: "categoria", valor: novo.categoria });
        else mudancaDeAssunto = true;
      }
    }
    // D12c: outra área sem marca de troca ou de correção é troca implícita. A orquestração confirma antes de trocar um rascunho.
    const trocaImplicita = mudancaDeAssunto && !troca && !campos.correcao
      && Boolean(novo && novo.categoria && atual && atual.categoria && novo.categoria !== atual.categoria);
    if (atual && !mudancaDeAssunto && !novoPedido) {
      const antes = atual.quando || {};
      // Só é correção quando o campo já tinha valor; preencher um campo vazio é resposta, não correção.
      if (regiao && atual.regiao && regiao !== atual.regiao) correcoes.push({ campo: "regiao", valor: regiao });
      const tinhaQuando = Object.values(antes).some(Boolean);
      for (const campo of ["dia", "periodo", "horario", "depoisDe", "antesDe"]) {
        if (quando[campo] && tinhaQuando && quando[campo] !== antes[campo] && (antes[campo] || ["dia", "periodo"].includes(campo) || campos.correcao)) {
          correcoes.push({ campo, valor: quando[campo] });
        }
      }
      if (urgencia !== null && typeof atual.urgencia === "boolean" && urgencia !== atual.urgencia) correcoes.push({ campo: "urgencia", valor: urgencia });
    }

    // Intenções, da mais específica para a mais geral.
    const global = nlu.intencaoGlobal(limpo, { ...campos, preferencia });
    const empurrar = (tipo, confianca = 0.9) => { if (!intencoes.some((item) => item.tipo === tipo)) intencoes.push({ tipo, confianca }); };
    const canal = orientacaoDeCanal(corrigido);
    if (canal) empurrar(canal);
    if (mudancaDeAssunto) empurrar("pedido", 0.85);
    if (novoPedido) empurrar("novo_pedido", 0.85);
    if (P.minhaConta.test(limpo)) empurrar("minha_conta");
    if (historico) empurrar("historico");
    if (avaliar) empurrar("avaliar");
    if (P.cadastroProfissional.test(limpo)) empurrar("cadastro_profissional", 0.8);
    if (P.ganhos.test(limpo)) empurrar("ganhos", 0.85);
    if (P.detalhes.test(limpo) && (nomes.length || escolha?.criterio === "experiencia" || referencias.pronome)) empurrar("detalhes");
    if (P.comissao.test(limpo)) empurrar("comissao", 0.85);
    if (P.planoPro.test(limpo) && !itens.length) empurrar("plano_pro", 0.8);
    if (global) {
      const nomeGlobal = { preco: "pergunta_valor", mais_barato: "reordenar" }[global.nome] || global.nome;
      if (!(global.nome === "cancelar" && mudancaDeAssunto)) empurrar(nomeGlobal, 0.85);
    }
    if (correcoes.length && !intencoes.some((item) => item.tipo === "alterar")) empurrar("alterar", 0.8);
    const assunto = assuntoPrevio;
    // Pergunta geral sem problema citado vem antes de preço ou de outra intenção genérica.
    if (assunto && !itens.length) intencoes.unshift({ tipo: "pergunta", confianca: 0.9 });
    else if (assunto) empurrar("pergunta", 0.85);
    if (!limpo && /[\u{1F44D}\u{1F64F}\u{2764}\u{1F44C}\u{1F60A}\u{1F642}]/u.test(String(texto))) empurrar("agradecimento", 0.8);
    if (P.agenda.test(limpo) && !itens.length) empurrar("agenda", 0.8);
    if (P.perguntaServico.test(limpo) && servicoTermo && pergunta && !regiao && !Object.keys(preferencia).length) empurrar("pergunta_servico", 0.7);
    if (P.seguro.test(limpo)) empurrar("seguro");
    if (P.pularFoto.test(limpo)) empurrar("pular_foto", 0.8);
    if (P.naoSei.test(limpo)) empurrar("nao_sei", 0.8);
    if (P.sim.test(limpo)) empurrar("sim", 0.85);
    else if (P.nao.test(limpo)) empurrar("nao", 0.85);
    if (escolha && escolha.criterio && ["cedo", "barato", "avaliacao"].includes(escolha.criterio) && (pergunta || REORDENAR.test(limpo))) empurrar("reordenar", 0.8);
    else if (escolha && contexto.etapa === "opcoes") empurrar("escolha", 0.85);
    const comercial = ["pending", "accepted", "countered"].includes(contexto.etapa)
      && !novoPedido && !mudancaDeAssunto && !["cancelar", "trocar_profissional", "humano"].includes(global?.nome);
    const consulta = comercial ? nlu.consultaComercial(nlu.normalizar(texto)) : null;
    const oferta = comercial ? nlu.valorProposto(corrigido, texto) : null;
    if (consulta?.tipo === "data") intencoes.unshift({ tipo: "consultar_data", confianca: 0.95 });
    else if (consulta?.tipo === "composicao") intencoes.unshift({ tipo: "consultar_composicao", confianca: 0.95 });
    else if (oferta !== null) intencoes.unshift({ tipo: "contrapropor", confianca: 0.95 });
    else if (consulta && (global?.nome !== "mais_barato" || consulta.tipo === "horario")) intencoes.unshift({ tipo: "negociar_valor", confianca: 0.9 });
    const valor = nlu.lerValor(texto);
    if (valor !== null) empurrar("valor", 0.7);
    if (pedidos.some((item) => item.problemaId || item.categoria || item.opcoes || item.regiao || item.bairro || item.urgencia !== null
      || Object.values(item.quando).some(Boolean))) empurrar("pedido", 0.7);
    if (!intencoes.length) intencoes.push({ tipo: "desconhecido", confianca: 0.2 });

    const naoAtendido = global && global.nome === "nao_atendido" ? global.servico : null;
    const faltando = [];
    const base = atual || {};
    if (!(novo && (novo.problemaId || novo.categoria)) && !(base.problemaId || base.categoria)) faltando.push("problema");
    if (!regiao && !base.regiao && !(referencias.enderecoSalvo && conta && conta.regiao)) faltando.push("regiao");
    const temQuando = (q) => q && Object.values(q).some(Boolean);
    if (!temQuando(quando) && urgencia !== true && !temQuando(base.quando) && base.urgencia !== true) faltando.push("quando");

    const confiancaProblema = itens.length ? Math.max(...itens.map((item) => item.confianca)) : 0;
    return {
      intencoes,
      pedidos: pedidos.map(({ opcoes, confianca, ...resto }) => resto),
      referencias,
      correcoes,
      ambiguidades,
      mudancaDeAssunto,
      trocaImplicita,
      faltando,
      confianca: itens.length ? confiancaProblema : intencoes[0].confianca,
      confiancaProblema,
      escolha,
      valor,
      nota: nlu.lerNota(limpo),
      servicoNaoAtendido: naoAtendido,
      assunto,
      foraDaArea,
      sinal: catalogo.sinaisUrgencia.test(limpo),
      pergunta,
      normalizado: corrigido,
    };
  }

  const interpretacaoRegras = { interpretar };
  SeuZe.interpretacaoRegras = interpretacaoRegras;
  if (typeof module === "object" && module.exports) module.exports = interpretacaoRegras;
})(globalThis);
