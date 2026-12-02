"use strict";

/*
 * Domínio da V5, sem interface: financeiro (A01, A05, competência, D1),
 * Pro (A06), propostas (A02), ocorrências e reputação (A10), funil e CSV
 * (A11, R37), localização (A09) e acesso (A08).
 */
const assert = require("node:assert/strict");
const test = require("node:test");
const financeiro = require("../public/js/negocio/financeiro.js");
const assinaturas = require("../public/js/negocio/assinaturas.js");
const propostas = require("../public/js/negocio/propostas.js");
const ocorrencias = require("../public/js/negocio/ocorrencias.js");
const avaliacoes = require("../public/js/negocio/avaliacoes.js");
const eventos = require("../public/js/negocio/eventos.js");
const localizacao = require("../public/js/negocio/localizacao.js");
const acesso = require("../public/js/negocio/acesso.js");

const NOV30 = new Date(2026, 10, 30, 16, 0).getTime();
const DEZ01 = new Date(2026, 11, 1, 10, 0).getTime();
const MIN = 60 * 1000;

function servicoAprovado(fin, { pedidoId = "P1", itens = { maoDeObra: 19000 }, em = NOV30 } = {}) {
  const { fechamento } = financeiro.declararFechamento(fin, { pedidoId, profissionalId: "h4", clienteId: "conta-0002", itens, em });
  financeiro.aprovarFechamento(fin, { fechamentoId: fechamento.id, clienteId: "conta-0002", em });
  const { cobranca } = financeiro.criarCobranca(fin, { finalidade: "servico", objetoId: pedidoId, valor: fechamento.composicao.total, pagadorId: "conta-0002", recebedorId: "h4", fechamentoId: fechamento.id, em, venceEm: em + 15 * MIN });
  return { fechamento, cobranca };
}

test("D1: composição em centavos, base sem materiais, comissão meio centavo para cima", () => {
  assert.deepEqual(pick(financeiro.compor({ maoDeObra: 19000 })), { base: 19000, total: 19000, comissao: 2850, liquido: 16150 });
  assert.deepEqual(pick(financeiro.compor({ maoDeObra: 15500 })), { base: 15500, total: 15500, comissao: 2325, liquido: 13175 });
  // Exemplo aprovado pelo responsável: R$ 190 de mão de obra + R$ 40 de materiais.
  assert.deepEqual(pick(financeiro.compor({ maoDeObra: 19000, materiais: 4000 })), { base: 19000, total: 23000, comissao: 2850, liquido: 20150 });
  assert.equal(financeiro.compor({ maoDeObra: 10003 }).comissao, 1500, "1500,45 arredonda para baixo");
  assert.equal(financeiro.compor({ maoDeObra: 10010 }).comissao, 1502, "1501,5 arredonda para cima");
  assert.equal(financeiro.compor({ maoDeObra: 20000, desconto: 1000 }).base, 19000, "desconto sai da base, uma vez");
  assert.throws(() => financeiro.compor({ maoDeObra: 1000, desconto: 2000 }));
  assert.throws(() => financeiro.compor({ maoDeObra: 190.5 }));
  assert.equal(financeiro.formatar(19000), "R$ 190");
  assert.equal(financeiro.formatar(16150), "R$ 161,50");
  assert.equal(financeiro.formatar(123456), "R$ 1.234,56");
});

function pick(c) {
  return { base: c.base, total: c.total, comissao: c.comissao, liquido: c.liquido };
}

test("V6-12: só o aceite das partes na revisão vigente regulariza as novas rubricas", () => {
  const fin = financeiro.vazio();
  const partes = { pedidoId: "P1", profissionalId: "r6", clienteId: "bruno" };
  const itens = { maoDeObra: 20000, materiais: 6000 };
  const acordo = { id: "A1", pedidoId: "P1", autorId: "bruno", destinatarioId: "elias", estado: "aceita",
    composicao: financeiro.compor({ maoDeObra: 17000 }) };
  const f = financeiro.declararFechamento(fin, { ...partes, autorId: "elias", itens, acordoId: acordo.id, propostaAceita: acordo, em: NOV30 }).fechamento;
  const aprovar = (fechamentoId, extra = {}) => financeiro.aprovarFechamento(fin, { fechamentoId, clienteId: "bruno", em: DEZ01, ...extra });
  assert.equal(aprovar(f.id, { aceitarNovasCondicoes: true }).motivo, "politica_pendente");
  assert.equal(aprovar(f.id, { aceiteComercial: true }).politicaBloqueada, true);
  assert.equal(financeiro.condicoesPendentes(f), true);
  assert.equal(financeiro.criarCobranca(fin, { finalidade: "servico", objetoId: "P1", valor: 26000, pagadorId: "bruno",
    recebedorId: "r6", fechamentoId: f.id, em: DEZ01, venceEm: DEZ01 + MIN }).motivo, "politica_pendente");
  financeiro.contestarFechamento(fin, { fechamentoId: f.id, clienteId: "bruno", em: DEZ01, motivo: "diferente" });
  const revisao = financeiro.revisarFechamento(fin, { fechamentoId: f.id, itens, justificativa: "conciliacao", em: DEZ01,
    mediada: true, autorId: "operador" }).fechamento;
  assert.equal(aprovar(revisao.id, { aceitarNovasCondicoes: true }).ok, false);
  financeiro.responderPropostaMediada(fin, { fechamentoId: revisao.id, profissionalId: "r6", autorId: "elias", aceitar: true, em: DEZ01 });
  assert.equal(aprovar(f.id, { aceitarNovasCondicoes: true }).motivo, "revisao_antiga");
  assert.equal(aprovar(revisao.id, { clienteId: "outro", aceitarNovasCondicoes: true }).motivo, "sem_permissao");
  assert.equal(aprovar(revisao.id, { aceiteComercial: true }).motivo, "politica_pendente");
  assert.deepEqual(fin.lancamentos, []);
  assert.equal(aprovar(revisao.id, { aceitarNovasCondicoes: true }).politicaBloqueada, false);
  assert.equal(aprovar(revisao.id, { aceitarNovasCondicoes: true }).repetido, true);
  assert.deepEqual(fin.lancamentos.map(l => [l.tipo, l.valor]), [["comissao_reconhecida", 3000], ["obrigacao_profissional", 23000]]);
  assert.equal(financeiro.condicoesPendentes(f), true);
  assert.equal(revisao.composicaoAcordada.total, 17000);
});

