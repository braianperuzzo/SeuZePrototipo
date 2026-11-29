"use strict";

/*
 * Contas, sessão e PIN de demonstração (seções 6.4 e 6.5). Funções puras
 * sobre o mapa de contas: nunca alteram o objeto recebido.
 *
 * exigirSessao é o único guarda das operações protegidas. Ele confere a
 * sessão e, quando recebe um pedido, se a conta é parte dele. Nenhuma outra
 * função decide sobre sessão.
 *
 * A sessão de 24 h é do Seu Zé e não tem relação com a janela de atendimento
 * de 24 h da Meta. O prazo é fixo, contado do último cadastro ou acesso.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const configPadrao = dep("config", "./config.js");
  const contasDemo = dep("contasDemo", "./data/contas-demo.js");

  const HORA = 3600 * 1000;
  const MINUTO = 60 * 1000;

  const OPERACOES = Object.freeze({
    livres: Object.freeze([
      "conversar", "saudar", "ver_servicos", "descrever", "enviar_foto", "ver_opcoes", "reordenar_opcoes", "ver_detalhes",
      "perguntas_gerais", "emergencia", "nao_atendido", "ler_pedido", "consultar_plano_pro", "cadastrar",
    ]),
    cliente: Object.freeze([
      "enviar_pedido", "aceitar_contraproposta", "confirmar", "remarcar", "cancelar", "trocar_profissional", "avaliar",
      "responder_profissional", "usar_endereco_salvo", "ver_historico", "repetir_servico", "mesmo_profissional",
      "abrir_conta", "editar_dados", "encerrar_sessao", "excluir_dados", "relatar_problema",
    ]),
    profissional: Object.freeze([
      "aceitar", "recusar", "propor_horario", "perguntar_cliente", "concluir", "informar_valor", "ver_endereco",
      "ver_ganhos", "editar_agenda", "editar_perfil", "abrir_conta_pro", "excluir_dados_pro", "encerrar_sessao_pro",
    ]),
  });

  function copiar(contas) {
    return { ...contas };
  }

  function sessaoAtiva(conta, agora, config = configPadrao) {
    if (!conta || !conta.sessao || conta.sessao.encerrada) return false;
    const criadaEm = conta.sessao.criadaEm;
    // Relógio da demonstração voltou para antes da sessão: não renova, conta como expirada.
    if (typeof criadaEm !== "number" || criadaEm > agora) return false;
    return agora - criadaEm < config.SESSAO_HORAS * HORA;
  }

  // "sem_conta", "ativa", "bloqueada", "encerrada" ou "expirada".
  function estadoSessao(conta, agora, config = configPadrao) {
    if (!conta) return "sem_conta";
    if (sessaoAtiva(conta, agora, config)) return "ativa";
    if (conta.bloqueadaAte && agora < conta.bloqueadaAte) return "bloqueada";
    if (conta.sessao && conta.sessao.encerrada) return "encerrada";
    return "expirada";
  }

  function tipoDaOperacao(operacao) {
    if (OPERACOES.livres.includes(operacao)) return "livre";
    if (OPERACOES.cliente.includes(operacao)) return "cliente";
    if (OPERACOES.profissional.includes(operacao)) return "profissional";
    return null;
  }

  function parteDoPedido(conta, pedido) {
    if (!pedido) return true;
    if (conta.tipo === "cliente") return pedido.clienteId === conta.id;
    return Boolean(conta.profissional) && pedido.profissionalId === conta.profissional.id;
  }

  /*
   * Guarda único. estado: { contas }. Devolve { ok: true } ou { ok: false, motivo },
   * com motivo "sem_conta", "expirada", "encerrada", "bloqueada", "sem_permissao"
   * ou "operacao_desconhecida".
   */
  function exigirSessao(estado, contaId, operacao, agora, opcoes = {}) {
    const config = opcoes.config || configPadrao;
    const tipo = tipoDaOperacao(operacao);
    if (tipo === "livre") return { ok: true };
    if (!tipo) return { ok: false, motivo: "operacao_desconhecida" };
    const conta = (estado.contas || {})[contaId];
    if (!conta) return { ok: false, motivo: "sem_conta" };
    if (conta.tipo !== tipo) return { ok: false, motivo: "sem_permissao" };
    const situacao = estadoSessao(conta, agora, config);
    if (situacao !== "ativa") return { ok: false, motivo: situacao };
    if (!parteDoPedido(conta, opcoes.pedido)) return { ok: false, motivo: "sem_permissao" };
    return { ok: true };
  }

  // PIN de 4 dígitos sem sequências triviais nem repetições (D7).
  function pinTrivial(pin) {
    const digitos = [...pin].map(Number);
    const iguais = digitos.every((digito) => digito === digitos[0]);
    const sobe = digitos.every((digito, indice) => indice === 0 || digito === digitos[indice - 1] + 1);
    const desce = digitos.every((digito, indice) => indice === 0 || digito === digitos[indice - 1] - 1);
    const parRepetido = pin.slice(0, 2) === pin.slice(2);
    return iguais || sobe || desce || parRepetido;
  }

  function gerarPin(aleatorio = Math.random, evitar = []) {
    for (let tentativa = 0; tentativa < 200; tentativa += 1) {
      const pin = String(Math.floor(aleatorio() * 10000)).padStart(4, "0");
      if (!pinTrivial(pin) && !evitar.includes(pin)) return pin;
    }
    return "4721";
  }

  function pinsEmUso(contas) {
    return Object.values(contas).map((conta) => conta.pinDemonstracao).concat(["2580", ...Object.values(contasDemo.PINS)]);
  }

  function novaSessao(agora) {
    return { criadaEm: agora, encerrada: false };
  }

  /*
   * Cadastro do cliente: cria a conta ou atualiza a do mesmo perfil, sem duplicar.
   * O nome guardado é sempre o do perfil de demonstração; o nome digitado fica
   * só na memória da aba (N1). dadosDigitados marca que houve dados digitados.
   */
  function cadastrarCliente(contas, perfilId, dados, agora, pin) {
    const id = contasDemo.contaIdDe(perfilId);
    const existente = contas[id];
    const conta = {
      id, tipo: "cliente", perfilDemo: perfilId,
      nome: contasDemo.perfis[perfilId].nomePerfil, regiao: dados.regiao || null, dadosDigitados: Boolean(dados.digitou),
      preferencias: existente ? existente.preferencias : { periodo: null },
      lembrarPreferencias: Boolean(dados.lembrar),
      pinDemonstracao: existente ? existente.pinDemonstracao : pin,
      sessao: novaSessao(agora), tentativasPin: 0, bloqueadaAte: null,
    };
    return { ...copiar(contas), [id]: conta };
  }

  // Cadastro do profissional: fica "em análise" até a aprovação simulada (D9).
  function cadastrarProfissional(contas, perfilId, dados, agora, pin) {
    const id = contasDemo.contaIdDe(perfilId);
    const existente = contas[id];
    const conta = {
      id, tipo: "profissional", perfilDemo: perfilId,
      nome: contasDemo.perfis[perfilId].nomePerfil, regiao: (dados.regioes || [])[0] || null, dadosDigitados: Boolean(dados.digitou),
      preferencias: { periodo: null }, lembrarPreferencias: false,
      pinDemonstracao: existente ? existente.pinDemonstracao : pin,
      sessao: novaSessao(agora), tentativasPin: 0, bloqueadaAte: null,
      profissional: {
        id: contasDemo.profissionalIdDe(perfilId),
        situacao: existente && existente.profissional && existente.profissional.situacao === "aprovado" ? "aprovado" : "em_analise",
        identidadeVerificada: Boolean(existente && existente.profissional && existente.profissional.identidadeVerificada),
        areas: [...(dados.areas || [])], especialidades: [...(dados.especialidades || [])], regioes: [...(dados.regioes || [])],
        dias: [...(dados.dias || [])], periodos: [...(dados.periodos || [])], valorBase: dados.valorBase,
      },
    };
    return { ...copiar(contas), [id]: conta };
  }

  // Aprovação simulada pela equipe: único caminho que marca identidade verificada.
  function aprovarProfissional(contas, contaId) {
    const conta = contas[contaId];
    if (!conta || !conta.profissional || conta.profissional.situacao !== "em_analise") return contas;
    return { ...copiar(contas), [contaId]: { ...conta, profissional: { ...conta.profissional, situacao: "aprovado", identidadeVerificada: true } } };
  }

  function atualizar(contas, contaId, mudancas) {
    const conta = contas[contaId];
    if (!conta) return contas;
    return { ...copiar(contas), [contaId]: { ...conta, ...mudancas } };
  }

  /*
   * Confere o PIN. Devolve { contas, ok, motivo, restam, liberaEm }.
   * Três erros seguidos bloqueiam por BLOQUEIO_MIN minutos do relógio da demonstração.
   */
  function conferirPin(contas, contaId, pin, agora, config = configPadrao) {
    const conta = contas[contaId];
    if (!conta) return { contas, ok: false, motivo: "sem_conta" };
    if (conta.bloqueadaAte && agora < conta.bloqueadaAte) return { contas, ok: false, motivo: "bloqueada", liberaEm: conta.bloqueadaAte };
    if (String(pin) === conta.pinDemonstracao) {
      return { contas: atualizar(contas, contaId, { sessao: novaSessao(agora), tentativasPin: 0, bloqueadaAte: null }), ok: true };
    }
    const tentativas = (conta.tentativasPin || 0) + 1;
    if (tentativas >= config.TENTATIVAS_PIN) {
      const liberaEm = agora + config.BLOQUEIO_MIN * MINUTO;
      return { contas: atualizar(contas, contaId, { tentativasPin: 0, bloqueadaAte: liberaEm }), ok: false, motivo: "bloqueada", liberaEm };
    }
    return { contas: atualizar(contas, contaId, { tentativasPin: tentativas, bloqueadaAte: null }), ok: false, motivo: "incorreto", restam: config.TENTATIVAS_PIN - tentativas };
  }

  function encerrarSessao(contas, contaId) {
    const conta = contas[contaId];
    if (!conta || !conta.sessao) return contas;
    return atualizar(contas, contaId, { sessao: { ...conta.sessao, encerrada: true } });
  }

  // Controle de demonstração: marca a sessão como vencida sem mexer no relógio.
  function expirarSessao(contas, contaId, agora, config = configPadrao) {
    const conta = contas[contaId];
    if (!conta) return contas;
    return atualizar(contas, contaId, { sessao: { criadaEm: agora - config.SESSAO_HORAS * HORA - MINUTO, encerrada: false } });
  }

  function desbloquear(contas, contaId) {
    if (!contas[contaId]) return contas;
    return atualizar(contas, contaId, { tentativasPin: 0, bloqueadaAte: null });
  }

  function remover(contas, contaId) {
    const copia = copiar(contas);
    delete copia[contaId];
    return copia;
  }

  /*
   * Conta de fábrica de um perfil (Mariana, Lia), com a sessão válida e o
   * horário de criação do momento em que o perfil é carregado pela primeira vez.
   */
  function contaDeFabrica(perfilId, agora) {
    const perfil = contasDemo.perfis[perfilId];
    if (!perfil || !perfil.conta) return null;
    const base = {
      id: contasDemo.contaIdDe(perfilId), tipo: perfil.tipo, perfilDemo: perfilId, nome: perfil.conta.nome,
      regiao: perfil.conta.regiao || null, preferencias: { ...(perfil.conta.preferencias || { periodo: null }) },
      lembrarPreferencias: Boolean(perfil.conta.lembrarPreferencias), pinDemonstracao: perfil.conta.pin,
      sessao: novaSessao(agora), tentativasPin: 0, bloqueadaAte: null,
    };
    if (perfil.tipo === "profissional") {
      base.profissional = {
        id: perfil.conta.profissionalId, situacao: "aprovado", identidadeVerificada: true, catalogo: true,
        areas: [perfil.conta.categoria || "hidraulica"], especialidades: [], regioes: [], dias: [], periodos: [], valorBase: null,
      };
    }
    return base;
  }

  const contas = {
    OPERACOES, sessaoAtiva, estadoSessao, exigirSessao, tipoDaOperacao, pinTrivial, gerarPin, pinsEmUso,
    cadastrarCliente, cadastrarProfissional, aprovarProfissional, atualizar, conferirPin, encerrarSessao, expirarSessao,
    desbloquear, remover, contaDeFabrica,
  };
  SeuZe.contas = contas;
  if (typeof module === "object" && module.exports) module.exports = contas;
})(globalThis);
