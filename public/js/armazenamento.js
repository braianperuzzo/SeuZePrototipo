"use strict";

/*
 * Armazenamento da demonstração (seção 6.8). Único arquivo do protótipo que
 * usa localStorage. Guarda só dados estruturados e fictícios: contas, pedidos,
 * ajustes de agenda, o estado do aparelho e avisos.
 *
 * Nunca guarda: coordenadas, imagens ou endereços blob, texto digitado
 * (mensagens, nome, e-mail e ponto de referência dos Flows), mensagens da
 * conversa ou dados reais. Na leitura e na gravação, tudo passa por uma lista
 * de campos permitidos; o que não estiver nela é descartado. O nome de uma
 * conta só pode ser o nome do perfil de demonstração.
 *
 * A preferência de tema (claro, escuro ou automático) fica no mesmo objeto,
 * em aparelho.tema (seção 8.1).
 *
 * Sem localStorage (modo privado, file:// restrito, cota), o protótipo
 * funciona só em memória.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const catalogo = dep("catalogo", "./data/catalogo.js");
  const contasDemo = dep("contasDemo", "./data/contas-demo.js");

  const CHAVE = "seuze.v4";
  // Chave da v3: apagada na primeira carga da v4 (os perfis mudaram de nome).
  const CHAVES_ANTIGAS = Object.freeze(["seuze.v3"]);
  const VERSAO = 1;
  const TEMAS = Object.freeze(["claro", "escuro", "auto"]);
  const CHAVES_RAIZ = Object.freeze(["versao", "revisao", "aparelho", "contas", "pedidos", "agenda", "avisos"]);
  const ESTADOS = Object.freeze(["draft", "selected", "pending", "countered", "accepted", "declined", "reserved", "completed", "cancelled"]);
  const MOTIVOS = Object.freeze(["Sem agenda", "Fora da minha região", "Não faço esse serviço", "Outro"]);
  // Identificadores e códigos: sem espaço, o que impede texto livre.
  const CODIGO = /^[A-Za-z0-9_:.-]{1,48}$/;
  const DIA = /^\d{4}-\d{2}-\d{2}$/;
  const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

  const ehNumero = (valor) => typeof valor === "number" && Number.isFinite(valor);
  const ehCodigo = (valor) => typeof valor === "string" && CODIGO.test(valor);
  const ouNulo = (valor, teste) => (valor === null || valor === undefined ? null : teste(valor) ? valor : undefined);
  const nomesPermitidos = () => new Set(Object.values(contasDemo.perfis).map((perfil) => perfil.nomePerfil));

  function codigos(lista, teste = ehCodigo, limite = 20) {
    return Array.isArray(lista) ? lista.filter(teste).slice(0, limite) : [];
  }

  function limparVaga(vaga) {
    if (!vaga || typeof vaga !== "object") return null;
    if (!ehCodigo(vaga.profissionalId) || !DIA.test(vaga.dia) || !HORA.test(vaga.hora) || !ehNumero(vaga.inicio)) return null;
    return { profissionalId: vaga.profissionalId, dia: vaga.dia, hora: vaga.hora, inicio: vaga.inicio, periodo: ["manha", "tarde"].includes(vaga.periodo) ? vaga.periodo : null };
  }

  function limparQuando(quando) {
    const resultado = { dia: null, periodo: null, depoisDe: null, antesDe: null, horario: null };
    if (!quando || typeof quando !== "object") return resultado;
    if (DIA.test(quando.dia || "")) resultado.dia = quando.dia;
    if (["manha", "tarde", "noite"].includes(quando.periodo)) resultado.periodo = quando.periodo;
    for (const campo of ["depoisDe", "antesDe", "horario"]) if (HORA.test(quando[campo] || "")) resultado[campo] = quando[campo];
    return resultado;
  }

  function detalheValido(codigo) {
    if (typeof codigo !== "string") return false;
    if (codigo.startsWith("lugar:")) return Boolean(catalogo.lugares[codigo.slice(6)]);
    if (codigo.startsWith("mais:")) return Boolean(catalogo.problema(codigo.slice(5)));
    return ["sem_parar", "pingando", "casa_toda", "um_ponto", "recorrente", "material_comprado", "umidade", "aquecendo", "mancha_molhada", "mancha_seca"].includes(codigo);
  }

  function limparPedido(pedido) {
    if (!pedido || typeof pedido !== "object" || !ehCodigo(pedido.id) || !ESTADOS.includes(pedido.estado)) return null;
    if (pedido.problemaId && !catalogo.problema(pedido.problemaId)) return null;
    if (pedido.categoria && !catalogo.categorias[pedido.categoria]) return null;
    const regiao = pedido.regiao && catalogo.regioes[pedido.regiao] ? pedido.regiao : null;
    return {
      id: pedido.id,
      chave: ouNulo(pedido.chave, ehCodigo) ?? null,
      clienteId: ouNulo(pedido.clienteId, ehCodigo) ?? null,
      profissionalId: ouNulo(pedido.profissionalId, ehCodigo) ?? null,
      versao: Number.isInteger(pedido.versao) && pedido.versao > 0 ? pedido.versao : 1,
      estado: pedido.estado,
      problemaId: pedido.problemaId || null,
      categoria: pedido.categoria || null,
      detalhes: codigos(pedido.detalhes, detalheValido, 8),
      tipo: catalogo.tipos[pedido.tipo] ? pedido.tipo : null,
      urgencia: ["urgente", "normal"].includes(pedido.urgencia) ? pedido.urgencia : null,
      regiao,
      quando: limparQuando(pedido.quando),
      vaga: limparVaga(pedido.vaga),
      vagaProposta: limparVaga(pedido.vagaProposta),
      estimativa: ehNumero(pedido.estimativa) ? pedido.estimativa : null,
      valorFinal: ehNumero(pedido.valorFinal) ? pedido.valorFinal : null,
      fotos: Number.isInteger(pedido.fotos) && pedido.fotos >= 0 ? Math.min(pedido.fotos, 3) : 0,
      avaliacao: Number.isInteger(pedido.avaliacao) && pedido.avaliacao >= 1 && pedido.avaliacao <= 5 ? pedido.avaliacao : null,
      recusas: codigos(pedido.recusas),
      profissionalAnterior: ouNulo(pedido.profissionalAnterior, ehCodigo) ?? null,
      remarcacao: pedido.remarcacao === true,
      motivoRecusa: MOTIVOS.includes(pedido.motivoRecusa) ? pedido.motivoRecusa : null,
      problemaRelatado: pedido.problemaRelatado === true,
      clienteRemovido: pedido.clienteRemovido === true,
      profissionalRemovido: pedido.profissionalRemovido === true,
      localizacaoCompartilhada: pedido.localizacaoCompartilhada === true,
      eventos: Array.isArray(pedido.eventos)
        ? pedido.eventos.filter((evento) => evento && ehCodigo(evento.tipo) && ehNumero(evento.em) && ehCodigo(evento.por))
          .slice(-40).map((evento) => ({ tipo: evento.tipo, em: evento.em, por: evento.por }))
        : [],
      criadoEm: ehNumero(pedido.criadoEm) ? pedido.criadoEm : null,
      atualizadoEm: ehNumero(pedido.atualizadoEm) ? pedido.atualizadoEm : null,
    };
  }

  function limparConta(conta) {
    if (!conta || typeof conta !== "object" || !ehCodigo(conta.id) || !["cliente", "profissional"].includes(conta.tipo)) return null;
    if (!contasDemo.perfis[conta.perfilDemo] || contasDemo.contaIdDe(conta.perfilDemo) !== conta.id) return null;
    if (!nomesPermitidos().has(conta.nome) || conta.nome !== contasDemo.perfis[conta.perfilDemo].nomePerfil) return null;
    if (!/^\d{4}$/.test(conta.pinDemonstracao || "")) return null;
    const resultado = {
      id: conta.id, tipo: conta.tipo, perfilDemo: conta.perfilDemo, nome: conta.nome, dadosDigitados: conta.dadosDigitados === true,
      regiao: conta.regiao && catalogo.regioes[conta.regiao] ? conta.regiao : null,
      preferencias: { periodo: ["manha", "tarde"].includes(conta.preferencias && conta.preferencias.periodo) ? conta.preferencias.periodo : null },
      lembrarPreferencias: conta.lembrarPreferencias === true,
      pinDemonstracao: conta.pinDemonstracao,
      sessao: conta.sessao && ehNumero(conta.sessao.criadaEm) ? { criadaEm: conta.sessao.criadaEm, encerrada: conta.sessao.encerrada === true } : null,
      tentativasPin: Number.isInteger(conta.tentativasPin) ? Math.max(0, Math.min(conta.tentativasPin, 3)) : 0,
      bloqueadaAte: ehNumero(conta.bloqueadaAte) ? conta.bloqueadaAte : null,
    };
    if (conta.tipo === "profissional") {
      const p = conta.profissional || {};
      if (!ehCodigo(p.id)) return null;
      resultado.profissional = {
        id: p.id,
        situacao: p.situacao === "aprovado" ? "aprovado" : "em_analise",
        identidadeVerificada: p.situacao === "aprovado" && p.identidadeVerificada === true,
        catalogo: p.catalogo === true,
        areas: codigos(p.areas, (valor) => Boolean(catalogo.categorias[valor])),
        especialidades: codigos(p.especialidades, (valor) => Boolean(catalogo.especialidades[valor])),
        regioes: codigos(p.regioes, (valor) => Boolean(catalogo.regioes[valor])),
        dias: Array.isArray(p.dias) ? p.dias.filter((dia) => Number.isInteger(dia) && dia >= 1 && dia <= 6) : [],
        periodos: codigos(p.periodos, (valor) => ["manha", "tarde"].includes(valor)),
        valorBase: Number.isInteger(p.valorBase) && p.valorBase >= 80 && p.valorBase <= 400 ? p.valorBase : null,
      };
    }
    return resultado;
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
    return {
      comando: limparValor(pendente.comando),
      contaId: ouNulo(pendente.contaId, ehCodigo) ?? null,
      pedidoId: ouNulo(pendente.pedidoId, ehCodigo) ?? null,
      versaoPedido: Number.isInteger(pendente.versaoPedido) ? pendente.versaoPedido : null,
      criadoEm: ehNumero(pendente.criadoEm) ? pendente.criadoEm : 0,
      proposito: ehCodigo(pendente.proposito) ? pendente.proposito : null,
      operacao: ehCodigo(pendente.operacao) ? pendente.operacao : null,
    };
  }

  function limparAparelho(aparelho) {
    const resultado = {
      perfilCliente: "bruno", perfilProfissional: "lia", perspectiva: "cliente", relogio: null, pendentes: {}, materializados: [], seq: { pedido: 0 },
      tema: "auto", atendimentoId: null,
    };
    if (!aparelho || typeof aparelho !== "object") return resultado;
    if (contasDemo.perfis[aparelho.perfilCliente] && contasDemo.perfis[aparelho.perfilCliente].tipo === "cliente") resultado.perfilCliente = aparelho.perfilCliente;
    if (contasDemo.perfis[aparelho.perfilProfissional] && contasDemo.perfis[aparelho.perfilProfissional].tipo === "profissional") resultado.perfilProfissional = aparelho.perfilProfissional;
    if (["cliente", "profissional"].includes(aparelho.perspectiva)) resultado.perspectiva = aparelho.perspectiva;
    const relogio = aparelho.relogio;
    if (relogio && ["real", "url", "cenario"].includes(relogio.modo) && ehNumero(relogio.agoraMs) && (relogio.origem === null || ehCodigo(relogio.origem))) {
      resultado.relogio = { modo: relogio.modo, origem: relogio.origem, agoraMs: relogio.agoraMs, deslocamentoMs: ehNumero(relogio.deslocamentoMs) ? relogio.deslocamentoMs : 0 };
    }
    if (aparelho.pendentes && typeof aparelho.pendentes === "object") {
      for (const [contaId, pendente] of Object.entries(aparelho.pendentes)) {
        const limpo = ehCodigo(contaId) && limparPendente(pendente);
        if (limpo) resultado.pendentes[contaId] = limpo;
      }
    }
    resultado.materializados = codigos(aparelho.materializados, (valor) => Boolean(contasDemo.perfis[valor]), contasDemo.ordem.length);
    if (TEMAS.includes(aparelho.tema)) resultado.tema = aparelho.tema;
    if (ehCodigo(aparelho.atendimentoId)) resultado.atendimentoId = aparelho.atendimentoId;
    if (aparelho.seq && Number.isInteger(aparelho.seq.pedido) && aparelho.seq.pedido >= 0) resultado.seq.pedido = aparelho.seq.pedido;
    return resultado;
  }

  function limparAgenda(agenda) {
    const resultado = { ajustes: {}, ocupadas: [] };
    if (!agenda || typeof agenda !== "object") return resultado;
    if (agenda.ajustes && typeof agenda.ajustes === "object") {
      for (const [id, ajuste] of Object.entries(agenda.ajustes)) {
        if (!ehCodigo(id) || !ajuste || typeof ajuste !== "object") continue;
        resultado.ajustes[id] = {
          dias: Array.isArray(ajuste.dias) ? ajuste.dias.filter((dia) => Number.isInteger(dia) && dia >= 1 && dia <= 6) : null,
          periodos: Array.isArray(ajuste.periodos) ? ajuste.periodos.filter((valor) => ["manha", "tarde"].includes(valor)) : null,
          inativo: ajuste.inativo === true,
        };
      }
    }
    if (Array.isArray(agenda.ocupadas)) {
      resultado.ocupadas = agenda.ocupadas.filter((item) => item && ehCodigo(item.profissionalId) && ehNumero(item.inicio))
        .slice(-50).map((item) => ({ profissionalId: item.profissionalId, inicio: item.inicio }));
    }
    return resultado;
  }

  // Valida e migra. Versão desconhecida ou dado corrompido: null (descartado com segurança).
  function limpar(dados) {
    if (!dados || typeof dados !== "object" || Array.isArray(dados)) return null;
    let origem = dados;
    if (origem.versao === undefined && origem.contas && origem.pedidos) origem = { ...origem, versao: 1 };
    if (origem.versao !== VERSAO) return null;
    const contas = {};
    for (const conta of Object.values(origem.contas || {})) {
      const limpa = limparConta(conta);
      if (limpa) contas[limpa.id] = limpa;
    }
    const pedidos = {};
    for (const pedido of Object.values(origem.pedidos || {})) {
      const limpo = limparPedido(pedido);
      if (limpo) pedidos[limpo.id] = limpo;
    }
    return {
      versao: VERSAO,
      revisao: Number.isInteger(origem.revisao) && origem.revisao >= 0 ? origem.revisao : 0,
      aparelho: limparAparelho(origem.aparelho),
      contas,
      pedidos,
      agenda: limparAgenda(origem.agenda),
      avisos: {
        armazenamentoIndisponivel: Boolean(origem.avisos && origem.avisos.armazenamentoIndisponivel),
        retomada: Boolean(origem.avisos && origem.avisos.retomada),
      },
    };
  }

  /*
   * opcoes.armazem: objeto no formato de Storage (os testes passam um falso).
   * opcoes.janela: alvo do evento "storage" (outra aba).
   */
  function criarArmazenamento(opcoes = {}) {
    let armazem = null;
    try {
      armazem = opcoes.armazem !== undefined ? opcoes.armazem : root.localStorage;
      if (armazem) {
        const teste = `${CHAVE}.teste`;
        armazem.setItem(teste, "1");
        armazem.removeItem(teste);
      }
    } catch {
      armazem = null;
    }
    if (armazem) {
      for (const antiga of CHAVES_ANTIGAS) {
        try {
          armazem.removeItem(antiga);
        } catch {
          // Sem permissão para apagar: a chave antiga é só ignorada.
        }
      }
    }
    let revisao = 0;
    let bloqueado = false;
    const ouvintesOutraAba = new Set();

    // Devolve o objeto gravado, null se não houver, ou undefined se estiver corrompido.
    function lerBruto() {
      if (!armazem) return null;
      let texto = null;
      try {
        texto = armazem.getItem(CHAVE);
        return texto ? JSON.parse(texto) : null;
      } catch {
        return texto ? undefined : null;
      }
    }

    function marcarOutraAba() {
      if (bloqueado) return;
      bloqueado = true;
      for (const ouvinte of ouvintesOutraAba) ouvinte();
    }

    const janela = opcoes.janela !== undefined ? opcoes.janela : (typeof root.addEventListener === "function" ? root : null);
    if (janela && armazem) {
      janela.addEventListener("storage", (evento) => {
        if (evento.key === CHAVE || evento.key === null) marcarOutraAba();
      });
    }

    return {
      CHAVE,
      get disponivel() {
        return Boolean(armazem);
      },
      get bloqueado() {
        return bloqueado;
      },
      carregar() {
        const bruto = lerBruto();
        const dados = bruto ? limpar(bruto) : null;
        revisao = dados ? dados.revisao : 0;
        return { dados, descartado: bruto !== null && !dados };
      },
      // Gravação atômica do objeto inteiro. Se outra aba gravou depois, para de gravar.
      salvar(dados) {
        if (!armazem || bloqueado) return false;
        const atual = lerBruto();
        if (atual && Number.isInteger(atual.revisao) && atual.revisao > revisao) {
          marcarOutraAba();
          return false;
        }
        const limpo = limpar({ ...dados, versao: VERSAO, revisao: revisao + 1 });
        if (!limpo) return false;
        try {
          armazem.setItem(CHAVE, JSON.stringify(limpo));
          revisao = limpo.revisao;
          return true;
        } catch {
          return false;
        }
      },
      apagar() {
        if (!armazem) return;
        try {
          armazem.removeItem(CHAVE);
        } catch {
          // Sem armazenamento: nada a apagar.
        }
        revisao = 0;
      },
      aoOutraAba(funcao) {
        ouvintesOutraAba.add(funcao);
      },
    };
  }

  const armazenamento = { CHAVE, CHAVES_ANTIGAS, VERSAO, CHAVES_RAIZ, TEMAS, limpar, limparPedido, limparConta, criarArmazenamento };
  SeuZe.armazenamento = armazenamento;
  if (typeof module === "object" && module.exports) module.exports = armazenamento;
})(globalThis);