test("V6-09: sinal e saldo usam a composição em centavos e preservam a precisão no limite", () => {
  const exemplos = [
    [{ maoDeObra: 19000 }, [19000, 19000, 2850, 16150, 3800, 15200]],
    [{ maoDeObra: 19000, deslocamento: 2000, adicionais: 4000, desconto: 1000, materiais: 6000 },
      [24000, 30000, 3600, 26400, 4800, 25200]],
  ];
  for (const [itens, esperado] of exemplos) {
    const c = financeiro.compor(itens);
    const sinal = financeiro.valorSinal(c);
    assert.deepEqual([c.base, c.total, c.comissao, c.liquido, sinal, financeiro.apurarSaldo(c.total, sinal).saldo], esperado);
  }
  const maximo = Number.MAX_SAFE_INTEGER;
  assert.equal(financeiro.compor({ maoDeObra: maximo }).comissao, Number((BigInt(maximo) * 15n + 50n) / 100n));
  for (const invalido of [-1, NaN, Infinity, 1.5, maximo + 1]) assert.throws(() => financeiro.compor({ materiais: invalido }));
  assert.throws(() => financeiro.compor({ maoDeObra: maximo, deslocamento: 1 }));
  assert.throws(() => financeiro.compor({ maoDeObra: maximo, materiais: 1 }));
  assert.deepEqual(financeiro.apurarSaldo(3000, 3800), { saldo: 0, excesso: 800 });
});

test("V6-09: devoluções sucessivas por rubrica preservam repasse e recuperam só a diferença econômica", () => {
  const fin = financeiro.vazio();
  const itens = { maoDeObra: 19000, deslocamento: 2000, adicionais: 4000, desconto: 1000, materiais: 6000 };
  const em = NOV30;
  const partes = { pedidoId: "P1", profissionalId: "h4", clienteId: "cliente" };
  const vaga = { profissionalId: "h4", inicio: em + 20 * MIN, fim: em + 140 * MIN };
  const { preReserva: h } = financeiro.preReservar(fin, { ...partes, pagadorId: "cliente", vaga, versaoPedido: 1, composicao: financeiro.compor(itens), em, venceEm: em + 15 * MIN });
  const pagar = (finalidade, valor, fechamentoId = null) => {
    const { cobranca: c } = financeiro.criarCobranca(fin, { finalidade, valor, objetoId: "P1", pagadorId: "cliente", recebedorId: "h4",
      fechamentoId, em, venceEm: h.venceEm });
    financeiro.solicitarPagamento(fin, { cobrancaId: c.id, pagadorId: "cliente", em, meio: "cartao" });
    financeiro.eventoProvedor(fin, { id: `P-${c.id}`, tipo: "pagamento_confirmado", cobrancaId: c.id, valor, moeda: "BRL", pagadorId: "cliente",
      obrigacaoId: c.obrigacaoId, transacaoId: `T-${c.id}`, em }, { confirmarPreReserva: () => true });
    financeiro.eventoProvedor(fin, { id: `L-${c.id}`, tipo: "liquidado", cobrancaId: c.id, em });
    return c;
  };
  pagar("sinal", 4800);
  const { fechamento } = financeiro.declararFechamento(fin, { ...partes, itens, em });
  financeiro.aprovarFechamento(fin, { fechamentoId: fechamento.id, clienteId: "cliente", em });
  const saldo = pagar("servico", 25200, fechamento.id);
  const [repasse] = Object.values(fin.repasses);
  financeiro.eventoProvedor(fin, { id: "RP", tipo: "repasse_confirmado", repasseId: repasse.id, valor: 26400, em });
  let anterior = fechamento;
  function reduzir(itens, valor, rubrica) {
    financeiro.contestarFechamento(fin, { fechamentoId: anterior.id, clienteId: "cliente", em, motivo: "diferente" });
    const { fechamento: revisao } = financeiro.revisarFechamento(fin, { fechamentoId: anterior.id, profissionalId: "h4", itens, justificativa: "erro", em });
    financeiro.aprovarFechamento(fin, { fechamentoId: revisao.id, clienteId: "cliente", em });
    const comando = { pedidoId: "P1", fechamentoId: revisao.id, autor: "cliente", em };
    const [estorno] = financeiro.devolverExcesso(fin, comando);
    assert.deepEqual(estorno.alocacao, { [rubrica]: valor });
    assert.equal(estorno.cobrancaId, saldo.id);
    assert.equal(estorno.valor, valor);
    assert.equal(financeiro.indicadores(fin).pagoLiquido, revisao.composicao.total + valor);
    assert.equal(financeiro.saldoDoPedido(fin, "P1", revisao.composicao.total).excesso, valor);
    assert.deepEqual(financeiro.devolverExcesso(fin, comando), []);
    financeiro.eventoProvedor(fin, { id: `PE-${estorno.id}`, tipo: "estorno_confirmado", estornoId: estorno.id, valor, transacaoId: estorno.transacaoId, em });
    assert.equal(financeiro.saldoDoPedido(fin, "P1", revisao.composicao.total).excesso, 0);
    anterior = revisao;
  }
  const inicial = financeiro.indicadores(fin);
  assert.equal(inicial.gmvAprovado, 30000);
  assert.equal(inicial.pagoLiquido, 30000);
  assert.equal(inicial.taxaEfetiva, 0.12);
  const copia = structuredClone(fin);
  assert.equal(repasse.cobrancasIds.length, 2);
  assert.equal(repasse.cobrancaId, null);
  reduzir({ ...itens, adicionais: 0 }, 4000, "adicionais");
  assert.equal(anterior.composicao.base, 20000);
  assert.equal(anterior.composicao.total, 26000);
  assert.equal(anterior.composicao.comissao, 3000);
  assert.equal(anterior.composicao.liquido, 23000);
  assert.equal(fin.lancamentos.findLast((l) => l.tipo === "recuperacao_pendente").valor, 3400);
  Object.assign(fin, copia);
  anterior = fin.fechamentos[fechamento.id];
  reduzir({ ...itens, materiais: 4000 }, 2000, "materiais");
  assert.equal(financeiro.resumo(fin).reversao_comissao, undefined);
  reduzir({ ...itens, materiais: 4000, adicionais: 0 }, 4000, "adicionais");
  const totais = financeiro.resumo(fin);
  assert.equal(totais.estorno_pagamento, -6000);
  assert.equal(totais.reversao_comissao, -600);
  assert.equal(totais.reversao_comissao_recebida, -600);
  assert.equal(totais.reversao_obrigacao, -5400);
  assert.equal(repasse.valor, 26400);
  assert.equal(repasse.estado, "confirmado");
  assert.equal(fin.lancamentos.findLast((l) => l.tipo === "recuperacao_pendente").valor, 5400);
});

