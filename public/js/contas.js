"use strict";

/*
 * Contas, sessão e acesso da V5 (D5). Funções puras sobre o mapa de contas:
 * nunca alteram o objeto recebido.
 *
 * Acesso por e-mail fictício e senha própria da demonstração. A senha nunca
 * chega aqui: a interface deriva o verificador (acesso.js, PBKDF2) e só ele
 * é comparado, em tempo constante. Código de recuperação descartável,
 * guardado só como verificador; ao ser usado, é trocado por outro.
 *
 * exigirSessao é o único guarda das operações protegidas. Ele confere a
 * sessão e, quando recebe um pedido, se a conta é parte dele.
 *
 * Sessões seguem o relógio real (D7), nunca o relógio da demonstração:
 * avançar o atendimento não pede login de novo. Sem "manter conectado", a
 * sessão vale só na aba em que foi aberta; com a opção, por
 * SESSAO_LEMBRAR_DIAS dias reais, revogada ao trocar a senha.
 *
 * Isto é isolamento funcional no navegador, não segurança de produção.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const configPadrao = dep("config", "./config.js");
  const contasDemo = dep("contasDemo", "./data/contas-demo.js");
  const acesso = dep("acesso", "./negocio/acesso.js");

  const HORA = 3600 * 1000;
  const MINUTO = 60 * 1000;
  const DIA = 24 * HORA;
  // Versão do texto de termos e privacidade aceito no cadastro.
  const VERSAO_TERMOS = 5;

  const OPERACOES = Object.freeze({
    livres: Object.freeze([
      "conversar", "saudar", "ver_servicos", "descrever", "enviar_foto", "enviar_audio", "ver_opcoes", "reordenar_opcoes", "ver_detalhes",
      "perguntas_gerais", "emergencia", "nao_atendido", "ler_pedido", "consultar_plano_pro", "cadastrar",
    ]),
    cliente: Object.freeze([
      "enviar_pedido", "aceitar_contraproposta", "propor_valor_cliente", "confirmar", "remarcar", "cancelar", "trocar_profissional", "avaliar",
      "responder_profissional", "usar_endereco_salvo", "ver_historico", "ver_ocorrencias", "repetir_servico", "mesmo_profissional",
      "abrir_conta", "editar_dados", "encerrar_sessao", "excluir_dados", "relatar_problema", "aprovar_valor", "contestar_valor",
      "pagar", "abrir_ocorrencia", "pedir_estorno",
    ]),
    profissional: Object.freeze([
      "aceitar", "recusar", "propor_horario", "propor_valor", "perguntar_cliente", "concluir", "informar_valor", "ver_endereco",
      "ver_ganhos", "editar_agenda", "editar_perfil", "abrir_conta_pro", "excluir_dados_pro", "encerrar_sessao_pro",
      "aderir_pro", "cancelar_pro", "ver_extrato", "abrir_ocorrencia_pro", "contestar_avaliacao",
    ]),
  });

  function copiar(contas) {
    return { ...contas };
  }

  function prazoDaSessao(sessao, config) {
    if (typeof sessao.expiraEm === "number") return sessao.expiraEm;
    return sessao.criadaEm + (sessao.lembrar ? config.SESSAO_LEMBRAR_DIAS * DIA : config.SESSAO_ABA_HORAS * HORA);
  }

  /*
   * Sessão ativa no relógio real. abaId: a aba que pergunta. Sessão sem
   * "manter conectado" só vale na aba em que foi aberta.
   */
  function sessaoAtiva(conta, agora, config = configPadrao, abaId = null) {
    if (!conta || !conta.sessao || conta.sessao.encerrada) return false;
    const { criadaEm } = conta.sessao;
    // Relógio voltou para antes da sessão: não renova, conta como expirada.
    if (typeof criadaEm !== "number" || criadaEm > agora) return false;
    if (agora >= prazoDaSessao(conta.sessao, config)) return false;
    if (!conta.sessao.lembrar && conta.sessao.abaId && abaId && conta.sessao.abaId !== abaId) return false;
    return true;
  }

  // "sem_conta", "ativa", "bloqueada", "encerrada", "outra_aba" ou "expirada".
  function estadoSessao(conta, agora, config = configPadrao, abaId = null) {
    if (!conta) return "sem_conta";
    if (sessaoAtiva(conta, agora, config, abaId)) return "ativa";
    if (conta.bloqueadaAte && agora < conta.bloqueadaAte) return "bloqueada";
    if (conta.sessao && conta.sessao.encerrada) return "encerrada";
    if (conta.sessao && !conta.sessao.lembrar && conta.sessao.abaId && abaId && conta.sessao.abaId !== abaId && agora < prazoDaSessao(conta.sessao, config)) return "outra_aba";
    return "expirada";
  }

  function tipoDaOperacao(operacao) {
    if (OPERACOES.livres.includes(operacao)) return "livre";
    if (OPERACOES.cliente.includes(operacao) && OPERACOES.profissional.includes(operacao)) return "ambos";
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
   * com motivo "sem_conta", "expirada", "encerrada", "outra_aba", "bloqueada",
   * "sem_permissao" ou "operacao_desconhecida". opcoes: { config, pedido, abaId }.
   */
  function exigirSessao(estado, contaId, operacao, agora, opcoes = {}) {
    const config = opcoes.config || configPadrao;
    const tipo = tipoDaOperacao(operacao);
    if (tipo === "livre") return { ok: true };
    if (!tipo) return { ok: false, motivo: "operacao_desconhecida" };
    const conta = (estado.contas || {})[contaId];
    if (!conta) return { ok: false, motivo: "sem_conta" };
    if (tipo !== "ambos" && conta.tipo !== tipo) return { ok: false, motivo: "sem_permissao" };
    const situacao = estadoSessao(conta, agora, config, opcoes.abaId || null);
    if (situacao !== "ativa") return { ok: false, motivo: situacao };
    if (!parteDoPedido(conta, opcoes.pedido)) return { ok: false, motivo: "sem_permissao" };
    return { ok: true };
  }

  function novaSessao(agora, { lembrar = false, abaId = null } = {}, config = configPadrao) {
    const sessao = { criadaEm: agora, lembrar: Boolean(lembrar), abaId: lembrar ? null : abaId, encerrada: false };
    sessao.expiraEm = prazoDaSessao({ ...sessao, expiraEm: null }, config);
    return sessao;
  }

  function atualizar(contas, contaId, mudancas) {
    const conta = contas[contaId];
    if (!conta) return contas;
    return { ...copiar(contas), [contaId]: { ...conta, ...mudancas } };
  }

  // E-mail já usado por outra conta deste ambiente.
  function emailEmUso(contas, email, excetoId = null) {
    const alvo = acesso.normalizarEmail(email);
    return Object.values(contas).some((conta) => conta.id !== excetoId && conta.email && acesso.normalizarEmail(conta.email) === alvo);
  }

  function profissionalPorEmail(contas, email) {
    const alvo = acesso.normalizarEmail(email);
    return alvo && Object.values(contas).find((conta) => conta.profissional && conta.credencial
      && acesso.normalizarEmail(conta.email) === alvo) || null;
  }

  function erroEmail(email) {
    const texto = acesso.normalizarEmail(email);
    if (!texto) return "Digite um e-mail";
    if (texto.length > 120 || !/^[^\s@]{1,64}@[^\s@.]+(\.[^\s@.]+)+$/.test(texto)) return "Confira o e-mail";
    return "";
  }

  function erroNome(nome) {
    const texto = String(nome || "").trim();
    if (texto.length < 2) return "Digite seu nome";
    if (texto.length > 60) return "Use até 60 caracteres";
    if (!/^\p{L}[\p{L}' -]*$/u.test(texto)) return "Use só letras no nome";
    return "";
  }

  function credencialValida(credencial) {
    return Boolean(credencial && Number.isInteger(credencial.iteracoes) && typeof credencial.sal === "string" && typeof credencial.verificador === "string");
  }

  /*
   * Cadastro do cliente. dados: { nome, email, regiao, lembrar (preferências),
   * manterConectado, credencial, recuperacao }. A credencial e a recuperação
   * já chegam derivadas. Devolve { contas, ok, motivo, campo }.
   */
  function cadastrarCliente(contas, perfilId, dados, agora, opcoes = {}) {
    return cadastrar(contas, perfilId, "cliente", dados, agora, opcoes);
  }

  // Cadastro do profissional: fica "em análise" até a equipe da ZeTech habilitar.
  function cadastrarProfissional(contas, perfilId, dados, agora, opcoes = {}) {
    if (contas[contasDemo.contaIdDe(perfilId)]) return { contas, ok: false, motivo: "ja_cadastrado", erro: "Esta conta já tem cadastro" };
    return cadastrar(contas, perfilId, "profissional", dados, agora, opcoes);
  }

  function cadastrar(contas, perfilId, tipo, dados, agora, opcoes) {
    const config = opcoes.config || configPadrao;
    const id = contasDemo.contaIdDe(perfilId);
    const existente = contas[id];
    const nome = String(dados.nome || "").trim().replace(/\s+/g, " ");
    const email = acesso.normalizarEmail(dados.email);
    const erroDoNome = erroNome(nome);
    if (erroDoNome) return { contas, ok: false, motivo: "nome", campo: "nome", erro: erroDoNome };
    const erroDoEmail = erroEmail(email);
    if (erroDoEmail) return { contas, ok: false, motivo: "email", campo: "email", erro: erroDoEmail };
    if (emailEmUso(contas, email, id)) return { contas, ok: false, motivo: "email_em_uso", campo: "email", erro: "Este e-mail já tem conta nesta demonstração" };
    const credencial = dados.credencial || (existente && existente.credencial) || null;
    // Sem Web Crypto: conta de convidado, só na memória da aba (o armazenamento nunca a grava).
    const convidado = dados.convidado === true && !credencialValida(credencial);
    if (!credencialValida(credencial) && !convidado) return { contas, ok: false, motivo: "senha", campo: "senha", erro: "Crie uma senha" };
    const conta = {
      id, tipo, perfilDemo: perfilId, nome, email, dadosDigitados: true,
      regiao: tipo === "cliente" ? (dados.regiao || null) : ((dados.regioes || [])[0] || null),
      enderecoPadraoId: existente ? existente.enderecoPadraoId || null : null,
      preferencias: existente ? existente.preferencias : { periodo: null },
      lembrarPreferencias: tipo === "cliente" ? Boolean(dados.lembrar) : false,
      credencial, recuperacao: dados.recuperacao || (existente && existente.recuperacao) || null,
      consentimento: { versao: VERSAO_TERMOS, em: agora }, fabrica: false, convidado,
      sessao: novaSessao(agora, { lembrar: dados.manterConectado, abaId: opcoes.abaId }, config), tentativas: 0, bloqueadaAte: null,
      criadaEm: existente && existente.criadaEm ? existente.criadaEm : agora,
    };
    if (tipo === "profissional") {
      const anterior = existente && existente.profissional;
      conta.profissional = {
        id: contasDemo.profissionalIdDe(perfilId),
        situacao: anterior && anterior.situacao === "aprovado" ? "aprovado" : "em_analise",
        identidadeVerificada: Boolean(anterior && anterior.identidadeVerificada),
        catalogo: Boolean(anterior && anterior.catalogo),
        areas: [...(dados.areas || [])], especialidades: [...(dados.especialidades || [])], regioes: [...(dados.regioes || [])],
        dias: [...(dados.dias || [])], periodos: [...(dados.periodos || [])], valorBase: dados.valorBase,
        motivoSituacao: null,
        historicoSituacao: [...((anterior && anterior.historicoSituacao) || []), { situacao: "em_analise", em: agora, autor: "profissional", motivo: null }].slice(-20),
      };
    }
    return { contas: { ...copiar(contas), [id]: conta }, ok: true };
  }

  /*
   * Confere e-mail e verificador da senha. Erro genérico: nunca diz se o
   * e-mail existe ou é de outra conta. TENTATIVAS_ACESSO erros seguidos
   * bloqueiam por BLOQUEIO_MIN minutos reais.
   * Devolve { contas, ok, motivo, liberaEm }.
   */
  function conferirSenha(contas, contaId, { email, verificador, manterConectado = false }, agora, opcoes = {}) {
    const config = opcoes.config || configPadrao;
    const conta = contas[contaId];
    if (!conta) return { contas, ok: false, motivo: "incorreto" };
    if (conta.bloqueadaAte && agora < conta.bloqueadaAte) return { contas, ok: false, motivo: "bloqueada", liberaEm: conta.bloqueadaAte };
    if (!conta.credencial) return { contas, ok: false, motivo: "sem_senha" };
    const mesmoEmail = conta.email && acesso.normalizarEmail(email) === acesso.normalizarEmail(conta.email);
    const confere = acesso.iguais(String(verificador || ""), conta.credencial.verificador);
    if (mesmoEmail && confere) {
      return { contas: atualizar(contas, contaId, { sessao: novaSessao(agora, { lembrar: manterConectado, abaId: opcoes.abaId }, config), tentativas: 0, bloqueadaAte: null }), ok: true };
    }
    const tentativas = (conta.tentativas || 0) + 1;
    if (tentativas >= config.TENTATIVAS_ACESSO) {
      const liberaEm = agora + config.BLOQUEIO_MIN * MINUTO;
      return { contas: atualizar(contas, contaId, { tentativas: 0, bloqueadaAte: liberaEm }), ok: false, motivo: "bloqueada", liberaEm };
    }
    return { contas: atualizar(contas, contaId, { tentativas, bloqueadaAte: null }), ok: false, motivo: "incorreto", restam: config.TENTATIVAS_ACESSO - tentativas };
  }

  /*
   * Recuperação local: o código descartável confere com o verificador guardado.
   * Troca a senha, gera outro código (recuperacaoNova) e revoga a sessão antiga.
   */
  function recuperar(contas, contaId, { email, verificadorCodigo, credencial, recuperacaoNova, recuperacao }, agora, opcoes = {}) {
    // A resposta do Flow traz o código novo em "recuperacao"; recuperacaoNova é o nome explícito.
    const codigoNovo = recuperacaoNova || recuperacao || null;
    const config = opcoes.config || configPadrao;
    const conta = contas[contaId];
    if (!conta || !conta.recuperacao) return { contas, ok: false, motivo: "incorreto" };
    if (conta.bloqueadaAte && agora < conta.bloqueadaAte) return { contas, ok: false, motivo: "bloqueada", liberaEm: conta.bloqueadaAte };
    const mesmoEmail = conta.email && acesso.normalizarEmail(email) === acesso.normalizarEmail(conta.email);
    if (!mesmoEmail || !acesso.iguais(String(verificadorCodigo || ""), conta.recuperacao.verificador) || !credencialValida(credencial)) {
      const tentativas = (conta.tentativas || 0) + 1;
      if (tentativas >= config.TENTATIVAS_ACESSO) {
        const liberaEm = agora + config.BLOQUEIO_MIN * MINUTO;
        return { contas: atualizar(contas, contaId, { tentativas: 0, bloqueadaAte: liberaEm }), ok: false, motivo: "bloqueada", liberaEm };
      }
      return { contas: atualizar(contas, contaId, { tentativas, bloqueadaAte: null }), ok: false, motivo: "incorreto" };
    }
    return {
      contas: atualizar(contas, contaId, {
        credencial, recuperacao: codigoNovo, sessao: novaSessao(agora, { abaId: opcoes.abaId }, config), tentativas: 0, bloqueadaAte: null,
      }),
      ok: true,
    };
  }

  // Troca de senha com a sessão ativa: revoga "manter conectado" (nova sessão só nesta aba).
  function trocarSenha(contas, contaId, credencial, agora, opcoes = {}) {
    const conta = contas[contaId];
    if (!conta || !credencialValida(credencial)) return contas;
    return atualizar(contas, contaId, { credencial, sessao: novaSessao(agora, { abaId: opcoes.abaId }, opcoes.config || configPadrao) });
  }

  function encerrarSessao(contas, contaId) {
    const conta = contas[contaId];
    if (!conta || !conta.sessao) return contas;
    return atualizar(contas, contaId, { sessao: { ...conta.sessao, encerrada: true } });
  }

  // Controle de demonstração: marca a sessão como vencida sem mexer em relógio nenhum.
  function expirarSessao(contas, contaId, agora) {
    const conta = contas[contaId];
    if (!conta) return contas;
    const criadaEm = conta.sessao && conta.sessao.criadaEm <= agora ? conta.sessao.criadaEm : agora - MINUTO;
    return atualizar(contas, contaId, { sessao: { criadaEm, expiraEm: agora - 1, lembrar: false, abaId: null, encerrada: false } });
  }

  // Restauração explícita do perfil de avaliação pelo coordenador (perfis de fábrica sem senha).
  function restaurarAcesso(contas, contaId, agora, opcoes = {}) {
    const conta = contas[contaId];
    if (!conta) return contas;
    return atualizar(contas, contaId, { sessao: novaSessao(agora, { lembrar: true }, opcoes.config || configPadrao), tentativas: 0, bloqueadaAte: null });
  }

  function desbloquear(contas, contaId) {
    if (!contas[contaId]) return contas;
    return atualizar(contas, contaId, { tentativas: 0, bloqueadaAte: null });
  }

  function remover(contas, contaId) {
    const copia = copiar(contas);
    delete copia[contaId];
    return copia;
  }

  // Habilitação pela operação ZeTech: único caminho que marca identidade verificada.
  function mudarSituacao(contas, contaId, situacao, { autor = "operador", motivo = null, em = null } = {}) {
    const conta = contas[contaId];
    if (!conta || !conta.profissional) return contas;
    const atual = conta.profissional.situacao;
    const permitidas = {
      em_analise: ["aprovado", "pendencia", "rejeitado"],
      pendencia: ["em_analise", "aprovado", "rejeitado"],
      rejeitado: ["em_analise"],
      aprovado: ["suspenso", "inativo"],
      inativo: ["aprovado"],
      suspenso: ["aprovado"],
    };
    if (!(permitidas[atual] || []).includes(situacao)) return contas;
    const profissional = {
      ...conta.profissional, situacao, motivoSituacao: motivo,
      identidadeVerificada: conta.profissional.catalogo && conta.profissional.identidadeVerificada === true,
      historicoSituacao: [...(conta.profissional.historicoSituacao || []), { situacao, em, autor, motivo }].slice(-20),
    };
    return { ...copiar(contas), [contaId]: { ...conta, profissional } };
  }

  function aprovarProfissional(contas, contaId, opcoes = {}) {
    return mudarSituacao(contas, contaId, "aprovado", opcoes);
  }

  /*
   * Conta de fábrica de um perfil, com sessão "manter conectado" aberta no
   * momento em que o perfil é carregado pela primeira vez e sem senha
   * compartilhada (D5: o segredo de teste de login é definido na preparação local).
   */
  function contaDeFabrica(perfilId, agora, config = configPadrao) {
    const perfil = contasDemo.perfis[perfilId];
    if (!perfil || !perfil.conta) return null;
    const base = {
      id: contasDemo.contaIdDe(perfilId), tipo: perfil.tipo, perfilDemo: perfilId, nome: perfil.conta.nome, email: perfil.conta.email || null,
      regiao: perfil.conta.regiao || null, enderecoPadraoId: null, preferencias: { ...(perfil.conta.preferencias || { periodo: null }) },
      lembrarPreferencias: Boolean(perfil.conta.lembrarPreferencias), credencial: null, recuperacao: null, consentimento: null, fabrica: true,
      sessao: novaSessao(agora, { lembrar: true }, config), tentativas: 0, bloqueadaAte: null, criadaEm: agora,
    };
    if (perfil.tipo === "profissional") {
      base.profissional = {
        id: perfil.conta.profissionalId, situacao: "aprovado", identidadeVerificada: true, catalogo: true,
        areas: [perfil.conta.categoria || "hidraulica"], especialidades: [], regioes: [], dias: [], periodos: [], valorBase: null,
        motivoSituacao: null, historicoSituacao: [],
      };
    }
    return base;
  }

  const contas = {
    OPERACOES, VERSAO_TERMOS, sessaoAtiva, estadoSessao, exigirSessao, tipoDaOperacao, novaSessao, emailEmUso, erroEmail, erroNome,
    cadastrarCliente, cadastrarProfissional, conferirSenha, recuperar, trocarSenha, aprovarProfissional, mudarSituacao, atualizar, emailEmUso, profissionalPorEmail,
    encerrarSessao, expirarSessao, restaurarAcesso, desbloquear, remover, contaDeFabrica,
  };
  SeuZe.contas = contas;
  if (typeof module === "object" && module.exports) module.exports = contas;
})(globalThis);
