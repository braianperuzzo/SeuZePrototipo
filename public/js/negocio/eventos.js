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
    "reversao_comissao", "reversao_comissao_recebida", "reversao_obrigacao", "recuperacao_pendente", "devolucao_pedida", "disponibilidade_alterada", "quitacao", "cadastro_profissional", "pro_oferta", "remarcacao", "pro_desistencia", "agenda_datas_especiais", "acrescimo_data_aceito",
  ]);
  const REFERENCIAS = Object.freeze({ holdId: "hold", obrigacaoId: "obrigacao", cobrancaId: "tentativa", transacaoId: "transacao", provedorId: "eventoProvedor",
    lancamentoId: "lancamento", repasseId: "repasse", estornoId: "estorno", cicloId: "ciclo", finalidade: "finalidade", moeda: "moeda", motivo: "motivo", classeData: "classeData", ajusteId: "ajuste", reverteId: "lancamentoOriginal" });
  const PARTICIPANTES = Object.freeze(["humano", "ia", "script", "desconhecido"]);
  const LIMITE = 4000;
  const ORIGENS = Object.freeze(["participante", "coordenador", "operador", "provedor", "seed", "automacao", "desconhecida"]);
  // Origens que não entram nos indicadores observados de usuário.
  const FORA_DOS_INDICADORES = Object.freeze(["seed", "coordenador", "automacao"]);
  const COLUNAS = Object.freeze([
    "build", "runId", "scenarioId", "eventoId", "tipo", "pedido", "papel", "persona", "participante", "origem", "metodo", "categoria",
    "municipio", "estadoAnterior", "estadoNovo", "horaReal", "horaSimulada", "centavos", "instanteMonotonoMs", "duracaoMs", "revisao", "protocolo",
    ...Object.values(REFERENCIAS).filter((coluna) => !["ajuste", "lancamentoOriginal"].includes(coluna)), "inicioVigencia", "fimVigencia",
    "schemaCsv", "versaoEvento", "ambiente", "evidencia", "agente", "relogioOcorrencia", "escopoDuracao",
    "sabado", "domingo", "feriado", "conta", "profissional", "ajuste", "lancamentoOriginal", "eventosPerdidos", "tentativasRepasse", "nota", "cliente", "correlacao", "causa",
  ]);

  function novaRodada(scenarioId, criadaEm, anterior = {}) {
    const aleatorio = root.crypto?.randomUUID?.().replaceAll("-", "").slice(0, 16)
      || Math.random().toString(36).slice(2, 14);
    return {
      runId: `R-${aleatorio.toUpperCase()}`,
      scenarioId, criadaEm, participante: anterior.participante || "desconhecido",
      modo: anterior.modo || "moderado", ambiente: anterior.ambiente || null,
    };
  }

  function garantir(sessao) {
    if (!sessao.eventos) sessao.eventos = [];
    if (!sessao.rodada) sessao.rodada = { runId: "R0001", scenarioId: "livre", participante: "desconhecido", modo: "moderado", criadaEm: null };
    return sessao.eventos;
  }

  function identificarBuild(valor) {
    return typeof valor === "string" && /^(?:[a-f0-9]{6,40}|local-sha256-[a-f0-9]{64})$/i.test(valor) ? valor : null;
  }

  function registrar(sessao, dados) {
    garantir(sessao);
    const runId = sessao.rodada.runId;
    if (dados.chave) {
      const anterior = sessao.eventos.find((e) => e.runId === runId && e.tipo === dados.tipo && e.chave === dados.chave);
      if (anterior) return anterior;
    }
    const participante = dados.participante || sessao.rodada.participante;
    const pedido = dados.pedidoId && sessao.pedidos?.find((p) => p.id === dados.pedidoId);
    const ultimaSeq = Number(sessao.eventos.at(-1)?.id.slice(1)) || 0;
    const evento = {
      id: `E${String(ultimaSeq + 1).padStart(5, "0")}`, runId: sessao.rodada.runId, scenarioId: sessao.rodada.scenarioId,
      sabado: dados.vaga?.sabado ?? null, domingo: dados.vaga?.domingo ?? null, feriado: dados.vaga?.feriado || null,
      versao: 2, chave: dados.chave || null, ambiente: sessao.rodada.ambiente || null, build: identificarBuild(dados.build),
      contaId: dados.contaId || null, profissionalId: dados.profissionalId || pedido?.profissionalId || null, clienteId: pedido?.clienteId || null,
      tipo: dados.tipo, pedidoId: dados.pedidoId || null, papel: dados.papel || null, persona: dados.persona || null,
      participante: PARTICIPANTES.includes(participante) ? participante : "desconhecido", origem: ORIGENS.includes(dados.origem) ? dados.origem : "desconhecida",
      nota: Number.isInteger(dados.nota) && dados.nota >= 1 && dados.nota <= 5 ? dados.nota : null,
      metodo: dados.metodo || null, categoria: dados.categoria || null, municipioId: dados.municipioId || null,
      de: dados.de || null, para: dados.para || null, emReal: dados.emReal ?? null, emDemo: dados.emDemo ?? null,
      valor: Number.isSafeInteger(dados.valor) ? dados.valor : null,
      revisaoId: dados.revisaoId || null, protocolo: dados.protocolo || null,
      ...Object.fromEntries(Object.keys(REFERENCIAS).map((chave) => [chave, dados[chave] || null])),
      inicioVigencia: dados.inicioVigencia ?? null, fimVigencia: dados.fimVigencia ?? null,
    };
    if (evento.valor != null) evento.moeda ||= "BRL";
    sessao.eventos.push(evento);
    if (sessao.eventos.length > LIMITE) {
      const removidos = sessao.eventos.splice(0, sessao.eventos.length - LIMITE);
      sessao.eventosPerdidos = (sessao.eventosPerdidos || 0) + removidos.length;
    }
    return evento;
  }

  // Pseudônimo estável por rodada: nunca o identificador da conta.
  function pseudonimo(valor, sal) {
    if (!valor || !sal) return "";
    let soma = 2166136261;
    for (const letra of `${sal}:${valor}`) soma = Math.imul(soma ^ letra.charCodeAt(0), 16777619) >>> 0;
    return `p${soma.toString(36)}`;
  }

  // Escapa CSV e neutraliza fórmulas (=, +, -, @, tab, CR no início).
  function celula(valor) {
    let texto = valor === null || valor === undefined ? "" : String(valor);
    if (typeof valor !== "number" && /^(?:[\t\r\n]|\s*[=+@-])/.test(texto)) texto = `'${texto}`;
    return /[",\n\r;]/.test(texto) ? `"${texto.replace(/"/g, "\"\"")}"` : texto;
  }

  function iso(instante) {
    return Number.isSafeInteger(instante) && Math.abs(instante) <= 8640000000000000 ? new Date(instante).toISOString() : "";
  }

  function classificacao(e) {
    if (e.participante === "script" || e.participante === "ia") return "tecnica_automatizada";
    return e.participante === "humano" ? "usabilidade_simulada" : "desconhecida";
  }

  function agente(e) {
    if (["provedor", "automacao", "seed"].includes(e.origem)) return "sistema";
    if (!["participante", "operador", "coordenador"].includes(e.origem)) return "desconhecido";
    return PARTICIPANTES.includes(e.participante) ? e.participante : "desconhecido";
  }

  function exportarCsv(sessao, { runId, contaId } = {}) {
    const linhas = [COLUNAS.join(",")];
    const inteiro = (valor) => Number.isSafeInteger(valor) ? valor : null;
    const codigo = (valor) => typeof valor === "string" && /^[a-z][a-z0-9_]{0,47}$/i.test(valor) ? valor : "";
    const pedidos = new Set(Object.values(sessao.pedidos || {}).filter((p) => contaId && p.clienteId === contaId).map((p) => p.id));
    const pro = contaId && sessao.contas?.[contaId]?.profissional?.id;
    if (pro) for (const p of Object.values(sessao.pedidos || {})) if (p.profissionalId === pro) pedidos.add(p.id);
    for (const evento of sessao.eventos || []) {
      if (runId && evento.runId !== runId) continue;
      if (contaId && (!evento.runId || evento.runId !== sessao.rodada?.runId)) continue;
      if (contaId && !(evento.pedidoId ? pedidos.has(evento.pedidoId) : evento.contaId === contaId || (pro && evento.profissionalId === pro))) continue;
      const pseudo = (id) => pseudonimo(id, evento.runId);
      const referencias = {};
      for (const [chave, coluna] of Object.entries(REFERENCIAS)) {
        referencias[coluna] = chave.endsWith("Id") ? pseudo(evento[chave]) : codigo(evento[chave]);
      }
      const repasse = evento.repasseId && sessao.financeiro?.repasses?.[evento.repasseId];
      const daRodada = evento.runId === sessao.rodada?.runId;
      const valores = {
        build: identificarBuild(evento.build) || "desconhecido", runId: /^R[A-Z0-9-]{1,40}$/i.test(evento.runId || "") ? evento.runId : "", scenarioId: codigo(evento.scenarioId),
        eventoId: /^E[0-9]+$/.test(evento.id) ? evento.id : "", tipo: codigo(evento.tipo), pedido: pseudo(evento.pedidoId), papel: codigo(evento.papel), persona: pseudo(evento.persona),
        participante: PARTICIPANTES.includes(evento.participante) ? evento.participante : "desconhecido",
        origem: ORIGENS.includes(evento.origem) ? evento.origem : "desconhecida", metodo: codigo(evento.metodo),
        categoria: codigo(evento.categoria), municipio: /^\d{7}$/.test(evento.municipioId || "") ? evento.municipioId : "",
        estadoAnterior: codigo(evento.de), estadoNovo: codigo(evento.para), horaReal: iso(evento.emReal), horaSimulada: iso(evento.emDemo),
        centavos: inteiro(evento.valor), instanteMonotonoMs: inteiro(evento.monotonoMs), duracaoMs: inteiro(evento.duracaoMs),
        revisao: pseudo(evento.revisaoId), protocolo: pseudo(evento.protocolo), ...referencias,
        inicioVigencia: iso(evento.inicioVigencia), fimVigencia: iso(evento.fimVigencia),
        sabado: evento.sabado, domingo: evento.domingo, feriado: evento.feriado,
        nota: inteiro(evento.nota), schemaCsv: 2, versaoEvento: inteiro(evento.versao), ambiente: codigo(evento.ambiente),
        evidencia: classificacao(evento), agente: agente(evento), relogioOcorrencia: ["kit", "dispositivo"].includes(evento.relogio) ? evento.relogio : "desconhecido",
        escopoDuracao: evento.duracaoMs == null ? null : evento.tipo === "operacao_fim" ? "operacao_ativa" : "intervalo_ate_etapa",
        cliente: pseudo(evento.clienteId), correlacao: pseudo(evento.pedidoId || evento.cicloId || evento.protocolo),
        causa: pseudo(evento.provedorId || evento.reverteId || evento.ajusteId), conta: pseudo(evento.contaId), profissional: pseudo(evento.profissionalId), eventosPerdidos: sessao.eventosPerdidos || 0,
        tentativasRepasse: daRodada && repasse?.cobrancasIds?.map(pseudo).join("|") || "",
      };
      linhas.push(COLUNAS.map((coluna) => celula(valores[coluna])).join(","));
    }
    return `﻿${linhas.join("\r\n")}\r\n`;
  }

  function razao(numerador, denominador) {
    return { numerador, denominador, valor: denominador ? numerador / denominador : null };
  }

  // A janela de entrada é [inicio, fim). A maturação parte do início de cada pedido.
  function funil(sessao, { incluirPreparados = false, participante = "humano", filtro = () => true,
    inicio = null, fim = null, observadoAte = null, maturacaoMs = null } = {}) {
    const registros = (sessao.eventos || []).filter((e) => e.pedidoId && filtro(e));
    const coorte = new Map();
    let semData = 0;
    const chave = (e) => JSON.stringify([e.runId, e.pedidoId]);
    for (const e of registros) {
      if (e.tipo !== "pedido_criado" || (!incluirPreparados && (e.participante !== participante || e.origem !== "participante"))) continue;
      if ((inicio != null || fim != null || observadoAte != null || maturacaoMs != null) && e.emDemo == null) { semData++; continue; }
      if ((inicio != null && e.emDemo < inicio) || (fim != null && e.emDemo >= fim) || (observadoAte != null && e.emDemo > observadoAte)) continue;
      if (!coorte.has(chave(e))) coorte.set(chave(e), { em: e.emDemo, tipos: new Set() });
    }
    for (const e of registros) {
      const pedido = coorte.get(chave(e));
      if (!pedido || (!incluirPreparados && (e.participante !== participante || ["seed", "coordenador", "desconhecida"].includes(e.origem)))) continue;
      if (e.emDemo != null && (e.emDemo < pedido.em || (observadoAte != null && e.emDemo > observadoAte) ||
          (maturacaoMs != null && e.emDemo > pedido.em + maturacaoMs))) continue;
      if (e.emDemo == null && (observadoAte != null || maturacaoMs != null)) continue;
      pedido.tipos.add(e.tipo);
      if (e.tipo === "proposta_respondida" && e.para === "aceita") pedido.tipos.add("acordo");
      if (e.tipo === "repasse_solicitado" && e.valor > 0) pedido.tipos.add("elegivel");
    }
    const amostra = [...coorte.values()].filter((p) => maturacaoMs == null || (observadoAte != null && p.em + maturacaoMs <= observadoAte));
    const contar = (...tipos) => amostra.filter((p) => tipos.every((t) => p.tipos.has(t))).length;
    const total = amostra.length;
    const etapas = { iniciados: total, qualificados: contar("pedido_qualificado"), comOferta: contar("oferta_exibida"),
      enviados: contar("pedido_enviado"), acordos: amostra.filter((p) => ["acordo", "pre_reserva_criada", "reserva"].some((t) => p.tipos.has(t))).length,
      sinais: contar("sinal_confirmado"), reservas: contar("reserva"), realizados: contar("realizacao_confirmada"), aprovados: contar("valor_aprovado"),
      quitados: contar("quitacao"), elegiveis: contar("elegivel"), repasses: contar("elegivel", "repasse") };
    return { etapas, iniciados: total, incompletos: coorte.size - total, semData, abertos: amostra.filter((p) =>
      !["realizacao_confirmada", "cancelamento"].some((t) => p.tipos.has(t))).length, parcial: Boolean(sessao.eventosPerdidos),
      semOferta: amostra.filter((p) => p.tipos.has("sem_oferta") && !p.tipos.has("oferta_exibida")).length,
      oferta: razao(etapas.comOferta, total), reserva: razao(contar("reserva", "oferta_exibida"), etapas.comOferta),
      realizacao: razao(contar("realizacao_confirmada", "reserva"), etapas.reservas),
      conclusao: razao(contar("realizacao_confirmada", "valor_aprovado", "reserva"), etapas.reservas),
      quitacao: razao(contar("valor_aprovado", "quitacao"), etapas.aprovados), repasse: razao(etapas.repasses, etapas.elegiveis) };
  }

  function operacionais(sessao, { participante = "humano", inicio, fim } = {}) {
    const tipos = {}, motivos = {}, datas = {}, canceladosPorEtapa = {};
    let somaNotas = 0, notasConhecidas = 0;
    for (const e of sessao.eventos || []) {
      if ((participante && e.participante !== participante) || ["seed", "desconhecida"].includes(e.origem)) continue;
      if ((inicio != null || fim != null) && (e.emDemo == null || (inicio != null && e.emDemo < inicio) || (fim != null && e.emDemo >= fim))) continue;
      tipos[e.tipo] = (tipos[e.tipo] || 0) + 1;
      if (["cancelamento", "ocorrencia_aberta", "sem_oferta", "abandono", "remarcacao"].includes(e.tipo)) {
        const grupo = motivos[e.tipo] ||= {};
        const motivo = e.motivo || (e.tipo === "abandono" && e.para) || "desconhecido";
        grupo[motivo] = (grupo[motivo] || 0) + 1;
      }
      if (e.tipo === "avaliacao" && Number.isInteger(e.nota)) { somaNotas += e.nota; notasConhecidas++; }
      if (e.tipo === "cancelamento") {
        const etapa = e.de || "desconhecida";
        canceladosPorEtapa[etapa] = (canceladosPorEtapa[etapa] || 0) + 1;
      }
      if (e.tipo === "acrescimo_data_aceito") {
        const classe = e.classeData || "desconhecida";
        datas[classe] = (datas[classe] || 0) + 1;
      }
    }
    return { tipos, motivos, datas, canceladosPorEtapa, mediaEstrelas: notasConhecidas ? somaNotas / notasConhecidas : null, notasConhecidas, respostasAvaliacao: tipos.avaliacao || 0, parcial: Boolean(sessao.eventosPerdidos) };
  }

  const eventos = { TIPOS, ORIGENS, PARTICIPANTES, LIMITE, FORA_DOS_INDICADORES, COLUNAS, REFERENCIAS, novaRodada, garantir, identificarBuild, registrar, pseudonimo, celula, exportarCsv, funil, operacionais };
  SeuZe.eventos = eventos;
  if (typeof module === "object" && module.exports) module.exports = eventos;
})(globalThis);