test("A01: aprovação, cobrança, pagamento, liquidação e repasse com os mesmos IDs; 28,50 + 161,50 = 190", () => {
  const fin = financeiro.vazio();
  const { cobranca } = servicoAprovado(fin);
  assert.equal(financeiro.solicitarPagamento(fin, { cobrancaId: cobranca.id, pagadorId: "conta-0002", em: NOV30 + MIN }).ok, true);
  assert.equal(cobranca.estado, "pendente", "tocar em pagar não confirma");
  financeiro.eventoProvedor(fin, { id: "pv1", tipo: "pagamento_confirmado", cobrancaId: cobranca.id, valor: 19000, em: NOV30 + 2 * MIN });
  const repasse = financeiro.repasseDoPedido(fin, "P1");
  assert.equal(repasse.estado, "aguardando_liquidacao");
  financeiro.eventoProvedor(fin, { id: "pv2", tipo: "liquidado", cobrancaId: cobranca.id, em: NOV30 + 3 * MIN });
  assert.equal(repasse.estado, "pendente");
  financeiro.eventoProvedor(fin, { id: "pv3", tipo: "repasse_confirmado", repasseId: repasse.id, em: NOV30 + 4 * MIN });
  const tipos = fin.lancamentos.map((item) => item.tipo);
  assert.equal(tipos.filter((tipo) => tipo === "comissao_recebida").length, 1);
  assert.equal(tipos.filter((tipo) => tipo === "repasse").length, 1);
  const comissao = fin.lancamentos.find((item) => item.tipo === "comissao_recebida").valor;
  const pago = fin.lancamentos.find((item) => item.tipo === "repasse").valor;
  assert.equal(comissao + pago, 19000);
  assert.equal(financeiro.formatar(comissao), "R$ 28,50");
  assert.equal(financeiro.formatar(pago), "R$ 161,50");
  // Evento repetido não duplica nada.
  financeiro.eventoProvedor(fin, { id: "pv1", tipo: "pagamento_confirmado", cobrancaId: cobranca.id, valor: 19000, em: NOV30 + 5 * MIN });
  financeiro.eventoProvedor(fin, { id: "pv3", tipo: "repasse_confirmado", repasseId: repasse.id, em: NOV30 + 5 * MIN });
  assert.equal(fin.lancamentos.length, tipos.length);
});

test("A05: falha, expiração e nova tentativa com outro ID; confirmação inesperada ou de valor diferente vai à conciliação", () => {
  const fin = financeiro.vazio();
  const { cobranca } = servicoAprovado(fin);
  const comando = { finalidade: "servico", objetoId: "P1", valor: 19000, pagadorId: "conta-0002", recebedorId: "h4", fechamentoId: cobranca.fechamentoId, em: NOV30, venceEm: NOV30 + 15 * MIN };
  const obrigacaoInicial = structuredClone(fin.lancamentos);
  assert.deepEqual(financeiro.criarCobranca(fin, { ...comando, fechamentoId: null }), { ok: false, motivo: "fechamento_invalido" });
  assert.deepEqual(financeiro.criarCobranca(fin, comando), { ok: true, cobranca, existente: true });
  assert.deepEqual(financeiro.cobrancasDe(fin, "P1").map((item) => item.id), [cobranca.id], "uma cobrança ativa por obrigação");
  financeiro.eventoProvedor(fin, { id: "f1", tipo: "pagamento_falhou", cobrancaId: cobranca.id, em: NOV30 + MIN });
  assert.equal(cobranca.estado, "falhou");
  const segunda = financeiro.criarCobranca(fin, { ...comando, em: NOV30 + 2 * MIN, venceEm: NOV30 + 17 * MIN }).cobranca;
  assert.notEqual(segunda.id, cobranca.id);
  assert.equal(segunda.obrigacaoId, cobranca.obrigacaoId);
  assert.equal(segunda.tentativa, 2);
  assert.deepEqual(financeiro.expirarCobrancas(fin, NOV30 + 20 * MIN).map((item) => item.id), [segunda.id]);
  assert.equal(segunda.estado, "expirada");
  const tardia = financeiro.eventoProvedor(fin, { id: "f2", tipo: "pagamento_confirmado", cobrancaId: segunda.id, valor: 19000, em: NOV30 + 21 * MIN });
  assert.equal(segunda.estado, "expirada");
  const [{ divergencia }] = tardia.efeitos;
  assert.equal(divergencia.tipo, "confirmacao_inesperada");
  assert.equal(divergencia.cobrancaId, segunda.id);
  assert.equal(divergencia.estado, "aberta");
  assert.deepEqual(Object.values(fin.divergencias), [divergencia]);
  const novaTentativa = { ...comando, em: NOV30 + 22 * MIN, venceEm: NOV30 + 37 * MIN };
  assert.deepEqual(financeiro.criarCobranca(fin, novaTentativa), { ok: false, motivo: "conciliacao" });
  assert.deepEqual(financeiro.cobrancasDe(fin, "P1").map((item) => item.id), [cobranca.id, segunda.id]);

  // A Operação resolve a divergência antes de liberar outra tentativa (exercitado em percursos.test.js).
  divergencia.estado = "resolvida";
  const terceira = financeiro.criarCobranca(fin, novaTentativa).cobranca;
  assert.deepEqual(financeiro.cobrancasDe(fin, "P1").map((item) => [item.id, item.tentativa, item.estado, item.fechamentoId]), [
    [cobranca.id, 1, "falhou", comando.fechamentoId],
    [segunda.id, 2, "expirada", comando.fechamentoId],
    [terceira.id, 3, "pendente", comando.fechamentoId],
  ]);
  assert.equal(new Set([cobranca.id, segunda.id, terceira.id]).size, 3);
  assert.equal(financeiro.solicitarPagamento(fin, { cobrancaId: terceira.id, pagadorId: comando.pagadorId, em: novaTentativa.em }).ok, true);
  const divergente = financeiro.eventoProvedor(fin, { id: "f3", tipo: "pagamento_confirmado", cobrancaId: terceira.id, valor: 18000, em: NOV30 + 23 * MIN });
  assert.equal(divergente.efeitos[0].divergencia.cobrancaId, terceira.id);
  assert.equal(divergente.efeitos[0].divergencia.valor, 18000);
  assert.equal(terceira.estado, "pendente", "valor diferente não baixa");
  assert.deepEqual(fin.lancamentos, obrigacaoInicial);
  assert.deepEqual(Object.values(fin.repasses), []);

  const confirmacao = { id: "f4", tipo: "pagamento_confirmado", cobrancaId: terceira.id, valor: 19000, em: NOV30 + 24 * MIN };
  financeiro.eventoProvedor(fin, confirmacao);
  assert.equal(financeiro.eventoProvedor(fin, confirmacao).repetido, true);
  const inesperada = financeiro.eventoProvedor(fin, { ...confirmacao, id: "f5" });
  assert.equal(inesperada.efeitos[0].divergencia.cobrancaId, terceira.id);
  const repasse = financeiro.repasseDoPedido(fin, "P1");
  assert.equal(repasse.cobrancaId, terceira.id);
  assert.equal(repasse.profissionalId, comando.recebedorId);
  financeiro.eventoProvedor(fin, { id: "f6", tipo: "liquidado", cobrancaId: terceira.id, em: NOV30 + 25 * MIN });
  financeiro.eventoProvedor(fin, { id: "f7", tipo: "repasse_confirmado", repasseId: repasse.id, valor: 16150, em: NOV30 + 26 * MIN });
  assert.equal(terceira.estado, "liquidada");
  assert.equal(repasse.estado, "confirmado");
  assert.equal(Object.values(fin.repasses).length, 1);
  assert.deepEqual(fin.lancamentos.slice(0, obrigacaoInicial.length), obrigacaoInicial);
  assert.deepEqual(fin.lancamentos.slice(obrigacaoInicial.length).map(({ tipo, valor, pedidoId, cobrancaId, repasseId }) => [tipo, valor, pedidoId, cobrancaId ?? repasseId]), [
    ["pagamento_recebido", 19000, "P1", terceira.id],
    ["comissao_recebida", 2850, "P1", terceira.id],
    ["repasse", 16150, "P1", repasse.id],
  ]);
});

