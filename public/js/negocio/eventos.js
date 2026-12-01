"use strict";

/*
 * Instrumentação da V5 ("Instrumentação, avaliação e aceite"). Cada evento
 * de negócio fica registrado com rodada, cenário, origem (participante,
 * coordenador, operador, provedor, seed ou automacao), tipo de participante
 * (humano, ia, script), método (toque, texto, audio), instante real e
 * demonstrativo e estado anterior e novo. Exportação CSV por lista positiva
 * de colunas, sem mensagens, voz, imagem, e-mail, senha, localização
 * precisa ou identificadores reais.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});

  const TIPOS = Object.freeze([
    "pedido_criado", "pedido_qualificado", "oferta_exibida", "sem_oferta", "profissional_selecionado", "pedido_enviado", "aceite", "recusa",
    "proposta_enviada", "proposta_respondida", "reserva", "cancelamento", "conclusao_fisica", "realizacao_confirmada", "valor_aprovado",
    "valor_contestado", "cobranca_criada", "pagamento_confirmado", "liquidacao", "comissao_reconhecida", "comissao_recebida", "repasse",
    "estorno", "ocorrencia_aberta", "ocorrencia_resolvida", "avaliacao", "recontratacao", "habilitacao", "operacao_inicio", "operacao_fim",
    "assistencia", "abandono", "objecao", "ocorrencia_reaberta", "lembrete_fechamento", "divergencia_financeira", "repasse_reenviado", "repasse_falhou",
    "pro_adesao", "pro_ativacao", "pro_renovacao", "pro_cancelamento", "pro_expiracao", "cadastro_cliente", "acesso",
    "valor_revisado", "valor_justificado", "ajuda_solicitada", "divergencia_persistente", "mediacao_proposta", "mediacao_aceita_prestador",
    "mediacao_recusada_prestador", "manifestacao_operacao", "solicitar_esclarecimentos", "orientar_revisao", "aceite_com_analise_financeira", "encaminhar_financeiro", "retomar_mediacao",
    "pre_reserva_criada", "pre_reserva_expirada", "pre_reserva_cancelada", "sinal_confirmado", "pagamento_solicitado", "pagamento_falhou",
    "cobranca_expirada", "cobranca_cancelada", "estorno_solicitado", "estorno_falhou", "repasse_solicitado", "obrigacao_criada", "obrigacao_profissional",
    "reversao_comissao", "reversao_comissao_recebida", "reversao_obrigacao", "recuperacao_pendente", "pro_desistencia", "agenda_datas_especiais", "acrescimo_data_aceito",
  ]);
  const REFERENCIAS = Object.freeze({ holdId: "hold", obrigacaoId: "obrigacao", cobrancaId: "tentativa", transacaoId: "transacao", provedorId: "eventoProvedor",
    lancamentoId: "lancamento", repasseId: "repasse", estornoId: "estorno", cicloId: "ciclo", finalidade: "finalidade", moeda: "moeda", motivo: "motivo", classeData: "classeData" });
  const ORIGENS = Object.freeze(["participante", "coordenador", "operador", "provedor", "seed", "automacao"]);
  // Origens que não entram nos indicadores observados de usuário.
  const FORA_DOS_INDICADORES = Object.freeze(["seed", "coordenador", "automacao"]);
  const COLUNAS = Object.freeze([
    "build", "runId", "scenarioId", "eventoId", "tipo", "pedido", "papel", "persona", "participante", "origem", "metodo", "categoria",
    "municipio", "estadoAnterior", "estadoNovo", "horaReal", "horaSimulada", "centavos", "instanteMonotonoMs", "duracaoMs", "revisao", "protocolo",
    ...Object.values(REFERENCIAS), "inicioVigencia", "fimVigencia",
  ]);

  function novaRodada(scenarioId, criadaEm, anterior = {}) {
    const aleatorio = root.crypto?.randomUUID?.().replaceAll("-", "").slice(0, 16)
      || Math.random().toString(36).slice(2, 14);
    return {
      runId: `R-${aleatorio.toUpperCase()}`,
      scenarioId, criadaEm, participante: anterior.participante || "humano",
      modo: anterior.modo || "moderado", ambiente: anterior.ambiente || null,
    };
  }

  function garantir(sessao) {
    if (!sessao.eventos) sessao.eventos = [];
    if (!sessao.rodada) sessao.rodada = { runId: "R0001", scenarioId: "livre", participante: "humano", modo: "moderado", criadaEm: null };
    return sessao.eventos;
  }

  function registrar(sessao, dados) {
    garantir(sessao);
    const ultimaSeq = Number(sessao.eventos.at(-1)?.id.slice(1)) || 0;
    const evento = {
      id: `E${String(ultimaSeq + 1).padStart(5, "0")}`, runId: sessao.rodada.runId, scenarioId: sessao.rodada.scenarioId,
      tipo: dados.tipo, pedidoId: dados.pedidoId || null, papel: dados.papel || null, persona: dados.persona || null,
      participante: dados.participante || sessao.rodada.participante, origem: ORIGENS.includes(dados.origem) ? dados.origem : "participante",
      metodo: dados.metodo || null, categoria: dados.categoria || null, municipioId: dados.municipioId || null,
      de: dados.de || null, para: dados.para || null, emReal: dados.emReal ?? null, emDemo: dados.emDemo ?? null,
      valor: Number.isSafeInteger(dados.valor) ? dados.valor : null,
      revisaoId: dados.revisaoId || null, protocolo: dados.protocolo || null,
      ...Object.fromEntries(Object.keys(REFERENCIAS).map((chave) => [chave, dados[chave] || null])),
      inicioVigencia: dados.inicioVigencia ?? null, fimVigencia: dados.fimVigencia ?? null,
    };
    if (evento.finalidade && evento.valor != null) evento.moeda ||= "BRL";
    sessao.eventos.push(evento);
    if (sessao.eventos.length > 4000) sessao.eventos.splice(0, sessao.eventos.length - 4000);
    return evento;
  }

  // Pseudônimo estável por rodada: nunca o identificador da conta.
  function pseudonimo(valor, sal) {
    if (!valor) return "";
    let soma = 2166136261;
    for (const letra of `${sal}:${valor}`) soma = Math.imul(soma ^ letra.charCodeAt(0), 16777619) >>> 0;
    return `p${soma.toString(36)}`;
  }

  // Escapa CSV e neutraliza fórmulas (=, +, -, @, tab, CR no início).
  function celula(valor) {
    let texto = valor === null || valor === undefined ? "" : String(valor);
    if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
    return /[",\n\r;]/.test(texto) ? `"${texto.replace(/"/g, "\"\"")}"` : texto;
  }

  function iso(instante) {
    return instante === null || instante === undefined ? "" : new Date(instante).toISOString();
  }

  function exportarCsv(sessao, { build = "local" } = {}) {
    const linhas = [COLUNAS.join(",")];
    const sal = (sessao.rodada && sessao.rodada.runId) || "R";
    for (const evento of sessao.eventos || []) {
      const valores = {
        build, runId: evento.runId, scenarioId: evento.scenarioId, eventoId: evento.id, tipo: evento.tipo, pedido: pseudonimo(evento.pedidoId, sal),
        papel: evento.papel, persona: evento.persona, participante: evento.participante, origem: evento.origem, metodo: evento.metodo,
        categoria: evento.categoria, municipio: evento.municipioId, estadoAnterior: evento.de, estadoNovo: evento.para,
        horaReal: iso(evento.emReal), horaSimulada: iso(evento.emDemo), centavos: evento.valor, instanteMonotonoMs: evento.monotonoMs, duracaoMs: evento.duracaoMs,
        revisao: evento.revisaoId, protocolo: evento.protocolo,
        ...Object.fromEntries(Object.entries(REFERENCIAS).map(([chave, coluna]) => [coluna, evento[chave]])),
        inicioVigencia: iso(evento.inicioVigencia), fimVigencia: iso(evento.fimVigencia),
      };
      linhas.push(COLUNAS.map((coluna) => celula(valores[coluna])).join(","));
    }
    return `﻿${linhas.join("\r\n")}\r\n`;
  }

  function razao(numerador, denominador) {
    return { numerador, denominador, valor: denominador ? numerador / denominador : null };
  }

  /*
   * Funil por pedidos distintos (R37): oferta/pedidos iniciados, reserva/pedidos
   * com oferta, conclusão/reservas. Indicadores observados usam participantes
   * humanos e excluem seed, coordenador e automação.
   */
  function funil(sessao, { incluirPreparados = false, filtro = () => true } = {}) {
    const validos = (sessao.eventos || []).filter((evento) => evento.pedidoId && filtro(evento)
      && (incluirPreparados || (evento.participante === "humano" && !FORA_DOS_INDICADORES.includes(evento.origem))));
    const pedidos = (tipos) => new Set(validos.filter((evento) => tipos.includes(evento.tipo)).map((evento) => evento.pedidoId));
    const iniciados = pedidos(["pedido_criado"]);
    const comOferta = new Set([...pedidos(["oferta_exibida"])].filter((id) => iniciados.has(id)));
    const semOferta = new Set([...pedidos(["sem_oferta"])].filter((id) => iniciados.has(id) && !comOferta.has(id)));
    const reservas = new Set([...pedidos(["reserva"])].filter((id) => comOferta.has(id)));
    const conclusoes = new Set([...pedidos(["valor_aprovado"])].filter((id) => reservas.has(id)));
    return {
      iniciados: iniciados.size, semOferta: semOferta.size,
      oferta: razao(comOferta.size, iniciados.size), reserva: razao(reservas.size, comOferta.size), conclusao: razao(conclusoes.size, reservas.size),
    };
  }

  const eventos = { TIPOS, ORIGENS, FORA_DOS_INDICADORES, COLUNAS, REFERENCIAS, novaRodada, garantir, registrar, pseudonimo, celula, exportarCsv, funil };
  SeuZe.eventos = eventos;
  if (typeof module === "object" && module.exports) module.exports = eventos;
})(globalThis);
