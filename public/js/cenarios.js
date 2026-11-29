"use strict";

/*
 * Cenários de demonstração (seção 9). Cada cenário parte dos dados de
 * fábrica (substitui os dados da demonstração) e é montado pelo próprio motor
 * de conversa, com horários coerentes. Nenhum cenário depende de mensagens
 * guardadas: só contas, pedidos e relógio.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const clock = dep("clock", "./clock.js");
  const dialog = dep("dialog", "./dialog.js");
  const contas = dep("contas", "./contas.js");
  const contasDemo = dep("contasDemo", "./data/contas-demo.js");

  // Datas concretas: quarta-feira 02/12/2026, terça-feira 01/12/2026 e domingo 06/12/2026.
  const QUARTA_10 = "2026-12-02T10:00";
  const REFERENCIA = "Oi, preciso de um encanador para consertar uma torneira que está pingando. Moro no Centro e queria amanhã à tarde.";

  const texto = (valor, conversa = "cliente") => ({ tipo: "texto", texto: valor, conversa });
  const toque = (titulo, conversa = "cliente") => ({ tipo: "toque", titulo, conversa });
  const perfil = (id) => ({ tipo: "sistema", acao: "perfil", perfil: id });
  const demo = (acao, em) => ({ tipo: "demo", acao, em });
  const expirar = (id, horas = 25) => ({ tipo: "expirar", perfil: id, horas });
  const aviso = (valor, conversa = "cliente") => ({ tipo: "aviso", texto: valor, conversa });

  const MARIANA_LIA_AMANHA = [
    perfil("mariana"),
    texto("Minha torneira da cozinha está pingando, amanhã à tarde, no Centro"),
    toque("Pedir à Lia"),
    toque("Aceitar", "profissional"),
    toque("Confirmar"),
  ];

  const lista = Object.freeze([
    { id: "livre", titulo: "Conversa livre", descricao: "Perfil atual, relógio real, conversa vazia.", relogio: null, passos: [], manterPerfil: true },
    { id: "novo", titulo: "Cliente novo até o cadastro", descricao: "Ana, qua 10:00. Mensagem completa no campo.", relogio: QUARTA_10, passos: [perfil("ana")], rascunho: REFERENCIA },
    {
      id: "mesmo_profissional", titulo: "Mariana pede o mesmo profissional", descricao: "Mariana com sessão ativa, qua 10:00.", relogio: QUARTA_10, passos: [perfil("mariana")],
      rascunho: "Oi Zé, minha torneira da cozinha voltou a pingar. Queria chamar o mesmo encanador da última vez, se ele puder amanhã depois das quatro.",
    },
    { id: "sessao_expirada", titulo: "Mariana com sessão expirada", descricao: "Sessão criada há 25 h, qua 10:00.", relogio: QUARTA_10, passos: [perfil("mariana"), expirar("mariana")], rascunho: REFERENCIA },
    { id: "duas_necessidades", titulo: "Duas necessidades", descricao: "Ana, qua 10:00. Tomada e descarga na mesma mensagem.", relogio: QUARTA_10, passos: [perfil("ana")], rascunho: "preciso trocar uma tomada e consertar a descarga, zona sul, sábado de manhã" },
    {
      id: "recusa", titulo: "Recusa", descricao: "Mariana, qua 10:00. Pedido enviado ao Rui, que vai recusar.", relogio: QUARTA_10,
      passos: [perfil("mariana"), texto("Minha torneira está pingando, na Zona Sul, amanhã à tarde"), toque("Pedir ao Rui")],
    },
    {
      id: "outro_horario", titulo: "Outro horário", descricao: "Mariana, qua 10:00. Pedido enviado ao Bento, que vai propor outro horário.", relogio: QUARTA_10,
      passos: [perfil("mariana"), texto("O cano embaixo da pia está vazando, só pingando, na Zona Sul, amanhã à tarde"), toque("Pedir ao Bento")],
    },
    {
      id: "sem_profissionais", titulo: "Sem profissionais", descricao: "Ana, dom 10:00. Eletricidade para hoje: ninguém livre e alternativas.", relogio: "2026-12-06T10:00",
      passos: [perfil("ana"), texto("A tomada da sala está sem energia, só nesse ponto, hoje à tarde, no Centro")],
    },
    { id: "cancelamento", titulo: "Cancelamento", descricao: "Mariana, qua 10:00. Serviço confirmado com a Lia.", relogio: QUARTA_10, passos: MARIANA_LIA_AMANHA, rascunho: "Quero cancelar" },
    { id: "remarcacao", titulo: "Remarcação", descricao: "Mariana, qua 10:00. Serviço confirmado com a Lia.", relogio: QUARTA_10, passos: MARIANA_LIA_AMANHA, rascunho: "Na verdade prefiro sexta de manhã" },
    { id: "urgente_noite", titulo: "Urgente à noite", descricao: "Ana, ter 21:30. Pedido urgente no campo.", relogio: "2026-12-01T21:30", passos: [perfil("ana")], rascunho: "É urgente, o cano da pia estourou e está escorrendo" },
    { id: "emergencia", titulo: "Emergência", descricao: "Ana, relógio real. Cheiro de gás no campo.", relogio: null, passos: [perfil("ana")], rascunho: "Estou sentindo cheiro de gás na cozinha" },
    { id: "nao_atendido", titulo: "Serviço não atendido", descricao: "Ana, relógio real. Pedido de pintor no campo.", relogio: null, passos: [perfil("ana")], rascunho: "Preciso de um pintor" },
    {
      id: "retomada", titulo: "Retomada depois de recarregar", descricao: "Mariana com pedido aguardando a Lia.", relogio: QUARTA_10,
      passos: [perfil("mariana"), texto("Minha torneira da cozinha está pingando, amanhã à tarde, no Centro"), toque("Pedir à Lia"),
        aviso("Para ver a retomada, recarregue a página. As mensagens somem e o Seu Zé retoma o pedido.")],
    },
    {
      id: "profissional_novo", titulo: "Profissional novo se cadastra", descricao: "Carlos, perspectiva Profissional.", relogio: QUARTA_10,
      passos: [perfil("carlos")], rascunho: "quero trabalhar com vocês", perspectiva: "profissional",
    },
    {
      id: "lia_expirada", titulo: "Lia recebe pedido com sessão expirada", descricao: "Qua 10:00. Aceitar abre o acesso.", relogio: QUARTA_10,
      passos: [perfil("mariana"), texto("Minha torneira da cozinha está pingando, amanhã à tarde, no Centro"), toque("Pedir à Lia"), perfil("lia"), expirar("lia")],
      perspectiva: "profissional",
    },
    {
      id: "agenda_reserva", titulo: "Mudança de agenda com reserva", descricao: "Lia tenta tirar a quinta à tarde, com serviço confirmado.", relogio: QUARTA_10,
      passos: [...MARIANA_LIA_AMANHA, perfil("lia")], rascunho: "minha agenda", perspectiva: "profissional",
    },
    {
      id: "pos_servico", titulo: "Pós-serviço", descricao: "Mariana, qua 16:00. Serviço das 13:30 com a Lia já passou.", relogio: "2026-12-02T16:00", inicio: "09:00",
      passos: [perfil("mariana"), texto("Minha torneira da cozinha está pingando, hoje à tarde, no Centro"), toque("Pedir à Lia"), toque("Aceitar", "profissional"), toque("Confirmar"), demo("avancar_servico", "15:45")],
    },
  ]);

  function localizarAcao(sessao, titulo, conversa) {
    for (let i = sessao.mensagens.length - 1; i >= 0; i -= 1) {
      const mensagem = sessao.mensagens[i];
      if (mensagem.conversa !== conversa || mensagem.usada) continue;
      const acao = mensagem.acoes.find((item) => item.titulo === titulo);
      if (acao) return { mensagemId: mensagem.id, acaoId: acao.id };
    }
    throw new Error(`Cenário: ação "${titulo}" não encontrada em ${conversa}`);
  }

  /*
   * Monta o estado de um cenário. Devolve { sessao, relogio, perspectiva, rascunho }.
   * relogio é o instante de início (ms) ou null para o relógio real.
   * contexto.agoraReal: instante do relógio real (para cenários sem relógio fixo).
   */
  function montar(id, contexto = {}) {
    const cenario = lista.find((item) => item.id === id);
    if (!cenario) throw new Error(`Cenário desconhecido: ${id}`);
    const relogio = cenario.relogio ? clock.interpretarRelogio(cenario.relogio) : null;
    const fim = relogio !== null ? relogio : (contexto.agoraReal || clock.agoraMs());
    const dia = clock.chaveDia(fim);
    let instante = cenario.inicio ? clock.dataDaChave(dia, cenario.inicio) : fim - (cenario.passos.length * 2 + 2) * clock.MINUTO;
    let sessao = dialog.criarSessao();
    if (cenario.manterPerfil && contexto.perfis) {
      sessao.aparelho.perfilCliente = contexto.perfis.perfilCliente || "ana";
      sessao.aparelho.perfilProfissional = contexto.perfis.perfilProfissional || "lia";
      sessao.aparelho.perspectiva = contexto.perfis.perspectiva || "cliente";
    }
    const opcoes = { config: contexto.config, aleatorio: () => 0.3712 };
    sessao = dialog.responder(sessao, { tipo: "sistema", acao: "iniciar" }, { ...opcoes, agora: instante }).sessao;
    for (const passo of cenario.passos) {
      if (passo.em) instante = clock.dataDaChave(dia, passo.em);
      const ctx = { ...opcoes, agora: instante };
      if (passo.tipo === "expirar") {
        const contaId = contasDemo.contaIdDe(passo.perfil);
        const conta = sessao.contas[contaId];
        if (conta) sessao.contas = contas.atualizar(sessao.contas, contaId, { sessao: { criadaEm: fim - passo.horas * 3600 * 1000, encerrada: false } });
        continue;
      }
      if (passo.tipo === "aviso") {
        sessao.mensagens.push({
          id: `m${(sessao.seq += 1)}`, conversa: passo.conversa, perfil: sessao.aparelho.perfilCliente, profissionalId: null, autor: "sistema", tipo: "aviso",
          texto: passo.texto, em: instante, status: null, acoes: [], vinculo: null, usada: false, escolhida: null, exibida: true,
        });
        continue;
      }
      let entrada;
      if (passo.tipo === "toque") entrada = { tipo: "acao", ...localizarAcao(sessao, passo.titulo, passo.conversa) };
      else entrada = passo;
      sessao = dialog.responder(sessao, entrada, ctx).sessao;
      instante += 2 * clock.MINUTO;
    }
    if (cenario.perspectiva) sessao.aparelho.perspectiva = cenario.perspectiva;
    sessao = dialog.responder(sessao, { tipo: "sistema", acao: "perspectiva", perspectiva: sessao.aparelho.perspectiva }, { ...opcoes, agora: fim }).sessao;
    for (const mensagem of sessao.mensagens) {
      mensagem.exibida = true;
      if (mensagem.autor !== "ze" && mensagem.autor !== "sistema") mensagem.status = "lida";
    }
    return {
      sessao,
      relogio,
      perspectiva: sessao.aparelho.perspectiva,
      rascunho: cenario.rascunho || "",
    };
  }

  const cenarios = { lista, montar, REFERENCIA };
  SeuZe.cenarios = cenarios;
  if (typeof module === "object" && module.exports) module.exports = cenarios;
})(globalThis);