test("A05: emissão no vencimento substitui a tentativa ainda pendente e preserva seu histórico", () => {
  const fin = financeiro.vazio();
  const { cobranca } = servicoAprovado(fin);
  const comando = { finalidade: "servico", objetoId: "P1", valor: 19000, pagadorId: "conta-0002", recebedorId: "h4",
    fechamentoId: cobranca.fechamentoId, em: cobranca.venceEm, venceEm: cobranca.venceEm + 15 * MIN };
  const lancamentos = structuredClone(fin.lancamentos);
  assert.deepEqual(financeiro.criarCobranca(fin, { ...comando, valor: 18000 }), { ok: false, motivo: "fechamento_invalido" });
  assert.equal(cobranca.estado, "pendente");
  const resultado = financeiro.criarCobranca(fin, comando);
  assert.equal(resultado.ok, true);
  assert.notEqual(resultado.cobranca.id, cobranca.id);
  assert.equal(resultado.cobranca.tentativa, 2);
  assert.deepEqual(financeiro.criarCobranca(fin, comando), { ok: true, cobranca: resultado.cobranca, existente: true });
  assert.deepEqual(financeiro.cobrancasDe(fin, "P1").map((item) => [item.id, item.estado]), [[cobranca.id, "expirada"], [resultado.cobranca.id, "pendente"]]);
  assert.deepEqual(fin.lancamentos, lancamentos);
  assert.deepEqual(Object.values(fin.repasses), []);
});

test("D3: estorno antes do repasse reconcilia a zero; depois do repasse vira tratamento manual sem débito", () => {
  const fin = financeiro.vazio();
  const { cobranca } = servicoAprovado(fin);
  financeiro.eventoProvedor(fin, { id: "a1", tipo: "pagamento_confirmado", cobrancaId: cobranca.id, valor: 19000, em: NOV30 });
  financeiro.eventoProvedor(fin, { id: "a2", tipo: "liquidado", cobrancaId: cobranca.id, em: NOV30 });
  const { estorno } = financeiro.solicitarEstorno(fin, { cobrancaId: cobranca.id, solicitanteId: "conta-0002", em: NOV30 });
  assert.equal(estorno.estado, "em_analise");
  financeiro.decidirEstorno(fin, { estornoId: estorno.id, aprovado: true, autor: "operador", fundamento: "serviço não executado", em: NOV30 });
  financeiro.eventoProvedor(fin, { id: "a3", tipo: "estorno_confirmado", estornoId: estorno.id, em: NOV30 });
  financeiro.eventoProvedor(fin, { id: "a3", tipo: "estorno_confirmado", estornoId: estorno.id, em: NOV30 });
  const total = (tipo) => fin.lancamentos.filter((item) => item.tipo === tipo).reduce((soma, item) => soma + item.valor, 0);
  assert.equal(total("pagamento_recebido") + total("estorno_pagamento"), 0);
  assert.equal(total("comissao_reconhecida") + total("reversao_comissao"), 0);
  assert.equal(total("comissao_recebida") + total("reversao_comissao_recebida"), 0);
  assert.equal(financeiro.repasseDoPedido(fin, "P1").estado, "cancelado");
  assert.ok(fin.lancamentos.some((item) => item.tipo === "pagamento_recebido"), "lançamento original preservado");

  const depois = financeiro.vazio();
  const caso = servicoAprovado(depois);
  financeiro.eventoProvedor(depois, { id: "b1", tipo: "pagamento_confirmado", cobrancaId: caso.cobranca.id, valor: 19000, em: NOV30 });
  financeiro.eventoProvedor(depois, { id: "b2", tipo: "liquidado", cobrancaId: caso.cobranca.id, em: NOV30 });
  const repasse = financeiro.repasseDoPedido(depois, "P1");
  financeiro.eventoProvedor(depois, { id: "b3", tipo: "repasse_confirmado", repasseId: repasse.id, em: NOV30 });
  const pedido = financeiro.solicitarEstorno(depois, { cobrancaId: caso.cobranca.id, solicitanteId: "conta-0002", em: DEZ01 }).estorno;
  financeiro.decidirEstorno(depois, { estornoId: pedido.id, aprovado: true, autor: "operador", fundamento: "teste", em: DEZ01 });
  const efeito = financeiro.eventoProvedor(depois, { id: "b4", tipo: "estorno_confirmado", estornoId: pedido.id, em: DEZ01 });
  assert.equal(efeito.efeitos[0].tipo, "estorno_pos_repasse");
  assert.equal(repasse.estado, "confirmado", "o repasse original não some");
  assert.ok(!depois.lancamentos.some((item) => item.tipo === "reversao_obrigacao"), "nada é debitado do profissional");
  assert.equal(Object.values(depois.divergencias)[0].tipo, "estorno_pos_repasse");
});

