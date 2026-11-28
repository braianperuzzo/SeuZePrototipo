"use strict";

/*
 * Cenários de demonstração (seção 9). O histórico de cada cenário é gerado
 * pelo próprio motor de conversa, a partir de entradas roteirizadas com
 * horários coerentes, para que as mensagens sejam as mesmas do fluxo real.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const clock = dep("clock", "./clock.js");
  const dialog = dep("dialog", "./dialog.js");

  // Datas concretas: quarta-feira 02/12/2026, terça-feira 01/12/2026 e domingo 06/12/2026.
  const QUARTA_10 = "2026-12-02T10:00";

  const texto = (valor, conversa = "cliente") => ({ tipo: "texto", texto: valor, conversa });
  const toque = (titulo, conversa = "cliente") => ({ tipo: "toque", titulo, conversa });
  const demo = (acao, em) => ({ tipo: "demo", acao, em });

  const PRONTO = [
    texto("Oi, minha torneira está pingando"),
    texto("amanhã à tarde"),
    texto("Zona Sul"),
    toque("Seguir sem foto"),
  ];
  const LIA_AMANHA = [
    texto("Oi, minha torneira está pingando"),
    texto("amanhã à tarde"),
    texto("Centro"),
    toque("Seguir sem foto"),
    toque("Buscar profissionais"),
    texto("quero a Lia"),
    toque("Enviar pedido"),
    toque("Aceitar", "profissional"),
    toque("Confirmar"),
  ];
  const LIA_HOJE = [
    texto("Oi, minha torneira está pingando"),
    texto("hoje à tarde"),
    texto("Centro"),
    toque("Seguir sem foto"),
    toque("Buscar profissionais"),
    texto("quero a Lia"),
    toque("Enviar pedido"),
  ];

  const lista = Object.freeze([
    { id: "livre", titulo: "Conversa livre", descricao: "Relógio real e conversa vazia, como ao abrir a página.", relogio: null, passos: [] },
    { id: "pronto", titulo: "Pedido pronto para buscar", descricao: "Qua 10:00. Torneira pingando, Zona Sul, amanhã à tarde, no resumo.", relogio: QUARTA_10, passos: PRONTO },
    { id: "recusa", titulo: "Recusa", descricao: "Qua 10:00. Pedido enviado ao Rui, que vai recusar.", relogio: QUARTA_10, passos: [...PRONTO, toque("Buscar profissionais"), texto("quero o Rui"), toque("Enviar pedido")] },
    { id: "outro_horario", titulo: "Outro horário", descricao: "Qua 10:00. Pedido enviado ao Bento, que vai propor outro horário.", relogio: QUARTA_10, passos: [...PRONTO, toque("Buscar profissionais"), texto("quero o Bento"), toque("Enviar pedido")] },
    {
      id: "sem_profissionais", titulo: "Sem profissionais", descricao: "Dom 10:00. Eletricidade para hoje: ninguém livre e alternativas.", relogio: "2026-12-06T10:00",
      passos: [texto("Oi, a tomada da sala está sem energia"), toque("Só nesse ponto"), texto("hoje à tarde"), texto("Centro"), toque("Seguir sem foto"), toque("Buscar profissionais")],
    },
    { id: "cancelamento", titulo: "Cancelamento", descricao: "Qua 10:00. Atendimento confirmado com a Lia; mensagem pronta para cancelar.", relogio: QUARTA_10, passos: LIA_AMANHA, rascunho: "Quero cancelar" },
    { id: "remarcacao", titulo: "Remarcação", descricao: "Qua 10:00. Atendimento confirmado com a Lia; mensagem pronta para remarcar.", relogio: QUARTA_10, passos: LIA_AMANHA, rascunho: "Na verdade prefiro sexta de manhã" },
    { id: "urgente_noite", titulo: "Pedido urgente à noite", descricao: "Ter 21:30. Conversa vazia com um pedido urgente pronto para enviar.", relogio: "2026-12-01T21:30", passos: [], rascunho: "É urgente, o cano da pia estourou e está escorrendo" },
    { id: "emergencia", titulo: "Emergência", descricao: "Relógio real. Mensagem pronta sobre cheiro de gás.", relogio: null, passos: [], rascunho: "Estou sentindo cheiro de gás na cozinha" },
    { id: "nao_atendido", titulo: "Serviço não atendido", descricao: "Relógio real. Mensagem pronta pedindo um pintor.", relogio: null, passos: [], rascunho: "Preciso de um pintor" },
    { id: "profissional", titulo: "Profissional com pedido recebido", descricao: "Qua 10:00. A Lia recebeu um pedido de torneira no Centro, hoje à tarde.", relogio: QUARTA_10, passos: LIA_HOJE, perspectiva: "profissional" },
    {
      id: "pos_servico", titulo: "Pós-serviço", descricao: "Qua 16:00. Atendimento das 13:30 com a Lia já passou; pronto para concluir.", relogio: "2026-12-02T16:00",
      passos: [...LIA_HOJE, toque("Aceitar", "profissional"), toque("Confirmar"), demo("avancar_servico", "15:45")], inicio: "09:00",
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
   */
  function montar(id, contexto = {}) {
    const cenario = lista.find((item) => item.id === id);
    if (!cenario) throw new Error(`Cenário desconhecido: ${id}`);
    const relogio = cenario.relogio ? clock.interpretarRelogio(cenario.relogio) : null;
    let sessao = dialog.criarSessao();
    const dia = cenario.relogio ? cenario.relogio.slice(0, 10) : null;
    let instante = relogio;
    if (relogio !== null && cenario.passos.length) {
      instante = cenario.inicio ? clock.dataDaChave(dia, cenario.inicio) : relogio - (cenario.passos.length * 2 + 2) * clock.MINUTO;
    }
    for (const passo of cenario.passos) {
      if (passo.em) instante = clock.dataDaChave(dia, passo.em);
      const ctx = { ...contexto, agora: instante };
      let entrada;
      if (passo.tipo === "toque") entrada = { tipo: "acao", ...localizarAcao(sessao, passo.titulo, passo.conversa) };
      else if (passo.tipo === "demo") entrada = { tipo: "demo", acao: passo.acao };
      else entrada = passo;
      sessao = dialog.responder(sessao, entrada, ctx).sessao;
      instante += 2 * clock.MINUTO;
    }
    for (const mensagem of sessao.mensagens) {
      mensagem.exibida = true;
      if (mensagem.autor !== "ze") mensagem.status = "lida";
    }
    return {
      sessao,
      relogio,
      perspectiva: cenario.perspectiva || "cliente",
      rascunho: cenario.rascunho || "",
    };
  }

  const cenarios = { lista, montar };
  SeuZe.cenarios = cenarios;
  if (typeof module === "object" && module.exports) module.exports = cenarios;
})(globalThis);
