"use strict";

/*
 * Cenários de demonstração (seção 12 da v4). Cada cenário parte dos dados de
 * fábrica (substitui os dados da demonstração) e é montado pelo próprio motor
 * de conversa, com horários coerentes. Nenhum cenário depende de mensagens
 * guardadas: só contas, pedidos e relógio.
 *
 * principais: os 8 da seção 12, nesta ordem. mais: os da v3 que não
 * coincidem com eles, no grupo Avançado do painel.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const clock = dep("clock", "./clock.js");
  const eventos = dep("eventos", "./negocio/eventos.js");
  const dialog = dep("dialog", "./dialog.js");
  const contas = dep("contas", "./contas.js");
  const contasDemo = dep("contasDemo", "./data/contas-demo.js");

  // Datas concretas: quarta-feira 02/12/2026, terça-feira 01/12/2026 e domingo 06/12/2026.
  const QUARTA_10 = "2026-12-02T10:00";
  const REFERENCIA = "Oi, preciso de um encanador para consertar uma torneira que está pingando. Moro no Centro de Caxias do Sul e queria amanhã à tarde.";

  const texto = (valor, conversa = "cliente") => ({ tipo: "texto", texto: valor, conversa });
  const toque = (titulo, conversa = "cliente") => ({ tipo: "toque", titulo, conversa });
  const perfil = (id) => ({ tipo: "sistema", acao: "perfil", perfil: id });
  const demo = (acao, em) => ({ tipo: "demo", acao, em });
  const expirar = (id, horas = 25) => ({ tipo: "expirar", perfil: id, horas });
  const encerrar = (id) => ({ tipo: "encerrar", perfil: id });
  const aviso = (valor, conversa = "cliente") => ({ tipo: "aviso", texto: valor, conversa });

  const MARIANA_LIA_AMANHA = [
    perfil("mariana"),
    texto("Minha torneira da cozinha está pingando, amanhã à tarde, no Centro"),
    toque("Pedir à Lia"),
    toque("Aceitar", "profissional"),
    toque("Seguir com a reserva"),
  ];

  const ATE_O_SERVICO = [perfil("mariana"), texto("Minha torneira da cozinha está pingando, hoje à tarde, no Centro"), toque("Pedir à Lia"), toque("Aceitar", "profissional"), toque("Seguir com a reserva"), demo("avancar_servico", "15:45")];

  // Os 8 cenários da seção 12, nesta ordem.
  const principais = Object.freeze([
    {
      id: "principal", titulo: "Demonstração principal", descricao: "Mariana com sessão ativa, qua 10:00. Mensagem de referência no campo; roteiro de 30 a 40 s.",
      relogio: QUARTA_10, passos: [perfil("mariana")], rascunho: REFERENCIA,
    },
    { id: "novo", titulo: "Cliente novo com cadastro", descricao: "Bruno, qua 10:00. Mensagem de referência no campo; o pedido passa pelo cadastro.", relogio: QUARTA_10, passos: [perfil("bruno")], rascunho: REFERENCIA },
    {
      id: "mesmo_profissional", titulo: "Mesmo profissional da última vez", descricao: "Mariana pede de novo quem consertou a torneira dela.", relogio: QUARTA_10, passos: [perfil("mariana")],
      rascunho: "Oi Zé, minha torneira da cozinha voltou a pingar. Queria chamar o mesmo encanador da última vez, se ele puder amanhã depois das quatro.",
    },
    {
      id: "sessao_encerrada", titulo: "Sessão encerrada e volta ao ponto", descricao: "Mariana encerrou a sessão com um pedido esperando a Lia. Recarregue a página: o Seu Zé pede para entrar de novo e retoma o pedido.", relogio: QUARTA_10,
      passos: [perfil("mariana"), texto("Minha torneira da cozinha está pingando, amanhã à tarde, no Centro"), toque("Pedir à Lia"), encerrar("mariana")],
    },
    { id: "duas_necessidades", titulo: "Duas necessidades, uma delas o chuveiro", descricao: "Bruno, qua 10:00. Chuveiro e prateleira na mesma mensagem.", relogio: QUARTA_10, passos: [perfil("bruno")], rascunho: "preciso consertar o chuveiro e instalar uma prateleira, no centro de caxias do sul, sexta" },
    {
      id: "profissional_recebido", titulo: "Profissional com pedido recebido", descricao: "Mariana já pediu para a Joana. Toque em ⇄ para abrir a conversa dela e aceitar.", relogio: QUARTA_10,
      passos: [perfil("mariana"), texto("Minha torneira da cozinha está pingando, amanhã à tarde, no Centro"), toque("Pedir à Joana")],
    },
    { id: "preco_confianca", titulo: "Preço e confiança antes do pedido", descricao: "Bruno pergunta quanto custa; depois, pergunte se os profissionais são de confiança.", relogio: QUARTA_10, passos: [perfil("bruno")], rascunho: "quanto custa pra consertar uma torneira?" },
    {
      id: "pos_servico", titulo: "Pós-serviço: valor, pagamento e avaliação", descricao: "Mariana, qua 16:00. A Lia terminou e informou o valor: confira, pague no teste e avalie, ou toque em Tem algo errado.", relogio: "2026-12-02T16:00", inicio: "09:00",
      passos: [...ATE_O_SERVICO, demo("simular_resposta", "15:50")],
    },
  ]);

  // Cenários da v3 que não coincidem com os principais.
  const mais = Object.freeze([
    { id: "livre", titulo: "Conversa livre", descricao: "Perfil atual, relógio real, conversa vazia.", relogio: null, passos: [], manterPerfil: true },
    {
      id: "conclusao", titulo: "Serviço passou, falta concluir", descricao: "Mariana, qua 16:00. O horário com a Lia já passou; na conversa da Lia, toque em Concluí.", relogio: "2026-12-02T16:00", inicio: "09:00",
      passos: ATE_O_SERVICO,
    },
    { id: "sessao_expirada", titulo: "Mariana com sessão expirada", descricao: "Sessão vencida, qua 10:00.", relogio: QUARTA_10, passos: [perfil("mariana"), expirar("mariana")], rascunho: REFERENCIA },
    { id: "duas_areas", titulo: "Duas necessidades de áreas diferentes", descricao: "Bruno, qua 10:00. Tomada e descarga na mesma mensagem.", relogio: QUARTA_10, passos: [perfil("bruno")], rascunho: "preciso trocar uma tomada e consertar a descarga, em caxias do sul, sábado de manhã" },
    {
      id: "recusa", titulo: "Recusa", descricao: "Mariana, qua 10:00. Pedido enviado ao Rui, que vai recusar.", relogio: QUARTA_10,
      passos: [perfil("mariana"), texto("Minha torneira está pingando, em Garibaldi, amanhã à tarde"), toque("Pedir ao Rui")],
    },
    {
      id: "outro_horario", titulo: "Outro horário", descricao: "Mariana, qua 10:00. Pedido enviado ao Bento, que vai propor outro horário.", relogio: QUARTA_10,
      passos: [perfil("mariana"), texto("O cano embaixo da pia está vazando, só pingando, em Blumenau, amanhã à tarde"), toque("Pedir ao Bento")],
    },
    {
      id: "sem_profissionais", titulo: "Sem profissionais", descricao: "Bruno, dom 10:00. Eletricidade para hoje: ninguém livre e alternativas.", relogio: "2026-12-06T10:00",
      passos: [perfil("bruno"), texto("A tomada da sala está sem energia, só nesse ponto, hoje à tarde, no Centro")],
    },
    { id: "cancelamento", titulo: "Cancelamento", descricao: "Mariana, qua 10:00. Serviço confirmado com a Lia.", relogio: QUARTA_10, passos: MARIANA_LIA_AMANHA, rascunho: "Quero cancelar" },
    { id: "remarcacao", titulo: "Remarcação", descricao: "Mariana, qua 10:00. Serviço confirmado com a Lia.", relogio: QUARTA_10, passos: MARIANA_LIA_AMANHA, rascunho: "Na verdade prefiro sexta de manhã" },
    { id: "urgente_noite", titulo: "Urgente à noite", descricao: "Bruno, ter 21:30. Pedido urgente no campo.", relogio: "2026-12-01T21:30", passos: [perfil("bruno")], rascunho: "É urgente, o cano da pia estourou e está escorrendo" },
    { id: "emergencia", titulo: "Emergência", descricao: "Bruno, relógio real. Cheiro de gás no campo.", relogio: null, passos: [perfil("bruno")], rascunho: "Estou sentindo cheiro de gás na cozinha" },
    { id: "nao_atendido", titulo: "Serviço não atendido", descricao: "Bruno, relógio real. Pedido de pintor no campo.", relogio: null, passos: [perfil("bruno")], rascunho: "Preciso de um pintor" },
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
  ]);

  const lista = Object.freeze([...principais, ...mais]);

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
      sessao.aparelho.perfilCliente = contexto.perfis.perfilCliente || "bruno";
      sessao.aparelho.perfilProfissional = contexto.perfis.perfilProfissional || "lia";
      sessao.aparelho.perspectiva = contexto.perfis.perspectiva || "cliente";
    }
    // V5 (D7): sessões seguem o relógio real, mesmo quando o cenário fixa o relógio da demonstração.
    // A interface passa o relógio real; sem ele (testes sem navegador), vale o instante do próprio cenário.
    const real = typeof contexto.agoraRealSessao === "number" ? contexto.agoraRealSessao : fim;
    sessao.rodada = eventos.novaRodada(cenario.id, real, contexto.rodada);
    const opcoes = { config: contexto.config, build: contexto.build, aleatorio: () => 0.3712, agoraReal: real, origemEventos: "seed" };
    sessao = dialog.responder(sessao, { tipo: "sistema", acao: "iniciar" }, { ...opcoes, agora: instante }).sessao;
    for (const passo of cenario.passos) {
      if (passo.em) instante = clock.dataDaChave(dia, passo.em);
      const ctx = { ...opcoes, agora: instante };
      if (passo.tipo === "encerrar") {
        sessao.contas = contas.encerrarSessao(sessao.contas, contasDemo.contaIdDe(passo.perfil));
        continue;
      }
      if (passo.tipo === "expirar") {
        const contaId = contasDemo.contaIdDe(passo.perfil);
        const conta = sessao.contas[contaId];
        if (conta) sessao.contas = contas.expirarSessao(sessao.contas, contaId, real);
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
    for (const evento of sessao.eventos || []) evento.origem = "seed";
    sessao.aparelho.modo = sessao.rodada.modo;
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

  const cenarios = { lista, principais, mais, montar, REFERENCIA };
  SeuZe.cenarios = cenarios;
  if (typeof module === "object" && module.exports) module.exports = cenarios;
})(globalThis);