test("contestação: bloqueia o repasse liberável; o profissional envia nova revisão e o cliente aprova", () => {
  const fin = financeiro.vazio();
  const primeira = financeiro.declararFechamento(fin, { pedidoId: "P1", profissionalId: "h4", clienteId: "conta-0002", itens: { maoDeObra: 21000 }, acordado: 19000, em: NOV30 }).fechamento;
  assert.equal(financeiro.contestarFechamento(fin, { fechamentoId: primeira.id, clienteId: "conta-0002", em: NOV30 }).ok, true);
  assert.equal(financeiro.aprovarFechamento(fin, { fechamentoId: primeira.id, clienteId: "conta-0002", em: NOV30 }).ok, false, "contestada não aprova");
  assert.equal(financeiro.declararFechamento(fin, { pedidoId: "P1", profissionalId: "h4", clienteId: "conta-0002", itens: { maoDeObra: 19000 }, em: NOV30 + MIN }).ok, false);
  const segunda = financeiro.revisarFechamento(fin, { fechamentoId: primeira.id, profissionalId: "h4", autorId: "conta-0004", itens: { maoDeObra: 19000 }, justificativa: "acordo", em: NOV30 + MIN }).fechamento;
  assert.equal(segunda.anteriorId, primeira.id);
  assert.equal(segunda.conclusaoEm, primeira.conclusaoEm);
  assert.equal(segunda.acordado, 19000);
  assert.equal(primeira.estado, "substituido");
  assert.equal(segunda.rev, 2);
  assert.equal(financeiro.aprovarFechamento(fin, { fechamentoId: segunda.id, clienteId: "conta-0003", em: NOV30 }).motivo, "sem_permissao");
  assert.equal(financeiro.aprovarFechamento(fin, { fechamentoId: segunda.id, clienteId: "conta-0002", em: NOV30 + 2 * MIN }).ok, true);
  assert.equal(fin.lancamentos.filter((item) => item.tipo === "comissao_reconhecida").length, 1);
  financeiro.aprovarFechamento(fin, { fechamentoId: segunda.id, clienteId: "conta-0002", em: NOV30 + 3 * MIN });
  assert.equal(fin.lancamentos.filter((item) => item.tipo === "comissao_reconhecida").length, 1, "aprovar de novo não duplica");
  const { cobranca } = financeiro.criarCobranca(fin, { finalidade: "servico", objetoId: "P1", valor: 19000, pagadorId: "conta-0002", recebedorId: "h4", fechamentoId: segunda.id, em: NOV30, venceEm: NOV30 + 15 * MIN });
  financeiro.eventoProvedor(fin, { id: "c1", tipo: "pagamento_confirmado", cobrancaId: cobranca.id, valor: 19000, em: NOV30 });
  financeiro.bloquearRepasse(fin, "P1", true, "ocorrência");
  financeiro.eventoProvedor(fin, { id: "c2", tipo: "liquidado", cobrancaId: cobranca.id, em: NOV30 });
  const repasse = financeiro.repasseDoPedido(fin, "P1");
  assert.equal(repasse.estado, "bloqueado");
  financeiro.eventoProvedor(fin, { id: "c3", tipo: "repasse_confirmado", repasseId: repasse.id, em: NOV30 });
  assert.equal(repasse.estado, "bloqueado", "bloqueado não repassa");
  financeiro.bloquearRepasse(fin, "P1", false);
  assert.equal(repasse.estado, "pendente");
});

test("contestação: bloqueios de cobrança e repasse ficam restritos ao pedido afetado", () => {
  const fin = financeiro.vazio();
  const primeiro = servicoAprovado(fin, { pedidoId: "P1" });
  const segundo = servicoAprovado(fin, { pedidoId: "P2" });
  financeiro.bloquearCobranca(fin, "P1", true, NOV30);
  assert.equal(primeiro.cobranca.estado, "cancelada");
  assert.equal(segundo.cobranca.estado, "pendente");
  assert.equal(financeiro.impedimentoCobranca(fin, "P1"), "em_analise");
  assert.equal(financeiro.impedimentoCobranca(fin, "P2"), null);

  financeiro.bloquearCobranca(fin, "P1", false);
  const nova = financeiro.criarCobranca(fin, { finalidade: "servico", objetoId: "P1", valor: 19000, pagadorId: "conta-0002", recebedorId: "h4",
    fechamentoId: primeiro.fechamento.id, em: NOV30 + MIN, venceEm: NOV30 + 16 * MIN }).cobranca;
  for (const cobranca of [nova, segundo.cobranca]) {
    const em = NOV30 + 2 * MIN;
    assert.equal(financeiro.solicitarPagamento(fin, { cobrancaId: cobranca.id, pagadorId: cobranca.pagadorId, em }).ok, true);
    financeiro.eventoProvedor(fin, { id: `confirmar-${cobranca.id}`, tipo: "pagamento_confirmado", cobrancaId: cobranca.id, valor: cobranca.valor, em });
    financeiro.eventoProvedor(fin, { id: `liquidar-${cobranca.id}`, tipo: "liquidado", cobrancaId: cobranca.id, em });
  }
  const repasse1 = financeiro.repasseDoPedido(fin, "P1");
  const repasse2 = financeiro.repasseDoPedido(fin, "P2");
  financeiro.bloquearRepasse(fin, "P1", true, "divergencia_valor");
  assert.equal(repasse1.estado, "bloqueado");
  assert.equal(repasse2.estado, "pendente");
  financeiro.eventoProvedor(fin, { id: "repasse-P2", tipo: "repasse_confirmado", repasseId: repasse2.id, valor: 16150, em: NOV30 + 3 * MIN });
  assert.deepEqual(fin.lancamentos.filter((l) => l.tipo === "repasse").map((l) => [l.pedidoId, l.repasseId, l.valor]), [["P2", repasse2.id, 16150]]);
});

