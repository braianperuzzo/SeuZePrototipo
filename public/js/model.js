"use strict";

/*
 * Modelo do pedido. Funções puras: nunca alteram o pedido recebido.
 * Transição inválida devolve o mesmo objeto.
 *
 * O pedido não guarda texto livre: o problema é problemaId mais códigos em
 * detalhes, e fotos é só a quantidade (as imagens ficam na memória da página).
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});

  const ESTADOS = Object.freeze(["draft", "selected", "pending", "countered", "accepted", "declined", "reserved", "completed", "cancelled"]);
  const FINAIS = Object.freeze(["completed", "cancelled"]);
  const FORA_DE_ANDAMENTO = Object.freeze(["reserved", "completed", "cancelled"]);
  const ENVIADOS = Object.freeze(["pending", "countered", "accepted"]);
  const CAMPOS_PREFERENCIA = Object.freeze(["dia", "periodo", "depoisDe", "antesDe", "horario"]);
  const CAMPOS_MATERIAIS = Object.freeze(["categoria", "problemaId", "tipo", "regiao", "urgencia", "profissionalId", ...CAMPOS_PREFERENCIA]);
  const CAMPOS_HORARIO = Object.freeze(["dia", "periodo", "depoisDe", "antesDe", "horario"]);
  // V5: bairro dito pela pessoa é livre (não muda quem atende, que é por cidade).
  const CAMPOS_LIVRES = Object.freeze(["detalhes", "localizacaoCompartilhada", "fotos", "bairro"]);

  function preferenciaVazia() {
    return { dia: null, periodo: null, depoisDe: null, antesDe: null, horario: null };
  }

  function congelar(pedido) {
    Object.freeze(pedido.preferencia);
    Object.freeze(pedido.detalhes);
    Object.freeze(pedido.recusas);
    Object.freeze(pedido.eventos);
    return Object.freeze(pedido);
  }

  function copiar(pedido, mudancas) {
    return congelar({
      ...pedido,
      preferencia: { ...pedido.preferencia },
      detalhes: [...pedido.detalhes],
      recusas: [...pedido.recusas],
      eventos: [...pedido.eventos],
      ...mudancas,
    });
  }

  function criarPedido(id, dados = {}) {
    const base = {
      id,
      versao: 1,
      chave: null,
      clienteId: null,
      categoria: null,
      problemaId: null,
      detalhes: [],
      tipo: null,
      urgencia: null,
      preferencia: preferenciaVazia(),
      regiao: null,
      bairro: null,
      localizacaoCompartilhada: false,
      fotos: 0,
      profissionalId: null,
      profissionalAnterior: null,
      vaga: null,
      vagaProposta: null,
      remarcacao: false,
      reservaAnterior: null,
      recusas: [],
      motivoRecusa: null,
      estimativa: null,
      valorFinal: null,
      avaliacao: null,
      problemaRelatado: false,
      clienteRemovido: false,
      profissionalRemovido: false,
      eventos: [],
      criadoEm: null,
      atualizadoEm: null,
      estado: "draft",
    };
    const { preferencia, ...resto } = dados;
    return congelar({
      ...base, ...resto, preferencia: { ...base.preferencia, ...(preferencia || {}) },
      detalhes: [...(dados.detalhes || [])], recusas: [...(dados.recusas || [])], eventos: [...(dados.eventos || [])],
    });
  }

  // Acrescenta um evento ao histórico do pedido ({ tipo, em, por }), sem mudar estado.
  function comEvento(pedido, tipo, em, por) {
    return copiar(pedido, { eventos: [...pedido.eventos, Object.freeze({ tipo, em, por })], atualizadoEm: em });
  }

  // Junta o patch ao pedido, sem regras de estado. Útil para simular o resultado.
  function aplicarPatch(pedido, patch) {
    const mudancas = {};
    for (const campo of [...CAMPOS_LIVRES, "categoria", "problemaId", "tipo", "regiao", "urgencia", "profissionalId"]) {
      if (Object.prototype.hasOwnProperty.call(patch, campo)) mudancas[campo] = patch[campo];
    }
    const preferencia = { ...pedido.preferencia, ...(patch.preferencia || {}) };
    return copiar(pedido, { ...mudancas, preferencia, detalhes: mudancas.detalhes ? [...mudancas.detalhes] : [...pedido.detalhes] });
  }

  function camposAlterados(antes, depois) {
    const materiais = [];
    for (const campo of ["categoria", "problemaId", "tipo", "regiao", "urgencia", "profissionalId"]) {
      if (antes[campo] !== depois[campo]) materiais.push(campo);
    }
    for (const campo of CAMPOS_PREFERENCIA) {
      if (antes.preferencia[campo] !== depois.preferencia[campo]) materiais.push(campo);
    }
    const livres = CAMPOS_LIVRES.filter((campo) => (campo === "detalhes"
      ? antes.detalhes.join("|") !== depois.detalhes.join("|")
      : antes[campo] !== depois[campo]));
    return { materiais, livres };
  }

  function semProfissional(extra = {}) {
    return {
      estado: "draft", acordoId: null, valorAcordado: null, profissionalId: null, vaga: null, vagaProposta: null, estimativa: null, remarcacao: false, reservaAnterior: null, ...extra,
    };
  }

  /*
   * Aplica uma alteração conforme a tabela da seção 5.5.
   * Devolve { pedido, efeito, campos }, onde efeito é:
   * "sem_mudanca", "bloqueado", "nao_material", "atualizado", "desfez_escolha",
   * "invalidou" ou "requer_confirmacao".
   */
  function alterar(pedido, patch) {
    const proposto = aplicarPatch(pedido, patch);
    const { materiais, livres } = camposAlterados(pedido, proposto);
    if (!materiais.length && !livres.length) return { pedido, efeito: "sem_mudanca", campos: [] };
    if (FINAIS.includes(pedido.estado)) return { pedido, efeito: "bloqueado", campos: materiais.concat(livres) };
    if (!materiais.length) return { pedido: proposto, efeito: "nao_material", campos: livres };
    if (pedido.estado === "reserved") return { pedido, efeito: "requer_confirmacao", campos: materiais };

    const versao = pedido.versao + 1;
    if (pedido.estado === "draft") return { pedido: copiar(proposto, { versao }), efeito: "atualizado", campos: materiais };
    if (pedido.estado === "selected" || pedido.estado === "declined") {
      return { pedido: copiar(proposto, { versao, ...semProfissional() }), efeito: "desfez_escolha", campos: materiais };
    }
    return {
      pedido: copiar(proposto, { versao, ...semProfissional({ profissionalAnterior: pedido.profissionalId }) }),
      efeito: "invalidou",
      campos: materiais,
    };
  }

  // Só horário mudou? Então pode virar remarcação com o mesmo profissional.
  function soHorario(campos) {
    return campos.length > 0 && campos.every((campo) => CAMPOS_HORARIO.includes(campo));
  }

  /*
   * Alteração confirmada de um pedido reservado.
   * vagaMesmoProfissional: vaga do mesmo profissional compatível com a nova preferência, ou null.
   */
  function alterarReservado(pedido, patch, vagaMesmoProfissional) {
    if (pedido.estado !== "reserved") return { pedido, efeito: "sem_mudanca", campos: [] };
    const proposto = aplicarPatch(pedido, patch);
    const { materiais } = camposAlterados(pedido, proposto);
    if (!materiais.length) return { pedido, efeito: "sem_mudanca", campos: [] };
    const versao = pedido.versao + 1;
    if (soHorario(materiais) && vagaMesmoProfissional) {
      return {
        pedido: copiar(proposto, {
          versao, estado: "pending", vaga: vagaMesmoProfissional, vagaProposta: null, remarcacao: true,
          reservaAnterior: { acordoId: pedido.acordoId || null, vaga: pedido.vaga, preferencia: pedido.preferencia, estimativa: pedido.estimativa, valorAcordado: pedido.valorAcordado ?? null },
        }),
        efeito: "remarcacao",
        campos: materiais,
      };
    }
    return {
      pedido: copiar(proposto, { versao, ...semProfissional({ profissionalAnterior: pedido.profissionalId }) }),
      efeito: "nova_busca",
      campos: materiais,
    };
  }

  function escolher(pedido, profissionalId, vaga, estimativa) {
    if (!["draft", "declined"].includes(pedido.estado) || !profissionalId || !vaga) return pedido;
    return copiar(pedido, { estado: "selected", profissionalId, vaga, estimativa, vagaProposta: null, remarcacao: false });
  }

  function enviar(pedido) {
    if (pedido.estado !== "selected") return pedido;
    return copiar(pedido, { estado: "pending" });
  }

  function verOutras(pedido) {
    if (pedido.estado === "selected" || pedido.estado === "declined") return copiar(pedido, semProfissional());
    if (pedido.estado === "countered") {
      return copiar(pedido, { versao: pedido.versao + 1, ...semProfissional({ profissionalAnterior: pedido.profissionalId }) });
    }
    return pedido;
  }

  // Troca de profissional a pedido do cliente. Em reserved, só com forcar (depois da confirmação).
  function trocarProfissional(pedido, forcar = false) {
    if (pedido.estado === "selected" || pedido.estado === "declined") return copiar(pedido, semProfissional());
    if (ENVIADOS.includes(pedido.estado) || (forcar && pedido.estado === "reserved")) {
      return copiar(pedido, { versao: pedido.versao + 1, ...semProfissional({ profissionalAnterior: pedido.profissionalId }) });
    }
    return pedido;
  }

  function aceitar(pedido) {
    if (pedido.estado !== "pending") return pedido;
    return copiar(pedido, { estado: "accepted" });
  }

  function desistirRemarcacao(pedido) {
    if (!pedido.reservaAnterior) return pedido;
    return copiar(pedido, {
      ...pedido.reservaAnterior, estado: "reserved", versao: pedido.versao + 1,
      vagaProposta: null, remarcacao: false, reservaAnterior: null,
    });
  }

  function recusar(pedido, motivo = null) {
    if (pedido.estado !== "pending") return pedido;
    if (pedido.reservaAnterior) return desistirRemarcacao(pedido);
    return copiar(pedido, { estado: "declined", recusas: [...pedido.recusas, pedido.profissionalId], motivoRecusa: motivo });
  }

  function registrarMotivo(pedido, motivo) {
    if (pedido.estado === "cancelled" || !pedido.recusas.length) return pedido;
    return copiar(pedido, { motivoRecusa: motivo });
  }

  function proporHorario(pedido, vaga) {
    if (pedido.estado !== "pending" || !vaga) return pedido;
    return copiar(pedido, { estado: "countered", vagaProposta: vaga });
  }

  function aceitarProposta(pedido) {
    if (pedido.estado !== "countered" || !pedido.vagaProposta) return pedido;
    return copiar(pedido, { estado: "reserved", vaga: pedido.vagaProposta, vagaProposta: null, reservaAnterior: null });
  }

  function confirmar(pedido) {
    if (pedido.estado !== "accepted") return pedido;
    return copiar(pedido, { estado: "reserved", reservaAnterior: null });
  }

  function valorValido(valor) {
    return Number.isFinite(valor) && Math.round(valor * 100) / 100 === valor && valor >= 50 && valor <= 2000;
  }

  function concluir(pedido, valorFinal, { composicaoAprovada = false } = {}) {
    const valido = composicaoAprovada ? Number.isSafeInteger(Math.round(valorFinal * 100)) && valorFinal >= 0 : valorValido(valorFinal);
    if (pedido.estado !== "reserved" || !valido) return pedido;
    return copiar(pedido, { estado: "completed", valorFinal });
  }

  function cancelar(pedido) {
    if (FINAIS.includes(pedido.estado)) return pedido;
    return copiar(pedido, { estado: "cancelled", reservaAnterior: null });
  }

  function avaliar(pedido, nota) {
    if (pedido.estado !== "completed" || pedido.avaliacao !== null || !Number.isInteger(nota) || nota < 1 || nota > 5) return pedido;
    return copiar(pedido, { avaliacao: nota });
  }

  // O relato do cliente vai para a equipe (simulado); o pedido só guarda que houve relato.
  function relatarProblema(pedido) {
    if (pedido.estado !== "completed") return pedido;
    return copiar(pedido, { problemaRelatado: true });
  }

  function emAndamento(pedido) {
    return Boolean(pedido) && !FORA_DE_ANDAMENTO.includes(pedido.estado);
  }

  function ativoOuReservado(pedido) {
    return Boolean(pedido) && !FINAIS.includes(pedido.estado);
  }

  function centavos(valor) {
    return Math.round((valor + Number.EPSILON) * 100);
  }

  // Única fonte de valores: estimativa, valor final, comissão e líquido.
  function calcularValores(pedido, config) {
    const estimativa = pedido.estimativa;
    const valorFinal = pedido.valorFinal;
    const base = valorFinal ?? estimativa;
    if (base === null || base === undefined) return { estimativa, valorFinal, comissao: null, liquido: null };
    const comissaoCentavos = centavos(base * config.COMISSAO);
    return {
      estimativa,
      valorFinal,
      comissao: comissaoCentavos / 100,
      liquido: (centavos(base) - comissaoCentavos) / 100,
    };
  }

  const numeroInteiro = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const numeroCentavos = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // Formatador único de moeda: "R$ 180" ou, com centavos, "R$ 180,00".
  function formatarMoeda(valor, comCentavos = false) {
    const usarCentavos = comCentavos || !Number.isInteger(valor);
    return `R$ ${(usarCentavos ? numeroCentavos : numeroInteiro).format(valor)}`;
  }

  const model = {
    ESTADOS, FINAIS, FORA_DE_ANDAMENTO, ENVIADOS, CAMPOS_MATERIAIS, CAMPOS_PREFERENCIA, CAMPOS_HORARIO,
    criarPedido, comEvento, aplicarPatch, camposAlterados, alterar, alterarReservado, soHorario,
    escolher, enviar, verOutras, trocarProfissional, aceitar, recusar, desistirRemarcacao, registrarMotivo, proporHorario, aceitarProposta,
    confirmar, concluir, cancelar, avaliar, relatarProblema, valorValido,
    emAndamento, ativoOuReservado, calcularValores, formatarMoeda,
  };

  SeuZe.model = model;
  if (typeof module === "object" && module.exports) module.exports = model;
})(globalThis);