test("competência fixa: serviço aprovado em 30/11 fica em novembro mesmo com nota em dezembro", () => {
  const fin = financeiro.vazio();
  const virada = new Date(2026, 11, 1, 0, 0).getTime();
  const { cobranca } = servicoAprovado(fin, { em: virada - 5 * MIN });
  financeiro.eventoProvedor(fin, { id: "d1", tipo: "pagamento_confirmado", cobrancaId: cobranca.id, valor: 19000, em: virada + MIN });
  const novembro = financeiro.extrato(fin, { profissionalId: "h4", base: "conclusao", mes: "2026-11" });
  const dezembro = financeiro.extrato(fin, { profissionalId: "h4", base: "conclusao", mes: "2026-12" });
  assert.equal(novembro.bruto, 19000);
  assert.equal(dezembro.bruto, 0);
  assert.equal(financeiro.extrato(fin, { profissionalId: "h4", base: "pagamento", mes: "2026-12" }).bruto, 19000, "pagamento em dezembro aparece pela data do pagamento");
  assert.equal(financeiro.extrato(fin, { profissionalId: "h4", base: "repasse", mes: "2026-12" }).linhas.length, 0, "sem repasse confirmado, nada pela data do repasse");
  assert.equal(financeiro.extrato(fin, { profissionalId: "e1", base: "conclusao", mes: "2026-11" }).linhas.length, 0, "outro profissional não vê");
});

test("A06: Pro só libera depois da confirmação; cancelar mantém até o fim; vencer preserva tudo; 31/01 vira fim de fevereiro", () => {
  const sessao = {};
  const estado = assinaturas.garantir(sessao);
  const fin = financeiro.garantir(sessao);
  const { assinatura } = assinaturas.aderir(estado, { profissionalId: "h4", em: NOV30 });
  assert.equal(assinaturas.temBeneficio(estado, "h4", NOV30), false, "aguardando pagamento não libera extra");
  const { cobranca } = financeiro.criarCobranca(fin, { finalidade: "assinatura", objetoId: assinatura.id, valor: assinaturas.VALOR_CENTAVOS, pagadorId: "h4", em: NOV30, venceEm: NOV30 + 15 * MIN });
  assert.equal(cobranca.valor, 3990);
  assert.equal(assinaturas.aderir(estado, { profissionalId: "h4", em: NOV30 }).existente, true);
  financeiro.eventoProvedor(fin, { id: "sem-pagamento", tipo: "pagamento_confirmado", cobrancaId: cobranca.id, valor: 3990, em: NOV30 });
  assert.equal(cobranca.estado, "pendente");
  assert.equal(fin.lancamentos.length, 0);
  financeiro.solicitarPagamento(fin, { cobrancaId: cobranca.id, pagadorId: "h4", em: NOV30 });
  financeiro.eventoProvedor(fin, { id: "s1", tipo: "pagamento_confirmado", cobrancaId: cobranca.id, valor: 3990, em: NOV30 });
  financeiro.eventoProvedor(fin, { id: "s1", tipo: "pagamento_confirmado", cobrancaId: cobranca.id, valor: 3990, em: NOV30 });
  assinaturas.ativar(estado, { assinaturaId: assinatura.id, em: NOV30 });
  assinaturas.ativar(estado, { assinaturaId: assinatura.id, em: NOV30 });
  assert.equal(fin.lancamentos.filter((item) => item.tipo === "mensalidade_recebida").length, 1, "duas confirmações, uma mensalidade");
  assert.ok(!fin.lancamentos.some((item) => item.tipo === "comissao_reconhecida"), "mensalidade não entra em comissão nem GMV");
  assert.equal(assinaturas.temBeneficio(estado, "h4", NOV30 + MIN), true);
  assinaturas.cancelar(estado, { profissionalId: "h4", em: DEZ01 });
  assert.equal(assinaturas.temBeneficio(estado, "h4", DEZ01 + MIN), true, "extras até o fim do período");
  const fim = assinatura.fim;
  assert.equal(new Date(fim).getDate(), 30);
  assert.equal(assinaturas.situacao(estado, "h4", fim), "expirada");
  assert.equal(assinaturas.temBeneficio(estado, "h4", fim), false);
  const fimJan = assinaturas.adicionarMes(new Date(2027, 0, 31, 10).getTime());
  assert.equal(new Date(fimJan).getMonth(), 1);
  assert.equal(new Date(fimJan).getDate(), 28);
});

test("A02: propostas versionadas; só o destinatário responde; substituída e vencida não confirmam", () => {
  const sessao = {};
  const base = { pedidoId: "P1", em: NOV30, validadeMs: 15 * MIN };
  const oferta = propostas.enviar(sessao, { ...base, autorPapel: "profissional", autorId: "h2", destinatarioId: "conta-0002", maoDeObra: 17500, vaga: { hora: "14:00" }, inicial: true }).proposta;
  assert.equal(oferta.rev, 0);
  const contra = propostas.enviar(sessao, { ...base, autorPapel: "cliente", autorId: "conta-0002", destinatarioId: "h2", maoDeObra: 15500, vaga: { hora: "16:00" }, revisaoBase: 0 }).proposta;
  assert.equal(oferta.estado, "substituida");
  assert.equal(contra.rev, 1);
  assert.equal(propostas.responder(sessao, { propostaId: contra.id, contaId: "h2", aceitar: "sim", em: NOV30 }).ok, false);
  assert.equal(contra.estado, "enviada");
  assert.equal(propostas.responder(sessao, { propostaId: oferta.id, contaId: "conta-0002", aceitar: true, em: NOV30 }).ok, false, "aceitar a substituída não confirma");
  assert.equal(propostas.responder(sessao, { propostaId: contra.id, contaId: "conta-0002", aceitar: true, em: NOV30 }).motivo, "sem_permissao");
  const concorrente = propostas.enviar(sessao, { ...base, autorPapel: "cliente", autorId: "conta-0002", destinatarioId: "h2", maoDeObra: 15000, revisaoBase: 0 });
  assert.equal(concorrente.motivo, "revisao_antiga", "segundo envio com a mesma base revisa a versão corrente");
  const contraproposta = propostas.enviar(sessao, { ...base, autorPapel: "profissional", autorId: "h2", destinatarioId: "conta-0002", maoDeObra: 16500, vaga: { hora: "16:00" }, revisaoBase: 1 }).proposta;
  assert.equal(propostas.responder(sessao, { propostaId: contraproposta.id, contaId: "conta-0002", aceitar: true, em: NOV30 + 20 * MIN }).motivo, "expirada");
  assert.equal(propostas.aceita(sessao, "P1"), null);
  const nova = propostas.enviar(sessao, { ...base, em: NOV30 + 21 * MIN, autorPapel: "profissional", autorId: "h2", destinatarioId: "conta-0002", maoDeObra: 16500 }).proposta;
  assert.equal(propostas.responder(sessao, { propostaId: nova.id, contaId: "conta-0002", aceitar: true, em: NOV30 + 22 * MIN }).ok, true);
  assert.equal(propostas.aceita(sessao, "P1").maoDeObra, 16500);
  assert.equal(propostas.enviar(sessao, { ...base, autorPapel: "cliente", autorId: "conta-0002", destinatarioId: "h2", maoDeObra: 16000 }).motivo, "limite_revisoes");
});

test("ocorrências: protocolo, decisão obrigatória com autor e fundamento, reabertura com o mesmo protocolo", () => {
  const sessao = {};
  const { ocorrencia } = ocorrencias.abrir(sessao, { pedidoId: "P1", autorId: "conta-0002", autorPapel: "cliente", partes: ["conta-0004"], motivo: "divergencia_valor", bloqueios: { cobranca: true }, em: NOV30 });
  assert.match(ocorrencia.protocolo, /^ZT-2611-0001$/);
  assert.equal(ocorrencias.abrir(sessao, { pedidoId: "P1", autorId: "conta-0002", autorPapel: "cliente", motivo: "divergencia_valor", em: NOV30 }).existente, true);
  assert.equal(ocorrencias.transicionar(sessao, { ocorrenciaId: ocorrencia.id, status: "resolvida", autor: "operador", em: NOV30 }).motivo, "decisao_obrigatoria");
  ocorrencias.transicionar(sessao, { ocorrenciaId: ocorrencia.id, status: "em_analise", autor: "operador", em: NOV30 });
  ocorrencias.transicionar(sessao, { ocorrenciaId: ocorrencia.id, status: "resolvida", autor: "operador", decisao: "valor_corrigido", fundamento: "composição conferida", em: NOV30 });
  assert.deepEqual(ocorrencia.bloqueios, { cobranca: false, repasse: false });
  assert.equal(ocorrencia.decisao.autor, "operador");
  ocorrencias.reabrir(sessao, { ocorrenciaId: ocorrencia.id, autor: "cliente", em: DEZ01 });
  assert.equal(ocorrencia.status, "aberta");
  assert.equal(ocorrencia.protocolo, "ZT-2611-0001");
  assert.deepEqual(ocorrencias.doTitular(sessao, "conta-0003"), [], "outra conta não vê");
});

test("A10: uma nota por atendimento elegível; cancelado não avalia; média e contagem com a semente", () => {
  const sessao = {};
  const lia = { id: "h4", avaliacaoSimulada: 4.9, servicosSimulados: 87 };
  assert.deepEqual(avaliacoes.reputacao(sessao, lia), { media: 4.9, contagem: 87, novas: 0 });
  assert.equal(avaliacoes.registrar(sessao, { pedidoId: "P9", profissionalId: "h4", clienteId: "c", nota: 5, elegivel: false, em: NOV30 }).motivo, "inelegivel");
  assert.equal(avaliacoes.registrar(sessao, { pedidoId: "P1", profissionalId: "h4", clienteId: "c", nota: 1, elegivel: true, em: NOV30 }).ok, true);
  assert.equal(avaliacoes.registrar(sessao, { pedidoId: "P1", profissionalId: "h4", clienteId: "c", nota: 5, elegivel: true, em: NOV30 }).motivo, "ja_avaliado");
  const depois = avaliacoes.reputacao(sessao, lia);
  assert.equal(depois.contagem, 88);
  assert.equal(depois.media, Math.round(((Math.round(4.9 * 87) + 1) / 88) * 10) / 10);
  assert.equal(avaliacoes.reputacao(sessao, { id: "p0003", avaliacaoSimulada: null }).media, null, "sem avaliações: sem nota, não zero");
});

test("R37: funil por pedidos distintos com denominadores explícitos; seed e coordenador fora", () => {
  const sessao = { rodada: { runId: "R1", participante: "humano" } };
  for (let i = 1; i <= 10; i += 1) eventos.registrar(sessao, { origem: "participante", tipo: "pedido_criado", pedidoId: `P${i}` });
  for (let i = 1; i <= 7; i += 1) eventos.registrar(sessao, { origem: "participante", tipo: "oferta_exibida", pedidoId: `P${i}` });
  eventos.registrar(sessao, { origem: "participante", tipo: "oferta_exibida", pedidoId: "P1" });
  for (let i = 8; i <= 10; i += 1) eventos.registrar(sessao, { origem: "participante", tipo: "sem_oferta", pedidoId: `P${i}` });
  for (let i = 1; i <= 4; i += 1) eventos.registrar(sessao, { origem: "participante", tipo: "reserva", pedidoId: `P${i}` });
  for (let i = 1; i <= 3; i += 1) {
    for (const tipo of ["realizacao_confirmada", "valor_aprovado"]) eventos.registrar(sessao, { origem: "participante", tipo, pedidoId: `P${i}` });
  }
  eventos.registrar(sessao, { tipo: "pedido_criado", pedidoId: "S1", origem: "seed" });
  eventos.registrar(sessao, { tipo: "reserva", pedidoId: "S1", origem: "coordenador" });
  eventos.registrar(sessao, { origem: "participante", tipo: "pedido_criado", pedidoId: "IA1", participante: "ia" });
  eventos.registrar(sessao, { origem: "participante", tipo: "pedido_criado", pedidoId: "T1", participante: "script" });
  const funil = eventos.funil(sessao);
  assert.equal(funil.iniciados, 10);
  assert.equal(funil.semOferta, 3);
  assert.equal(funil.oferta.valor, 0.7);
  assert.equal(Math.round(funil.reserva.valor * 10000) / 100, 57.14);
  assert.equal(funil.conclusao.valor, 0.75);
  assert.equal(eventos.funil({}).oferta.valor, null, "denominador zero: sem base");
});

test("A11: CSV por lista positiva, pseudônimos, fórmulas neutralizadas e sem dados pessoais", () => {
  const sessao = { rodada: { runId: "R0007", scenarioId: "principal", participante: "humano" } };
  eventos.registrar(sessao, { tipo: "pedido_criado", pedidoId: "P1", persona: "=cmd|' /C calc'!A0", municipioId: "4218202", valor: 19000, build: "abc123" });
  const csv = eventos.exportarCsv(sessao);
  const [cabecalho, linha] = csv.replace(/^﻿/, "").trim().split("\r\n");
  assert.equal(cabecalho, eventos.COLUNAS.join(","));
  assert.match(linha, /^abc123,/);
  assert.doesNotMatch(csv, /P1,/, "pedido pseudônimo");
  assert.doesNotMatch(linha, /cmd/, "persona pseudonimizada");
  assert.match(eventos.celula("=cmd"), /^'=cmd/, "fórmula neutralizada");
  for (const proibido of ["email", "senha", "latitude", "longitude", "mensagem", "texto"]) assert.ok(!cabecalho.includes(proibido));
});

test("A09: municípios por nome e por posição; Centro de Pinhais não é Curitiba; Caxias do Sul não é zona", () => {
  const nome = (texto) => localizacao.citados(texto).map((item) => localizacao.nome(item.id));
  assert.deepEqual(nome("é no centro mas no de pinhais"), ["Pinhais"]);
  assert.deepEqual(nome("moro em Caxias do Sul"), ["Caxias do Sul"]);
  assert.deepEqual(nome("Sao Jose dos Pinhais"), ["São José dos Pinhais"], "o nome mais longo vence");
  assert.deepEqual(nome("tem vaga em Rio dos Cedros ou só em Timbó?"), ["Rio dos Cedros", "Timbó"]);
  assert.equal(localizacao.bairroDito("É no Centro, mas no de Pinhais"), "Centro");
  assert.equal(localizacao.nome(localizacao.municipioDaPosicao({ latitude: -26.8233, longitude: -49.2717, precisao: 30 }).municipioId), "Timbó");
  assert.equal(localizacao.nome(localizacao.municipioDaPosicao({ latitude: -25.4284, longitude: -49.2733, precisao: 30 }).municipioId), "Curitiba");
  assert.equal(localizacao.municipioDaPosicao({ latitude: -23.55, longitude: -46.63, precisao: 30 }).municipioId, null, "fora dos recortes");
  assert.equal(localizacao.municipioDaPosicao({ latitude: -26.8233, longitude: -49.2717, precisao: 5000 }).confirmar, true, "precisão baixa pede confirmação");
  assert.equal(localizacao.cepValido("89120-000"), true);
  assert.equal(localizacao.cepValido("8912"), false);
});

test("A08: senha derivada com sal próprio; comparação fora da tela; código de recuperação descartável", async () => {
  const credencial = await acesso.criarCredencial("Teste1234", { iteracoes: 1000 });
  assert.notEqual(credencial.verificador, "Teste1234");
  assert.equal(credencial.sal.length, 24);
  const outra = await acesso.criarCredencial("Teste1234", { iteracoes: 1000 });
  assert.notEqual(outra.sal, credencial.sal, "sal aleatório por conta");
  assert.equal(acesso.iguais(await acesso.verificadorPara("Teste1234", credencial), credencial.verificador), true);
  assert.equal(acesso.iguais(await acesso.verificadorPara("Teste1235", credencial), credencial.verificador), false);
  assert.match(acesso.codigoRecuperacao(), /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{2}$/);
  assert.equal(acesso.erroSenha("Teste1234"), "Use 15 caracteres ou mais");
  assert.equal(acesso.ITERACOES[acesso.VERSAO], 600000);
});

test("A08: política local de senha aceita frases-senha e bloqueia valores comuns, previsíveis e pessoais", () => {
  const maximo = Array.from({ length: acesso.SENHA_MAX }, (_, indice) => String.fromCodePoint(0x4e00 + indice)).join("");
  const acimaDoMaximo = `${maximo}一`;
  assert.equal(acesso.SENHA_MIN, 15);
  assert.equal(acesso.erroSenha("curta1"), "Use 15 caracteres ou mais");
  assert.equal(acesso.erroSenha("passwordpassword"), "Escolha uma senha menos comum");
  assert.equal(acesso.erroSenha("123456789012345"), "Evite sequências previsíveis");
  assert.equal(acesso.erroSenha(" ".repeat(15)), "Evite sequências previsíveis");
  assert.equal(acesso.erroSenha("!".repeat(15)), "Evite sequências previsíveis");
  assert.equal(acesso.erroSenha("BrunoLima20262026", { nome: "Bruno Lima" }), "Não use dados da sua conta");
  assert.equal(acesso.erroSenha("bruno@exemplo.test", { email: "bruno@exemplo.test" }), "Não use dados da sua conta");
  assert.equal(acesso.erroSenha("Bruno gosta de estrelas!", { nome: "Bruno Lima" }), "");
  assert.equal(acesso.erroSenha("A mala 123456 ficou na estação"), "");
  assert.equal(acesso.senhasConferem("café na varanda ", "café na varanda ".normalize("NFD")), true);
  assert.equal(acesso.senhasConferem("café na varanda ", "café na varanda"), false);
  assert.equal(acesso.erroSenha("frasecompridacomletras"), "");
  assert.equal(acesso.erroSenha("café com pão de queijo!"), "");
  assert.equal(acesso.erroSenha(maximo), "");
  assert.equal(acesso.erroSenha(acimaDoMaximo), "Use até 128 caracteres");
  assert.equal(acesso.erroSenha("banana verde no quintal!", { email: "ana@exemplo.test" }), "");
});

test("CEP local distingue formato, ausência na amostra e cidade fora do recorte", () => {
  assert.equal(localizacao.consultarCep("111").estado, "invalido");
  assert.equal(localizacao.consultarCep("00000-000").estado, "desconhecido");
  assert.equal(localizacao.consultarCep("01001000").estado, "fora");
  for (const [cep, ibge] of [["95020-380", "4305108"], ["89010-000", "4202404"], ["80010-000", "4106902"]]) {
    assert.deepEqual(localizacao.consultarCep(cep), { estado: "encontrado", municipioId: ibge });
  }
});
