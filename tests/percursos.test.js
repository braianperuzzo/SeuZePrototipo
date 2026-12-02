"use strict";

/*
 * Percursos da V5 na conversa, sem navegador: fechamento bilateral,
 * pagamento de teste, eventos do provedor, comissão (D1), repasse,
 * contestação e exceções de cobrança (D2 e D3). As regras de dinheiro são
 * as de negocio/financeiro.js; aqui se confere que a conversa as usa.
 */
const assert = require("node:assert/strict");
const test = require("node:test");
const config = require("../public/js/config.js");
const clock = require("../public/js/clock.js");
const dialog = require("../public/js/dialog.js");
const cenarios = require("../public/js/cenarios.js");
const armazenamento = require("../public/js/armazenamento.js");
const store = require("../public/js/store.js");

class Conversa {
  constructor(perfil = "mariana") {
    this.agora = clock.interpretarRelogio("2026-12-02T10:00");
    this.sessao = dialog.criarSessao();
    this.provedor = [];
    this.executar({ tipo: "sistema", acao: "iniciar" });
    this.executar({ tipo: "sistema", acao: "perfil", perfil });
  }

  executar(entrada) {
    const resultado = dialog.responder(this.sessao, entrada, { agora: this.agora, config, aleatorio: () => 0.4721 });
    this.sessao = resultado.sessao;
    this.ultimas = resultado.saidas;
    this.provedor.push(...(resultado.provedor || []));
    this.agora += clock.MINUTO;
    return resultado;
  }

  tocar(titulo, conversa) {
    const mensagem = [...this.sessao.mensagens].reverse().find((item) => item.conversa === conversa && !item.usada && item.acoes.some((acao) => acao.titulo === titulo));
    assert.ok(mensagem, `nenhuma mensagem com "${titulo}" em ${conversa}: ${this.textos(conversa)}`);
    return this.executar({ tipo: "acao", mensagemId: mensagem.id, acaoId: mensagem.acoes.find((acao) => acao.titulo === titulo).id });
  }

  textos(conversa) {
    return this.ultimas.filter((item) => item.conversa === conversa && item.autor === "ze").map((item) => item.texto).join("\n");
  }

  perspectiva(perspectiva) {
    this.executar({ tipo: "sistema", acao: "perspectiva", perspectiva });
  }

  responderValor(id, resposta, token = this.ultimas.find((m) => m.flow?.id === id)?.flow.token) {
    assert.ok(token, id);
    return this.executar({ tipo: "flow_concluir", flowToken: token, resposta });
  }

  contestar(titulo = "Tem algo errado") {
    this.tocar(titulo, "cliente");
    assert.equal(this.responderValor("contestacao_valor", { motivo: "diferente", descricao: "Detalhe temporário da contestação" }).fluxo.aplicado, true);
    return Object.values(this.sessao.ocorrencias).find((item) => item.motivo === "divergencia_valor");
  }

  // Responde aos pedidos ao provedor como o simulador da interface (ids próprios).
  atenderProvedor() {
    const tipos = { pagamento: "pagamento_confirmado", liquidar: "liquidado", repasse: "repasse_confirmado", estornar: "estorno_confirmado" };
    while (this.provedor.length) {
      const pedido = this.provedor.shift();
      const { cobrancaId, repasseId, estornoId } = pedido;
      const fin = this.sessao.financeiro;
      const evento = { id: `PV-${pedido.tipo}-${cobrancaId || repasseId || estornoId}`, tipo: tipos[pedido.tipo], cobrancaId, repasseId, estornoId, valor: pedido.valor };
      const cobranca = fin.cobrancas[cobrancaId];
      if (pedido.tipo === "pagamento" && ["sinal", "assinatura"].includes(cobranca?.finalidade)) {
        Object.assign(evento, { transacaoId: `TX-${cobrancaId}`, moeda: "BRL", obrigacaoId: cobranca.obrigacaoId, pagadorId: cobranca.pagadorId });
      }
      if (estornoId) Object.assign(evento, { valor: fin.estornos[estornoId].valor, transacaoId: fin.estornos[estornoId].transacaoId });
      this.executar({ tipo: "provedor", evento });
    }
  }

  // Percursos de cobrança única começam em um pedido enviado antes da V6-09.
  pagarSinal() {
    const cobranca = Object.values(this.sessao.financeiro.cobrancas).findLast((c) => c.finalidade === "sinal" && c.estado === "pendente");
    assert.ok(cobranca);
    this.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: cobranca.id, meio: "pix" });
    this.atenderProvedor();
  }

  ateOServico({ comSinal = false } = {}) {
    this.executar({ tipo: "texto", conversa: "cliente", texto: cenarios.REFERENCIA });
    this.tocar("Pedir à Lia", "cliente");
    if (!comSinal) this.sessao.pedidos = this.sessao.pedidos.map((p) => p.estado === "pending" ? { ...p, exigeSinal: false } : p);
    this.tocar("Aceitar", "profissional");
    this.tocar("Seguir com a reserva", "cliente");
    if (comSinal) this.pagarSinal();
    const reservado = this.sessao.pedidos.find((item) => item.estado === "reserved");
    this.agora = reservado.vaga.inicio + 2 * 3600 * 1000;
    this.executar({ tipo: "demo", acao: "avancar_servico", pedidoId: reservado.id });
    return reservado;
  }

  pedido(id) {
    return this.sessao.pedidos.find((item) => item.id === id);
  }
}

test("V6-09: pré-reserva persiste, permite trocar Pix falho por cartão e só confirma após o sinal", () => {
  const c = new Conversa();
  c.executar({ tipo: "texto", conversa: "cliente", texto: cenarios.REFERENCIA });
  c.tocar("Pedir à Lia", "cliente");
  c.tocar("Aceitar", "profissional");
  c.tocar("Seguir com a reserva", "cliente");
  const [h] = Object.values(c.sessao.financeiro.preReservas);
  const [tentativaAnterior] = Object.values(c.sessao.financeiro.cobrancas);
  assert.equal(c.pedido(h.pedidoId).estado, "accepted");
  assert.equal(tentativaAnterior.valor, 3800);
  assert.equal(tentativaAnterior.venceEm, h.venceEm);
  c.sessao = store.sessaoDeDados(armazenamento.limpar({ ...store.projecao(c.sessao), versao: armazenamento.VERSAO }));
  c.executar({ tipo: "retomar", conversa: "cliente" });
  assert.match(c.textos("cliente"), /Pré-reserva.*pagamento do sinal/);
  c.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: tentativaAnterior.id });
  c.executar({ tipo: "provedor", evento: { id: "falha-sinal", tipo: "pagamento_falhou", cobrancaId: tentativaAnterior.id } });
  c.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: tentativaAnterior.id });
  const tentativa = Object.values(c.sessao.financeiro.cobrancas).at(-1);
  assert.notEqual(tentativa.id, tentativaAnterior.id);
  assert.equal(tentativa.obrigacaoId, tentativaAnterior.obrigacaoId);
  assert.equal(tentativa.venceEm, h.venceEm);
  assert.equal(c.sessao.financeiro.cobrancas[tentativaAnterior.id].estado, "falhou");
  c.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: tentativa.id, meio: "cartao" });
  assert.equal(c.pedido(h.pedidoId).estado, "accepted");
  assert.equal(c.sessao.financeiro.cobrancas[tentativa.id].meio, "cartao");
  const evento = { id: "PV-sinal", tipo: "pagamento_confirmado", cobrancaId: tentativa.id, valor: tentativa.valor,
    obrigacaoId: tentativa.obrigacaoId, pagadorId: tentativa.pagadorId, moeda: "BRL", transacaoId: "TX-sinal" };
  c.executar({ tipo: "provedor", evento });
  assert.equal(c.pedido(h.pedidoId).estado, "reserved");
  assert.match(c.textos("cliente"), /R\$ 38 de sinal\. Saldo previsto: R\$ 152/);
  c.executar({ tipo: "provedor", evento: { ...evento, id: "PV-sinal-repetido" } });
  assert.deepEqual(c.sessao.financeiro.lancamentos.map(({ tipo, valor }) => [tipo, valor]), [["sinal_recebido", 3800]]);
  assert.deepEqual(c.sessao.financeiro.repasses, {});
});

test("V6-09: pré-reserva vencida libera a vaga mesmo com retorno tardio", () => {
  const c = new Conversa();
  c.executar({ tipo: "texto", conversa: "cliente", texto: cenarios.REFERENCIA });
  c.tocar("Pedir à Lia", "cliente");
  c.tocar("Aceitar", "profissional");
  c.tocar("Seguir com a reserva", "cliente");
  const [h] = Object.values(c.sessao.financeiro.preReservas);
  const [tentativa] = Object.values(c.sessao.financeiro.cobrancas);
  c.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: tentativa.id });
  c.agora = h.venceEm;
  c.executar({ tipo: "prazos" });
  assert.equal(c.pedido(h.pedidoId).estado, "cancelled");
  assert.equal(c.sessao.financeiro.preReservas[h.id].estado, "expirada");
  assert.equal(require("../public/js/pedidos.js").ocupadas([c.pedido(h.pedidoId)]).length, 0);
  c.executar({ tipo: "provedor", evento: { id: "PV-sinal-tardio", tipo: "pagamento_confirmado", cobrancaId: tentativa.id, valor: tentativa.valor,
    obrigacaoId: tentativa.obrigacaoId, pagadorId: tentativa.pagadorId, moeda: "BRL", transacaoId: "TX-sinal-tardio" } });
  assert.equal(c.pedido(h.pedidoId).estado, "cancelled");
  assert.equal(c.sessao.financeiro.cobrancas[tentativa.id].estado, "expirada");
  const [divergencia] = Object.values(c.sessao.financeiro.divergencias);
  assert.equal(divergencia.tipo, "confirmacao_inesperada");
  assert.equal(c.sessao.financeiro.lancamentos[0].tipo, "pagamento_indevido_recebido");
  c.perspectiva("operacao");
  c.executar({ tipo: "operacao", acao: "conciliar", divergenciaId: divergencia.id });
  const [estorno] = Object.values(c.sessao.financeiro.estornos);
  assert.equal(estorno.transacaoId, "TX-sinal-tardio");
  assert.equal(estorno.estado, "aprovado");
  assert.equal(c.sessao.financeiro.divergencias[divergencia.id].estado, "aberta");
  c.atenderProvedor();
  assert.equal(c.sessao.financeiro.divergencias[divergencia.id].estado, "resolvida");
  assert.equal(c.pedido(h.pedidoId).estado, "cancelled");
});

test("V6-09: cancelamento antes do atendimento devolve o sinal após confirmação, sem comissão", () => {
  const c = new Conversa();
  const pedido = ateOEnvio(c);
  c.tocar("Aceitar", "profissional");
  c.tocar("Seguir com a reserva", "cliente");
  c.pagarSinal();
  c.executar({ tipo: "texto", conversa: "cliente", texto: "Quero cancelar" });
  c.tocar("Sim, cancelar", "cliente");
  const [estorno] = Object.values(c.sessao.financeiro.estornos);
  assert.equal(c.pedido(pedido.id).estado, "cancelled");
  assert.equal(estorno.estado, "aprovado");
  assert.equal(estorno.valor, 3800);
  assert.deepEqual(estorno.alocacao, { maoDeObra: 3800 });
  assert.deepEqual(c.sessao.financeiro.lancamentos.map(l => l.tipo), ["sinal_recebido"]);
  c.atenderProvedor();
  assert.equal(c.sessao.financeiro.estornos[estorno.id].estado, "estornado");
  assert.deepEqual(c.sessao.financeiro.lancamentos.map(({ tipo, valor }) => [tipo, valor]), [["sinal_recebido", 3800], ["estorno_pagamento", -3800]]);
});

test("V6-09: sinal abonado na revisão de R$ 190, saldo liquidado e repasse único", () => {
  const c = new Conversa();
  const pedido = c.ateOServico({ comSinal: true });
  c.tocar("Concluí", "profissional");
  c.tocar("Manter R$ 190", "profissional");
  c.tocar("Teve material", "profissional");
  c.executar({ tipo: "texto", conversa: "profissional", texto: "40" });
  c.contestar();
  c.perspectiva("profissional");
  c.tocar("Corrigir valor", "profissional");
  c.responderValor("revisao_valor", { maoDeObra: "190", materiais: "0", deslocamento: "0", adicionais: "0", desconto: "0", justificativa: "erro" });
  c.perspectiva("cliente");
  c.tocar("Aprovar valor revisado", "cliente");
  let fin = c.sessao.financeiro;
  const [sinal, saldo] = Object.values(fin.cobrancas);
  assert.equal(sinal.valor, 3800);
  assert.equal(saldo.valor, 15200);
  assert.notEqual(sinal.obrigacaoId, saldo.obrigacaoId);
  assert.equal(c.pedido(pedido.id).estado, "completed");
  assert.deepEqual(fin.repasses, {});
  c.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: saldo.id, meio: "cartao" });
  c.provedor = [];
  c.executar({ tipo: "provedor", evento: { id: "PV-saldo", tipo: "pagamento_confirmado", cobrancaId: saldo.id, valor: saldo.valor,
    obrigacaoId: saldo.obrigacaoId, pagadorId: saldo.pagadorId, moeda: "BRL", transacaoId: "TX-saldo" } });
  c.atenderProvedor();
  fin = c.sessao.financeiro;
  const [repasse] = Object.values(fin.repasses);
  assert.equal(repasse.valor, 16150);
  assert.equal(repasse.estado, "confirmado");
  assert.equal(fin.lancamentos.filter((l) => l.tipo === "comissao_recebida")[0].valor, 2850);
  assert.equal(c.sessao.eventos.filter((e) => e.tipo === "conclusao_fisica" && e.pedidoId === pedido.id).length, 1);
});

test("percurso 1: término, aprovação, pagamento de teste, liquidação, repasse e avaliação (exemplo da D1)", () => {
  const c = new Conversa();
  const pedido = c.ateOServico();
  c.tocar("Concluí", "profissional");
  c.tocar("Manter R$ 190", "profissional");
  c.tocar("Só mão de obra", "profissional");
  assert.match(c.textos("profissional"), /Total: R\$ 190\. Comissão de R\$ 28,50\. Repasse previsto: R\$ 161,50/);
  assert.match(c.textos("cliente"), /Mão de obra: R\$ 190\nTotal: R\$ 190\. Está certo\?/);
  assert.equal(c.pedido(pedido.id).estado, "reserved", "sem aprovação, nada conclui nem cobra");
  assert.deepEqual(Object.keys(c.sessao.financeiro.cobrancas), []);
  c.tocar("Está certo", "cliente");
  assert.equal(c.pedido(pedido.id).estado, "completed");
  const cobranca = Object.values(c.sessao.financeiro.cobrancas)[0];
  assert.equal(cobranca.valor, 19000);
  assert.equal(cobranca.estado, "pendente");
  assert.ok(c.ultimas.some((item) => item.acoes.some((acao) => acao.comando.tipo === "abrir_pagamento" && acao.comando.cobrancaId === cobranca.id)));
  c.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: cobranca.id });
  assert.equal(c.sessao.financeiro.cobrancas[cobranca.id].estado, "pendente", "o toque só pede ao provedor");
  c.atenderProvedor();
  const fin = c.sessao.financeiro;
  assert.equal(fin.cobrancas[cobranca.id].estado, "liquidada");
  const valores = Object.fromEntries(fin.lancamentos.map((item) => [item.tipo, item.valor]));
  assert.deepEqual(valores, { comissao_reconhecida: 2850, obrigacao_profissional: 16150, pagamento_recebido: 19000, comissao_recebida: 2850, repasse: 16150 });
  assert.ok(c.sessao.mensagens.some((item) => /Recibo de teste RC-C\d+ · R\$ 190 · SEM VALOR FINANCEIRO/.test(item.texto)));
  assert.ok(c.sessao.mensagens.some((item) => item.conversa === "profissional" && /Repasse de R\$ 161,50 confirmado/.test(item.texto)));
  c.tocar("5 Excelente", "cliente");
  assert.equal(Object.values(c.sessao.avaliacoes).length, 1, "avaliação verificável, uma por pedido");
  const tipos = c.sessao.eventos.map((item) => item.tipo);
  for (const tipo of ["conclusao_fisica", "valor_aprovado", "comissao_reconhecida", "cobranca_criada", "pagamento_confirmado", "liquidacao", "repasse", "avaliacao"]) assert.ok(tipos.includes(tipo), tipo);
});

test("só mão de obra: a cobrança é a mão de obra e a comissão é 15% dela", () => {
  const c = new Conversa();
  c.ateOServico();
  c.tocar("Concluí", "profissional");
  c.tocar("Manter R$ 190", "profissional");
  c.tocar("Só mão de obra", "profissional");
  c.tocar("Está certo", "cliente");
  const cobranca = Object.values(c.sessao.financeiro.cobrancas)[0];
  assert.equal(cobranca.valor, 19000);
  assert.equal(c.sessao.financeiro.lancamentos.find((item) => item.tipo === "comissao_reconhecida").valor, 2850);
});

test("percurso 3: contestação do valor abre ocorrência com protocolo e não cobra nada", () => {
  const c = new Conversa();
  const pedido = c.ateOServico();
  c.tocar("Concluí", "profissional");
  c.tocar("Outro valor", "profissional");
  c.executar({ tipo: "texto", conversa: "profissional", texto: "230" });
  c.tocar("Só mão de obra", "profissional");
  const ocorrencia = c.contestar();
  assert.match(ocorrencia.protocolo, /^ZT-\d{4}-\d{4}$/);
  assert.equal(ocorrencia.motivo, "divergencia_valor");
  assert.equal(ocorrencia.bloqueios.cobranca, true);
  assert.match(c.textos("cliente"), new RegExp(`Protocolo ${ocorrencia.protocolo}`));
  assert.match(c.textos("profissional"), /A cobrança desse valor fica pausada/);
  assert.deepEqual(Object.keys(c.sessao.financeiro.cobrancas), [], "nenhuma cobrança enquanto a equipe confere");
  assert.equal(c.pedido(pedido.id).estado, "reserved");
  // A mesma mensagem não aceita mais "Está certo" depois de contestar (o botão fica usado).
  assert.ok(!c.sessao.mensagens.some((item) => item.conversa === "cliente" && !item.usada && item.acoes.some((acao) => acao.titulo === "Está certo")));
});

test("V6-08: serviço incompleto abre suporte sem confirmar realização nem cobrar", () => {
  const c = new Conversa();
  const pedido = c.ateOServico();
  c.tocar("Concluí", "profissional");
  c.tocar("Manter R$ 190", "profissional");
  c.tocar("Só mão de obra", "profissional");
  c.tocar("Serviço incompleto", "cliente");
  const [item] = Object.values(c.sessao.ocorrencias);
  assert.equal(item.motivo, "servico_incompleto");
  assert.equal(item.bloqueios.cobranca, true);
  assert.equal(dialog.estadoOperacao(c.sessao, c.agora).casos[0].protocolo, item.protocolo);
  assert.equal(c.pedido(pedido.id).estado, "reserved");
  assert.equal(c.sessao.eventos.filter((e) => e.tipo === "realizacao_confirmada" || e.tipo === "valor_aprovado").length, 0);
  assert.deepEqual(c.sessao.financeiro.lancamentos, []);
});

test("V6-08: valores iguais e inferiores continuam contestáveis e não recebem aceite automático", () => {
  for (const total of [190, 175]) {
    const c = new Conversa();
    c.ateOServico();
    c.tocar("Concluí", "profissional");
    c.tocar("Outro valor", "profissional");
    c.executar({ tipo: "texto", conversa: "profissional", texto: String(total) });
    c.tocar("Só mão de obra", "profissional");
    const r = c.executar({ tipo: "texto", conversa: "cliente", texto: "Quero contestar o valor" });
    const token = r.saidas.find((m) => m.flow?.id === "contestacao_valor")?.flow.token;
    assert.ok(token, c.textos("cliente"));
    assert.equal(c.responderValor("contestacao_valor", { motivo: "calculo" }, token).fluxo.aplicado, true);
    assert.equal(c.responderValor("contestacao_valor", { motivo: "calculo" }, token).fluxo.aplicado, false);
    assert.equal(Object.values(c.sessao.ocorrencias).length, 1);
    assert.equal(Object.values(c.sessao.financeiro.fechamentos)[0].composicao.total, total * 100);
    assert.deepEqual(c.sessao.financeiro.cobrancas, {});
  }
});

test("V6-09: ajuste na reserva exige aceite e o adicional acordado compõe a cobrança", () => {
  const c = new Conversa();
  const pedido = c.ateOServico();
  c.perspectiva("profissional");
  c.executar({ tipo: "texto", conversa: "profissional", texto: "Quero propor mão de obra 190 e adicional 40" });
  c.tocar("Enviar proposta", "profissional");
  const ajuste = Object.values(c.sessao.propostas).at(-1);
  assert.equal(ajuste.estado, "enviada");
  assert.ok(!c.pedido(pedido.id).acordoId);
  c.perspectiva("cliente");
  c.tocar("Aceitar ajuste", "cliente");
  assert.equal(c.pedido(pedido.id).acordoId, ajuste.id);
  c.perspectiva("profissional");
  c.executar({ tipo: "texto", conversa: "profissional", texto: "Concluí" });
  c.tocar("Manter R$ 190", "profissional");
  c.tocar("Enviar composição", "profissional");
  const fechamento = Object.values(c.sessao.financeiro.fechamentos)[0];
  assert.equal(fechamento.acordoId, ajuste.id);
  assert.equal(fechamento.acordado, 23000);
  c.perspectiva("cliente");
  const caso = c.contestar();
  c.perspectiva("profissional");
  c.tocar("Corrigir valor", "profissional");
  const f = c.ultimas.find((m) => m.flow?.id === "revisao_valor");
  assert.equal(f.flow.dadosIniciais.adicionais, "40");
  c.responderValor("revisao_valor", { ...f.flow.dadosIniciais, maoDeObra: "185", justificativa: "erro" });
  c.perspectiva("cliente");
  c.tocar("Aprovar valor revisado", "cliente");
  const revisao = Object.values(c.sessao.financeiro.fechamentos).at(-1);
  assert.equal(revisao.composicao.itens.adicionais, 4000);
  assert.equal(revisao.composicao.total, 22500);
  assert.equal(revisao.acordoId, ajuste.id);
  assert.equal(c.sessao.ocorrencias[caso.id].status, "resolvida");
  assert.deepEqual(c.sessao.financeiro.lancamentos.map(({ tipo, valor }) => [tipo, valor]), [
    ["comissao_reconhecida", 3375], ["obrigacao_profissional", 19125],
  ]);
  const [cobranca] = Object.values(c.sessao.financeiro.cobrancas);
  assert.equal(cobranca.valor, 22500);
  assert.equal(cobranca.fechamentoId, revisao.id);
});

test("V6-08: persistência conserva o caso, histórico, rubricas e um lembrete por revisão e etapa", () => {
  const c = new Conversa();
  const pedido = c.ateOServico();
  c.tocar("Concluí", "profissional");
  c.tocar("Manter R$ 190", "profissional");
  c.tocar("Só mão de obra", "profissional");
  const caso = c.contestar();
  const salvo = () => armazenamento.limpar({ ...store.projecao(c.sessao), versao: armazenamento.VERSAO });
  assert.ok(!JSON.stringify(salvo()).includes("Detalhe temporário"));
  c.agora += 15 * clock.MINUTO;
  c.executar({ tipo: "prazos" });
  assert.match(c.textos("profissional"), /Lembrete/);
  assert.equal(salvo().financeiro.bloqueiosPedido[pedido.id], true);
  c.sessao = store.sessaoDeDados(salvo());
  c.executar({ tipo: "prazos" });
  assert.equal(c.sessao.eventos.filter((e) => e.tipo === "lembrete_fechamento").length, 1);
  c.perspectiva("profissional");
  c.executar({ tipo: "retomar", conversa: "profissional" });
  c.tocar("Justificar valor", "profissional");
  const token = c.ultimas.find(m => m.flow?.id === "revisao_valor").flow.token;
  assert.equal(c.responderValor("revisao_valor", { justificativa: "escopo" }, token).fluxo.aplicado, true);
  assert.equal(c.responderValor("revisao_valor", { justificativa: "escopo" }, token).fluxo.aplicado, false);
  c.agora += 15 * clock.MINUTO;
  c.executar({ tipo: "prazos" });
  assert.match(c.textos("cliente"), /Lembrete/);
  c.sessao = store.sessaoDeDados(salvo());
  c.executar({ tipo: "prazos" });
  const lembretes = c.sessao.eventos.filter((e) => e.tipo === "lembrete_fechamento");
  assert.deepEqual(lembretes.map((e) => e.protocolo), [caso.protocolo, caso.protocolo]);
  assert.equal(new Set(lembretes.map((e) => e.revisaoId)).size, 2);
  assert.equal(c.sessao.ocorrencias[caso.id].proximoPasso, "cliente");
  assert.deepEqual(c.sessao.financeiro.cobrancas, {});
});

test("V6-08: preserva Pix e repasse ao reabrir antes ou depois da transferência", () => {
  for (const repassado of [false, true]) {
    const c = new Conversa();
    c.ateOServico();
    c.tocar("Concluí", "profissional");
    c.tocar("Manter R$ 190", "profissional");
    c.tocar("Só mão de obra", "profissional");
    const caso = c.contestar();
    c.perspectiva("profissional");
    c.tocar("Justificar valor", "profissional");
    c.responderValor("revisao_valor", { justificativa: "escopo" });
    c.perspectiva("cliente");
    c.tocar("Aprovar valor revisado", "cliente");
    const [pix] = Object.values(c.sessao.financeiro.cobrancas);
    c.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: pix.id });
    c.executar({ tipo: "provedor", evento: { id: "Pv-1", tipo: "pagamento_confirmado", cobrancaId: pix.id, valor: pix.valor } });
    c.executar({ tipo: "provedor", evento: { id: "Pv-2", tipo: "liquidado", cobrancaId: pix.id } });
    const [repasse] = Object.values(c.sessao.financeiro.repasses);
    if (repassado) c.executar({ tipo: "provedor", evento: { id: "Pv-3", tipo: "repasse_confirmado", repasseId: repasse.id, valor: repasse.valor } });
    const lancamentos = c.sessao.financeiro.lancamentos;
    c.executar({ tipo: "texto", conversa: "cliente", texto: "meu protocolo" });
    c.tocar(caso.protocolo, "cliente");
    assert.equal(c.responderValor("contestacao_valor", { motivo: "outro" }).fluxo.aplicado, true);
    const reaberto = c.sessao.ocorrencias[caso.id];
    assert.equal(reaberto.protocolo, caso.protocolo);
    assert.deepEqual(reaberto.bloqueios, { cobranca: false, repasse: !repassado });
    assert.ok(reaberto.decisao.revisaoId && reaberto.historico.some((h) => h.acao === "reaberta" && h.fundamento === "outro" && h.autorId === caso.autorId));
    assert.match(c.textos("cliente"), new RegExp(`Recibo de teste RC-${pix.id}`));
    assert.equal(c.sessao.financeiro.cobrancas[pix.id].estado, "liquidada");
    assert.equal(c.sessao.financeiro.repasses[repasse.id].estado, repassado ? "confirmado" : "bloqueado");
    assert.deepEqual(c.sessao.financeiro.lancamentos, lancamentos);
    c.perspectiva("operacao");
    const operacao = { tipo: "operacao", ocorrenciaId: caso.id, versaoCaso: reaberto.versao, fechamentoId: reaberto.revisaoId, justificativa: "conciliacao" };
    assert.equal(c.executar({ ...operacao, acao: "encaminhar_financeiro" }).fluxo.ok, true);
    const encaminhado = c.sessao.ocorrencias[caso.id];
    assert.equal(encaminhado.proximoPasso, "financeiro");
    assert.deepEqual(c.sessao.financeiro.lancamentos, lancamentos);
    assert.equal(c.executar({ ...operacao, versaoCaso: encaminhado.versao, acao: "retomar_mediacao" }).fluxo.ok, true);
    assert.equal(c.sessao.ocorrencias[caso.id].proximoPasso, "operacao");
  }
});

test("V6-08: contestação de tentativa em andamento leva confirmação tardia à conciliação", () => {
  const c = new Conversa();
  c.ateOServico();
  c.tocar("Concluí", "profissional");
  c.tocar("Manter R$ 190", "profissional");
  c.tocar("Só mão de obra", "profissional");
  c.tocar("Está certo", "cliente");
  const [pix] = Object.values(c.sessao.financeiro.cobrancas);
  c.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: pix.id });
  const caso = c.contestar("Contestar valor");
  assert.equal(c.sessao.financeiro.cobrancas[pix.id].estado, "pendente");
  assert.ok(c.sessao.financeiro.cobrancas[pix.id].invalidadaEm);
  assert.match(c.textos("cliente"), /Pix anterior já foi solicitado/);
  c.perspectiva("profissional");
  c.tocar("Justificar valor", "profissional");
  c.responderValor("revisao_valor", { justificativa: "escopo" });
  c.perspectiva("cliente");
  c.tocar("Aprovar valor revisado", "cliente");
  assert.equal(c.sessao.ocorrencias[caso.id].status, "resolvida");
  assert.equal(c.sessao.financeiro.cobrancas[pix.id].estado, "pendente", "o retorno do provedor ainda está pendente");
  assert.equal(Object.values(c.sessao.financeiro.cobrancas).length, 1, "o aceite não libera outro Pix enquanto a primeira tentativa aguarda retorno");
  assert.equal(c.sessao.financeiro.lancamentos.filter((l) => l.tipo === "comissao_reconhecida").length, 1);
  c.provedor.length = 0;
  c.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: pix.id });
  assert.deepEqual(c.provedor, [], "o comando antigo não pode pedir pagamento após a invalidação");
  c.executar({ tipo: "provedor", evento: { id: "p-tardio", tipo: "pagamento_confirmado", cobrancaId: pix.id, valor: pix.valor } });
  assert.equal(Object.values(c.sessao.financeiro.divergencias)[0].tipo, "confirmacao_inesperada");
  assert.ok(!c.sessao.financeiro.lancamentos.some((l) => l.tipo === "pagamento_recebido"));
  assert.equal(Object.values(c.sessao.financeiro.cobrancas).length, 1, "aguarda conciliação mesmo após o retorno do provedor");
  c.perspectiva("operacao");
  const [divergencia] = Object.values(c.sessao.financeiro.divergencias);
  c.executar({ tipo: "operacao", acao: "conciliar", divergenciaId: divergencia.id });
  assert.deepEqual(Object.values(c.sessao.financeiro.cobrancas).map((item) => item.estado), ["expirada", "pendente"]);
});

test("cobrança de teste vencida gera outra tentativa, com outro id e o mesmo valor", () => {
  const c = new Conversa();
  c.ateOServico();
  c.tocar("Concluí", "profissional");
  c.tocar("Manter R$ 190", "profissional");
  c.tocar("Só mão de obra", "profissional");
  c.tocar("Está certo", "cliente");
  const primeira = Object.values(c.sessao.financeiro.cobrancas)[0];
  c.agora += (config.PRAZOS.COBRANCA_MIN + 1) * clock.MINUTO;
  c.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: primeira.id });
  const lista = Object.values(c.sessao.financeiro.cobrancas);
  assert.equal(lista.length, 2);
  assert.equal(c.sessao.financeiro.cobrancas[primeira.id].estado, "expirada");
  assert.equal(lista[1].valor, primeira.valor);
  assert.equal(lista[1].tentativa, 2);
  assert.match(c.textos("cliente"), /Esse código venceu\. Gerei outro/);
  assert.deepEqual(c.provedor, [], "nada é pedido ao provedor com o código vencido");
});

test("confirmação com valor diferente vai para a conciliação e não registra recebimento", () => {
  const c = new Conversa();
  c.ateOServico();
  c.tocar("Concluí", "profissional");
  c.tocar("Manter R$ 190", "profissional");
  c.tocar("Só mão de obra", "profissional");
  c.tocar("Está certo", "cliente");
  const cobranca = Object.values(c.sessao.financeiro.cobrancas)[0];
  c.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: cobranca.id });
  c.executar({ tipo: "provedor", evento: { id: "PVx", tipo: "pagamento_confirmado", cobrancaId: cobranca.id, valor: 1000 } });
  assert.equal(Object.values(c.sessao.financeiro.divergencias).length, 1);
  assert.ok(!c.sessao.financeiro.lancamentos.some((item) => item.tipo === "pagamento_recebido"));
  assert.equal(c.sessao.financeiro.cobrancas[cobranca.id].estado, "pendente");
});

test("pagamento só pela conta do cliente do pedido", () => {
  const c = new Conversa();
  c.ateOServico();
  c.tocar("Concluí", "profissional");
  c.tocar("Manter R$ 190", "profissional");
  c.tocar("Só mão de obra", "profissional");
  c.tocar("Está certo", "cliente");
  const cobranca = Object.values(c.sessao.financeiro.cobrancas)[0];
  c.executar({ tipo: "sistema", acao: "perfil", perfil: "helena" });
  c.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: cobranca.id });
  assert.equal(c.sessao.financeiro.cobrancas[cobranca.id].solicitadaEm, null, "outra conta não paga nem pede pagamento");
  assert.deepEqual(c.provedor, []);
});

// ---------- Operação ZeTech ----------

test("V6-08 mediação: justificativa de R$ 230, divergência e aceites de prestador e cliente", () => {
  const c = new Conversa();
  const pedido = c.ateOServico();
  c.tocar("Concluí", "profissional");
  c.tocar("Outro valor", "profissional");
  c.executar({ tipo: "texto", conversa: "profissional", texto: "230" });
  c.tocar("Só mão de obra", "profissional");
  const caso = c.contestar();
  c.perspectiva("profissional");
  c.tocar("Justificar valor", "profissional");
  c.responderValor("revisao_valor", { justificativa: "escopo" });
  const justificada = Object.values(c.sessao.financeiro.fechamentos).at(-1);
  assert.equal(justificada.composicao.total, 23000);
  assert.equal(justificada.anteriorId, caso.contestadaId);
  c.perspectiva("cliente");
  c.tocar("Continuo sem concordar", "cliente");
  let painel = dialog.estadoOperacao(c.sessao, c.agora, config);
  assert.equal(painel.casos[0].protocolo, caso.protocolo);
  c.perspectiva("operacao");
  const proposta = { tipo: "operacao", acao: "propor_mediacao", ocorrenciaId: caso.id, versaoCaso: painel.casos[0].versaoCaso, fechamentoId: justificada.id,
    maoDeObra: "190", materiais: "0", deslocamento: "0", adicionais: "0", desconto: "0", justificativa: "conciliacao" };
  assert.equal(c.executar({ tipo: "operacao", acao: "decidir", ocorrenciaId: caso.id, decisao: "valor_corrigido" }).fluxo.ok, false);
  assert.equal(c.executar(proposta).fluxo.ok, true);
  assert.equal(c.executar(proposta).fluxo.ok, false, "proposta repetida é obsoleta");
  const mediada = Object.values(c.sessao.financeiro.fechamentos).at(-1);
  assert.equal(mediada.autor, "operador");
  assert.equal(mediada.estado, "proposta");
  assert.deepEqual(c.sessao.financeiro.cobrancas, {});
  c.perspectiva("profissional");
  c.tocar("Aceitar proposta da ZeTech", "profissional");
  assert.equal(c.sessao.financeiro.fechamentos[mediada.id].respostaProfissional.autorId, caso.partes[1]);
  assert.equal(c.sessao.ocorrencias[caso.id].proximoPasso, "cliente");
  assert.deepEqual(c.sessao.financeiro.cobrancas, {});
  c.perspectiva("cliente");
  c.tocar("Aprovar valor revisado", "cliente");
  assert.equal(c.pedido(pedido.id).estado, "completed");
  assert.equal(Object.values(c.sessao.financeiro.cobrancas)[0].valor, 19000, "cobra o valor corrigido");
  painel = dialog.estadoOperacao(c.sessao, c.agora, config);
  assert.equal(painel.casos[0].status, "resolvida");
  assert.equal(c.sessao.ocorrencias[caso.id].decisao.autorId, caso.autorId);
  assert.equal(c.sessao.eventos.filter((e) => e.tipo === "conclusao_fisica").length, 1);
});

test("cadastro profissional é reconhecido por mensagens naturais e oferece acesso separado", () => {
  const mensagens = [
    "Quero me cadastrar", "Quero trabalhar com vocês", "Sou eletricista", "Sou encanador",
    "Como faço para oferecer meus serviços?", "Quero receber pedidos",
    "Gostaria de ser um prestador parceiro", "Como funciona para trabalhar pelo Seu Zé?",
  ];
  const c = new Conversa("prestador");
  c.executar({ tipo: "texto", conversa: "profissional", texto: "Oi" });
  assert.deepEqual(c.ultimas.at(-1).acoes.map((acao) => acao.titulo), ["Quero me cadastrar", "Já tenho conta"]);
  for (const texto of mensagens) {
    c.executar({ tipo: "texto", conversa: "profissional", texto });
    assert.ok(c.ultimas.some((item) => item.flow?.id === "cadastro_profissional"), texto);
  }
  c.executar({ tipo: "texto", conversa: "profissional", texto: "Já tenho conta" });
  assert.equal(c.ultimas.at(-1).flow.id, "acesso");
  assert.equal(c.ultimas.at(-1).flow.dadosIniciais.acessoPorEmail, true);
});

test("cadastro profissional impede duplicação e autentica a conta existente pelo canal", () => {
  const c = new Conversa("carlos");
  const email = "carlos.existente@exemplo.test";
  const credencial = { versao: 1, iteracoes: 1, sal: "sal", verificador: "verificador" };
  const cadastro = { nome: "Carlos Mendes", email, credencial, areas: ["eletricidade"], regioes: ["4305108"], dias: ["5"], periodos: ["manha"], valorBase: 150, termos: true };
  c.executar({ tipo: "texto", conversa: "profissional", texto: "Sou eletricista" });
  const token = c.ultimas.find((m) => m.flow).flow.token;
  assert.equal(c.executar({ tipo: "flow_concluir", flowToken: token, resposta: cadastro }).fluxo.aplicado, true);
  assert.equal(c.executar({ tipo: "flow_concluir", flowToken: token, resposta: cadastro }).fluxo.aplicado, false);
  c.executar({ tipo: "sistema", acao: "perfil", perfil: "prestador" });
  c.executar({ tipo: "texto", conversa: "profissional", texto: "Quero me cadastrar" });
  const cadastroToken = c.ultimas.find((m) => m.flow).flow.token;
  const duplicado = c.executar({ tipo: "flow_dados", flowToken: cadastroToken, acao: "email_cadastro", dados: { email: email.toUpperCase() } });
  assert.equal(duplicado.fluxo.sugerirAcesso, true);
  assert.equal(c.executar({ tipo: "flow_concluir", flowToken: cadastroToken, resposta: cadastro }).fluxo.campo, "email");
  assert.ok(!c.sessao.contas["conta-0007"]);
  c.executar({ tipo: "texto", conversa: "profissional", texto: "Já tenho conta" });
  const acessoToken = c.ultimas.find((m) => m.flow).flow.token;
  const entrar = (verificador) => c.executar({ tipo: "flow_concluir", flowToken: acessoToken, resposta: { acao: "entrar", email, verificador } });
  assert.equal(entrar("incorreto").fluxo.ok, false);
  assert.equal(c.sessao.aparelho.perfilProfissional, "prestador");
  assert.equal(entrar(credencial.verificador).fluxo.aplicado, true);
  assert.equal(c.sessao.aparelho.perfilProfissional, "carlos");
  assert.match(c.textos("profissional"), /Seu cadastro está em análise/);
});

test("percurso 4: profissional novo se cadastra, a operação habilita e ele recebe pedido", () => {
  const c = new Conversa("carlos");
  c.executar({ tipo: "texto", conversa: "profissional", texto: "quero trabalhar com vocês" });
  const flow = [...c.sessao.mensagens].reverse().find((item) => item.tipo === "flow");
  c.executar({ tipo: "flow_concluir", flowToken: flow.flow.token, resposta: {
    nome: "Carlos Mendes", email: "carlos.teste@exemplo.test", credencial: { versao: 1, iteracoes: 1, sal: "c2FsLWRlLXRlc3Rl", verificador: "dmVyaWZpY2Fkb3ItdGVzdGU=" },
    areas: ["eletricidade"], especialidades: ["tomadas"], regioes: ["4305108"], dias: ["1", "2", "3", "4", "5", "6"], periodos: ["manha", "tarde"], valorBase: 150, termos: true,
  } });
  const painel = dialog.estadoOperacao(c.sessao, c.agora, config);
  const cadastro = painel.cadastros.find((item) => item.nome === "Carlos Mendes");
  assert.equal(cadastro.situacao, "em_analise");
  assert.deepEqual(cadastro.cidades, ["Caxias do Sul"]);
  c.executar({ tipo: "texto", conversa: "profissional", texto: "Quero assinar o Pro" });
  assert.match(c.textos("profissional"), /em análise.*cadastro habilitado/s);
  assert.ok(!c.ultimas.some(m => m.acoes.some(a => a.titulo === "Assinar")));
  assert.equal(Object.keys(c.sessao.financeiro?.cobrancas || {}).length, 0);
  c.executar({ tipo: "sistema", acao: "perspectiva", perspectiva: "operacao" });
  c.executar({ tipo: "operacao", acao: "pendencia", contaId: cadastro.contaId });
  c.executar({ tipo: "sistema", acao: "perfil", perfil: "carlos" });
  c.executar({ tipo: "texto", conversa: "profissional", texto: "Como está meu cadastro?" });
  assert.match(c.textos("profissional"), /Seu cadastro precisa de um ajuste/);
  c.tocar("Minha conta", "profissional");
  const perfil = c.ultimas.find((item) => item.flow);
  c.executar({ tipo: "flow_concluir", flowToken: perfil.flow.token, resposta: { acao: "perfil", regioes: ["4305108"], valorBase: 160 } });
  assert.equal(c.sessao.contas[cadastro.contaId].profissional.situacao, "em_analise");
  assert.match(c.textos("profissional"), /voltou para a análise/);
  c.executar({ tipo: "sistema", acao: "perfil", perfil: "mariana" });
  c.executar({ tipo: "texto", conversa: "cliente", texto: "Minha tomada da cozinha não funciona, só nesse ponto, quinta de manhã, no Centro de Caxias do Sul" });
  assert.ok(!c.ultimas.some((item) => item.acoes.some((acao) => acao.titulo === "Pedir ao Carlos")), "em análise não aparece nas buscas");
  c.executar({ tipo: "sistema", acao: "perspectiva", perspectiva: "operacao" });
  c.executar({ tipo: "operacao", acao: "habilitar", contaId: cadastro.contaId });
  assert.ok(c.sessao.mensagens.some((item) => item.conversa === "profissional" && /^\*Equipe ZeTech\*\nOi, Carlos! Conferimos seu cadastro e ele foi aprovado/.test(item.texto)));
  assert.ok(c.sessao.eventos.some((item) => item.tipo === "habilitacao" && item.origem === "operador"));
  c.executar({ tipo: "sistema", acao: "perfil", perfil: "mariana" });
  c.executar({ tipo: "texto", conversa: "cliente", texto: "Minha tomada da cozinha não funciona, só nesse ponto, sexta de manhã, no Centro de Caxias do Sul" });
  assert.ok(c.ultimas.some((item) => item.opcoes && item.acoes.some((acao) => acao.titulo === "Pedir ao Carlos")), "habilitado aparece nas buscas");
  c.executar({ tipo: "sistema", acao: "perspectiva", perspectiva: "operacao" });
  c.executar({ tipo: "operacao", acao: "suspender", contaId: cadastro.contaId });
  c.executar({ tipo: "texto", conversa: "cliente", texto: "Minha tomada da sala não funciona, só nesse ponto, sábado de manhã, no Centro de Caxias do Sul" });
  assert.ok(!JSON.stringify(c.ultimas).includes("Pedir ao Carlos"), "suspenso não recebe pedidos novos");
});

test("operação: pedido sem resposta no prazo aparece na fila e o cliente é avisado", () => {
  const c = new Conversa();
  c.executar({ tipo: "texto", conversa: "cliente", texto: cenarios.REFERENCIA });
  c.tocar("Pedir à Lia", "cliente");
  c.agora += (config.PRAZOS.RESPOSTA_PEDIDO_MIN + 5) * clock.MINUTO;
  const painel = dialog.estadoOperacao(c.sessao, c.agora, config);
  assert.equal(painel.semResposta.length, 1);
  c.executar({ tipo: "sistema", acao: "perspectiva", perspectiva: "operacao" });
  c.executar({ tipo: "operacao", acao: "avisar_sem_resposta", pedidoId: painel.semResposta[0].pedidoId });
  assert.ok(c.sessao.mensagens.some((item) => item.conversa === "cliente" && /ainda não respondeu/.test(item.texto)));
});

// ---------- Negociação (percurso 2) ----------

function ateOEnvio(c) {
  c.executar({ tipo: "texto", conversa: "cliente", texto: cenarios.REFERENCIA });
  c.tocar("Pedir à Lia", "cliente");
  return c.sessao.pedidos.find((item) => item.estado === "pending");
}

test("Refinamento: negociar a partir da estimativa, contrapor, retomar e pagar o sinal do acordo", () => {
  const c = new Conversa();
  const { id } = ateOEnvio(c);
  c.tocar("Aceitar", "profissional");
  const oferta = c.ultimas.find(m => m.conversa === "cliente" && m.confirmacaoMensagem);
  assert.deepEqual(oferta.acoes.map(a => a.titulo), ["Seguir com a reserva", "Negociar valor", "Ver outras opções"]);
  assert.match(oferta.texto, /Estimativa de mão de obra: R\$ 190,00/);
  assert.doesNotMatch(oferta.texto, /calendário local|de teste|simula/i);
  c.tocar("Negociar valor", "cliente");
  c.executar({ tipo: "texto", conversa: "cliente", texto: "Meu orçamento é de R$ 170." });
  assert.equal(Object.values(c.sessao.propostas || {}).length, 0);
  c.tocar("Enviar proposta", "cliente");
  assert.equal(dialog.estadoDemo(c.sessao, c.agora).simular, true);
  c.tocar("Contrapropor", "profissional");
  c.executar({ tipo: "texto", conversa: "profissional", texto: "180" });
  c.tocar("Enviar proposta", "profissional");
  const [primeira, revisao] = Object.values(c.sessao.propostas);
  assert.deepEqual([primeira.estado, revisao.parentId, revisao.maoDeObra], ["substituida", primeira.id, 18000]);
  const eventos = tipo => c.sessao.eventos.filter(e => e.pedidoId === id && e.tipo === tipo);
  assert.equal(eventos("proposta_respondida").length, 0);
  assert.equal(Object.values(c.sessao.financeiro.cobrancas).length, 0);
  c.sessao = store.sessaoDeDados(armazenamento.limpar({ ...store.projecao(c.sessao), versao: armazenamento.VERSAO }));
  c.executar({ tipo: "retomar", conversa: "cliente" });
  c.tocar("Aceitar R$ 180", "cliente");
  assert.equal(c.pedido(id).acordoId, revisao.id);
  c.tocar("Seguir com a reserva", "cliente");
  const [sinal] = Object.values(c.sessao.financeiro.cobrancas);
  assert.equal(sinal.valor, 3600);
  assert.equal(Object.values(c.sessao.financeiro.preReservas)[0].propostaId, revisao.id);
  assert.equal(eventos("reserva").length, 0);
  c.pagarSinal();
  assert.equal(c.pedido(id).estado, "reserved");
  assert.equal(eventos("pedido_enviado").length, 1);
  assert.equal(eventos("proposta_enviada").length, 2);
  assert.deepEqual(eventos("proposta_respondida").map(e => [e.revisaoId, e.para]), [[revisao.id, "aceita"]]);
  assert.equal(eventos("sinal_confirmado").length, 1);
  assert.equal(eventos("reserva").length, 1);
});

test("Refinamento: dúvida, explicação e pedido de desconto preservam as condições", () => {
  const c = new Conversa();
  const { id } = ateOEnvio(c);
  c.tocar("Aceitar", "profissional");
  for (const texto of ["Tem desconto?", "Achei caro.", "Tem como negociar?", "Dá para melhorar esse valor?"]) {
    c.executar({ tipo: "texto", conversa: "cliente", texto });
    assert.match(c.textos("cliente"), /Quanto você gostaria de propor/);
  }
  c.executar({ tipo: "texto", conversa: "cliente", texto: "Dá para fazer mais barato em outro horário?" });
  assert.match(c.textos("cliente"), /Qual valor e horário/);
  c.executar({ tipo: "texto", conversa: "cliente", texto: "Os R$ 190 incluem materiais e deslocamento?" });
  assert.match(c.textos("cliente"), /Materiais: sem valor informado[\s\S]*Deslocamento: sem valor informado/);
  c.tocar("Pedir detalhes", "cliente");
  c.tocar("Responder à dúvida", "profissional");
  c.executar({ tipo: "texto", conversa: "profissional", texto: "Esse preço é só da instalação." });
  assert.match(c.textos("cliente"), /Lia explicou[\s\S]*só da instalação/);
  assert.equal(c.pedido(id).estimativa, 190);
  assert.equal(Object.values(c.sessao.propostas || {}).length, 0);
  assert.equal(Object.values(c.sessao.financeiro.preReservas).length, 0);
});

test("Refinamento: envio substitui pré-reserva e cobrança, consulta e prévia preservam ambas", () => {
  const c = new Conversa();
  const { id } = ateOEnvio(c);
  c.tocar("Aceitar", "profissional");
  c.tocar("Seguir com a reserva", "cliente");
  const [antiga] = Object.values(c.sessao.financeiro.cobrancas);
  c.tocar("Negociar valor", "cliente");
  c.executar({ tipo: "texto", conversa: "cliente", texto: "Mão de obra 180 e materiais 40" });
  assert.equal(c.sessao.financeiro.cobrancas[antiga.id].estado, "pendente");
  c.tocar("Enviar proposta", "cliente");
  assert.equal(c.sessao.financeiro.cobrancas[antiga.id].estado, "cancelada");
  c.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: antiga.id });
  assert.equal(c.provedor.length, 0);
  c.tocar("Aceitar R$ 180", "profissional");
  c.tocar("Seguir com a reserva", "cliente");
  const [anterior, atual] = Object.values(c.sessao.financeiro.preReservas);
  assert.deepEqual([anterior.estado, atual.estado, atual.composicao.base, atual.composicao.total], ["cancelada", "vigente", 18000, 22000]);
  assert.notEqual(anterior.obrigacaoId, atual.obrigacaoId);
  const nova = Object.values(c.sessao.financeiro.cobrancas).at(-1);
  assert.deepEqual([nova.obrigacaoId, nova.valor], [atual.obrigacaoId, 3600]);
  c.pagarSinal();
  c.executar({ tipo: "texto", conversa: "cliente", texto: "Consegue fazer por R$ 150?" });
  assert.equal(c.pedido(id).estado, "reserved");
  assert.equal(c.sessao.financeiro.preReservas[atual.id].estado, "confirmada");
  assert.equal(Object.values(c.sessao.financeiro.cobrancas).length, 2);
  assert.deepEqual(c.sessao.financeiro.estornos, {});
});

test("Refinamento: autenticação após recarga preserva as rubricas e exige o envio da proposta", () => {
  const c = new Conversa();
  const { id } = ateOEnvio(c);
  c.tocar("Aceitar", "profissional");
  c.executar({ tipo: "demo", acao: "expirar_sessao" });
  c.executar({ tipo: "texto", conversa: "cliente", texto: "Proponho mão de obra 170 e materiais 40" });
  c.sessao = store.sessaoDeDados(armazenamento.limpar({ ...store.projecao(c.sessao), versao: armazenamento.VERSAO }));
  c.executar({ tipo: "demo", acao: "restaurar_acesso" });
  assert.deepEqual(c.sessao.propostas, {});
  c.tocar("Enviar proposta", "cliente");
  const [proposta] = Object.values(c.sessao.propostas);
  assert.equal(proposta.pedidoId, id);
  assert.equal(proposta.maoDeObra, 17000);
  assert.equal(proposta.termos.itens.materiais, 4000);
  assert.equal(proposta.composicao.total, 21000);
  assert.deepEqual(c.sessao.financeiro.cobrancas, {});
});

test("Refinamento: prestador contrapõe apenas o horário com o valor da revisão recebida", () => {
  const c = new Conversa();
  c.executar({ tipo: "texto", conversa: "cliente", texto: "Minha torneira da cozinha está pingando, amanhã à tarde, no Centro" });
  c.tocar("Pedir à Joana", "cliente");
  c.executar({ tipo: "texto", conversa: "cliente", texto: "Posso pagar 155?" });
  c.tocar("Enviar proposta", "cliente");
  const [original] = Object.values(c.sessao.propostas);
  c.executar({ tipo: "sistema", acao: "perfil", perfil: "joana" });
  c.tocar("Contrapropor", "profissional");
  c.executar({ tipo: "texto", conversa: "profissional", texto: "Na quinta às 16h" });
  assert.equal(Object.values(c.sessao.propostas).length, 1);
  c.tocar("Enviar proposta", "profissional");
  const revisao = Object.values(c.sessao.propostas).at(-1);
  assert.equal(revisao.parentId, original.id);
  assert.equal(revisao.vaga.hora, "16:00");
  assert.notEqual(revisao.vaga.inicio, original.vaga.inicio);
  assert.equal(revisao.maoDeObra, original.maoDeObra);
  assert.ok(!c.pedido(original.pedidoId).acordoId);
});

test("Refinamento: recusa da contraproposta devolve a escolha ao cliente", () => {
  const c = new Conversa();
  const { id } = ateOEnvio(c);
  c.tocar("Aceitar", "profissional");
  const ofertaInicial = c.ultimas.find(m => m.conversa === "cliente" && m.confirmacaoMensagem);
  const continuar = ofertaInicial.acoes.find(a => a.titulo === "Seguir com a reserva");
  c.executar({ tipo: "texto", conversa: "cliente", texto: "Consegue fazer por R$ 170?" });
  c.tocar("Enviar proposta", "cliente");
  c.tocar("Recusar proposta", "profissional");
  assert.equal(Object.values(c.sessao.propostas)[0].estado, "recusada");
  assert.equal(c.pedido(id).estimativa, 190);
  assert.ok(!c.pedido(id).acordoId);
  c.executar({ tipo: "acao", mensagemId: ofertaInicial.id, acaoId: continuar.id });
  assert.equal(c.pedido(id).estado, "accepted");
  assert.deepEqual(c.sessao.financeiro.preReservas, {});
  c.tocar("Seguir assim", "cliente");
  assert.match(c.textos("cliente"), /Estimativa de mão de obra: R\$ 190,00/);
  assert.deepEqual(c.sessao.financeiro.cobrancas, {});
});

test("Refinamento: sinal solicitado antes da revisão vai para conciliação se chegar tarde", () => {
  const c = new Conversa();
  const { id } = ateOEnvio(c);
  c.tocar("Aceitar", "profissional");
  c.tocar("Seguir com a reserva", "cliente");
  const [original] = Object.values(c.sessao.financeiro.cobrancas);
  c.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: original.id });
  c.executar({ tipo: "texto", conversa: "cliente", texto: "Posso pagar R$ 180?" });
  c.tocar("Enviar proposta", "cliente");
  assert.ok(c.sessao.financeiro.cobrancas[original.id].invalidadaEm);
  c.atenderProvedor();
  const fin = c.sessao.financeiro;
  assert.equal(c.pedido(id).estado, "accepted");
  assert.equal(Object.values(fin.divergencias)[0].tipo, "confirmacao_inesperada");
  assert.deepEqual(fin.lancamentos.map(l => l.tipo), ["pagamento_indevido_recebido"]);
  assert.equal(Object.values(fin.cobrancas).length, 1);
  assert.deepEqual(fin.estornos, {});
});

test("Refinamento: a data desconhecida só entra na conversa quando o cliente pergunta", () => {
  const c = new Conversa();
  const { id } = ateOEnvio(c);
  c.tocar("Aceitar", "profissional");
  assert.equal(c.pedido(id).vaga.feriado, "desconhecido");
  assert.doesNotMatch(c.textos("cliente"), /feriado|calendário/i);
  c.executar({ tipo: "texto", conversa: "cliente", texto: "É feriado nessa data?" });
  assert.match(c.textos("cliente"), /Não tenho confirmação de feriado local/);
  assert.equal(c.pedido(id).vaga.feriado, "desconhecido");
  const { resumoData } = require("../public/js/conversa/negociacao.js");
  assert.match(resumoData({ classeData: "feriado", feriado: "ficticio", acrescimoData: 2600 }), /Acréscimo de feriado: R\$ 26.*Feriado fictício/);
});

test("percurso 2: cliente propõe, profissional contrapõe, cliente aceita e o valor combinado vai para o fechamento", () => {
  const c = new Conversa();
  const pedido = ateOEnvio(c);
  c.executar({ tipo: "texto", conversa: "cliente", texto: "consigo 150" });
  c.tocar("Enviar proposta", "cliente");
  assert.match(c.textos("cliente"), /Mandei sua proposta para a Lia: mão de obra de R\$ 150\. Total: R\$ 150 · versão 1\..*Vale por 15 minutos/);
  assert.match(c.textos("profissional"), /propôs R\$ 150 de mão de obra/);
  c.tocar("Contrapropor", "profissional");
  c.executar({ tipo: "texto", conversa: "profissional", texto: "170" });
  c.tocar("Enviar proposta", "profissional");
  assert.match(c.textos("cliente"), /A Lia propôs R\$ 170 de mão de obra/);
  const lista = Object.values(c.sessao.propostas).sort((a, b) => a.rev - b.rev);
  assert.deepEqual(lista.map((item) => [item.rev, item.estado, item.autorPapel]), [[0, "substituida", "cliente"], [1, "enviada", "profissional"]]);
  c.tocar("Aceitar R$ 170", "cliente");
  const combinado = c.pedido(pedido.id);
  assert.equal(combinado.estado, "accepted", "aceitar a contraproposta aceita o pedido");
  assert.equal(combinado.estimativa, 170);
  c.tocar("Seguir com a reserva", "cliente");
  c.pagarSinal();
  c.agora = combinado.vaga.inicio + 2 * 3600 * 1000;
  c.executar({ tipo: "demo", acao: "avancar_servico", pedidoId: pedido.id });
  c.tocar("Concluí", "profissional");
  c.tocar("Manter R$ 170", "profissional");
  c.tocar("Só mão de obra", "profissional");
  c.tocar("Está certo", "cliente");
  assert.deepEqual(Object.values(c.sessao.financeiro.cobrancas).map((item) => item.valor), [3400, 13600]);
});

test("negociação: a política responde pelo profissional ausente e nunca pelo perfil ativo", () => {
  const c = new Conversa();
  const pedido = ateOEnvio(c);
  c.executar({ tipo: "texto", conversa: "cliente", texto: "faz por 150?" });
  c.tocar("Enviar proposta", "cliente");
  c.executar({ tipo: "demo", acao: "simular_resposta", pedidoId: pedido.id });
  const contra = Object.values(c.sessao.propostas).find((item) => item.autorPapel === "profissional");
  assert.equal(contra.maoDeObra, 17000, "de 70% a 90% da referência: contrapõe a média");
  assert.equal(contra.origem, "automacao");
  assert.equal(c.pedido(pedido.id).estado, "pending", "a resposta do cliente ativo continua com ele");
  assert.ok(c.sessao.eventos.some((item) => item.tipo === "proposta_enviada" && item.origem === "automacao"));
  const d = new Conversa();
  const outro = ateOEnvio(d);
  d.executar({ tipo: "texto", conversa: "cliente", texto: "pode ser 180" });
  d.tocar("Enviar proposta", "cliente");
  d.executar({ tipo: "demo", acao: "simular_resposta", pedidoId: outro.id });
  assert.equal(d.pedido(outro.id).estado, "accepted");
  assert.equal(d.pedido(outro.id).estimativa, 180);
});

test("negociação: proposta vencida não confirma nada e o limite de revisões é respeitado", () => {
  const c = new Conversa();
  const pedido = ateOEnvio(c);
  c.executar({ tipo: "texto", conversa: "cliente", texto: "consigo 160" });
  c.tocar("Enviar proposta", "cliente");
  c.agora += (config.PRAZOS.PROPOSTA_MIN + 1) * clock.MINUTO;
  c.tocar("Aceitar R$ 160", "profissional");
  assert.match(c.textos("profissional"), /Essa proposta venceu/);
  assert.equal(c.pedido(pedido.id).estimativa, 190);
  for (const valor of [150, 155, 160]) {
    c.executar({ tipo: "texto", conversa: "cliente", texto: `consigo ${valor}` });
    c.tocar("Enviar proposta", "cliente");
    c.tocar("Recusar proposta", "profissional");
  }
  c.executar({ tipo: "texto", conversa: "cliente", texto: "consigo 165" });
  assert.match(c.textos("cliente"), /Chegamos ao limite de propostas/);
});

// ---------- Plano Pro (percurso 5) ----------

test("percurso 5: Pro apresentado, pago no teste, ativo só depois do provedor, benefícios e cancelamento ao fim do período", () => {
  const c = new Conversa("lia");
  c.executar({ tipo: "sistema", acao: "perspectiva", perspectiva: "profissional" });
  c.executar({ tipo: "texto", conversa: "profissional", texto: "meus indicadores" });
  assert.match(c.textos("profissional"), /O relatório do mês faz parte do Plano Pro/);
  c.executar({ tipo: "texto", conversa: "profissional", texto: "quero saber do plano pro" });
  assert.match(c.textos("profissional"), /R\$ 39,90 por mês, com renovação manual[\s\S]*O Pro não muda a ordem em que você aparece/);
  c.tocar("Assinar", "profissional");
  const cobranca = Object.values(c.sessao.financeiro.cobrancas).find((item) => item.finalidade === "assinatura");
  assert.equal(cobranca.valor, 3990);
  const assinatura = Object.values(c.sessao.assinaturas.lista)[0];
  assert.equal(assinatura.estado, "aguardando_pagamento", "sem pagamento, nada ativa");
  c.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: cobranca.id });
  assert.equal(c.sessao.assinaturas.lista[assinatura.id].estado, "aguardando_pagamento");
  c.atenderProvedor();
  const ativa = c.sessao.assinaturas.lista[assinatura.id];
  assert.equal(ativa.estado, "ativa");
  assert.ok(c.sessao.financeiro.lancamentos.some((item) => item.tipo === "mensalidade_recebida" && item.valor === 3990));
  assert.ok(!c.sessao.financeiro.lancamentos.some((item) => item.tipo === "comissao_reconhecida"), "mensalidade não entra em comissão");
  c.executar({ tipo: "texto", conversa: "profissional", texto: "meus indicadores" });
  assert.match(c.textos("profissional"), /Seu mês \(\d{4}-\d{2}\): \d+ pedidos recebidos/);
  c.executar({ tipo: "texto", conversa: "profissional", texto: "agenda em lote" });
  c.tocar("Manhãs, seg a sex", "profissional");
  assert.match(c.textos("profissional"), /Prévia: Manhãs, seg a sex nas próximas 4 semanas/);
  c.tocar("Aplicar", "profissional");
  assert.equal(c.sessao.agenda.ajustes.h4.emLote, true);
  c.executar({ tipo: "texto", conversa: "profissional", texto: "cancelar o plano" });
  assert.equal(c.sessao.assinaturas.lista[assinatura.id].estado, "cancelamento_agendado");
  assert.match(c.textos("profissional"), /Os extras do Pro ficam até/);
  c.agora = ativa.fim + clock.MINUTO;
  c.executar({ tipo: "texto", conversa: "profissional", texto: "meus indicadores" });
  assert.equal(c.sessao.assinaturas.lista[assinatura.id].estado, "expirada");
  assert.match(c.sessao.mensagens.filter((item) => item.conversa === "profissional").map((item) => item.texto).join("\n"), /Seu Plano Pro terminou em/);
  const tipos = c.sessao.eventos.map((item) => item.tipo);
  for (const tipo of ["pro_adesao", "pro_ativacao", "pro_cancelamento", "pro_expiracao"]) assert.ok(tipos.includes(tipo), tipo);
});

test("Pro não muda a ordem das indicações", () => {
  const sem = new Conversa();
  sem.executar({ tipo: "texto", conversa: "cliente", texto: cenarios.REFERENCIA });
  const ordemSem = sem.ultimas.find((item) => item.opcoes).acoes.map((acao) => acao.titulo);
  const com = new Conversa("lia");
  com.executar({ tipo: "sistema", acao: "perspectiva", perspectiva: "profissional" });
  com.executar({ tipo: "texto", conversa: "profissional", texto: "plano pro" });
  com.tocar("Assinar", "profissional");
  const cobranca = Object.values(com.sessao.financeiro.cobrancas)[0];
  com.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: cobranca.id });
  com.atenderProvedor();
  com.executar({ tipo: "sistema", acao: "perspectiva", perspectiva: "cliente" });
  com.executar({ tipo: "sistema", acao: "perfil", perfil: "mariana" });
  com.executar({ tipo: "texto", conversa: "cliente", texto: cenarios.REFERENCIA });
  assert.deepEqual(com.ultimas.find((item) => item.opcoes).acoes.map((acao) => acao.titulo), ordemSem);
});

test("V6-05: confirmar falha, recuperar código vencido e pagar uma única vez", () => {
  const c = new Conversa("lia");
  const perguntar = texto => c.executar({ tipo: "texto", conversa: "profissional", texto });
  const pagar = id => c.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: id });
  const cobrancas = () => Object.values(c.sessao.financeiro?.cobrancas || {});
  const assinatura = () => Object.values(c.sessao.assinaturas.lista)[0];
  for (const texto of ["Quanto custa o plano?", "O que eu ganho com o Pro?", "Como faço para contratar?", "Vale a pena assinar?", "Como renovar o plano?"]) {
    perguntar(texto);
    assert.match(c.textos("profissional"), /39,90.*renovação manual/s, texto);
    assert.equal(cobrancas().length, 0);
  }
  const oferta = c.ultimas.find(m => m.acoes.some(a => a.titulo === "Assinar"));
  const adesao = { tipo: "acao", mensagemId: oferta.id, acaoId: oferta.acoes.find(a => a.titulo === "Assinar").id };
  c.executar({ tipo: "sistema", acao: "perfil", perfil: "joana" });
  c.executar(adesao);
  c.executar({ tipo: "sistema", acao: "perspectiva", perspectiva: "cliente" });
  c.executar(adesao);
  assert.equal(cobrancas().length, 0, "a oferta pertence ao canal e ao perfil que a receberam");
  c.executar({ tipo: "sistema", acao: "perfil", perfil: "lia" });
  c.tocar("Assinar", "profissional");
  const primeira = cobrancas()[0];
  perguntar("Minha assinatura está ativa?");
  assert.match(c.textos("profissional"), /aguarda o pagamento/);
  assert.equal(cobrancas().length, 1);
  c.executar({ tipo: "sistema", acao: "perspectiva", perspectiva: "cliente" });
  pagar(primeira.id);
  assert.equal(cobrancas()[0].solicitadaEm, null);
  c.executar({ tipo: "sistema", acao: "perspectiva", perspectiva: "profissional" });
  pagar(primeira.id);
  c.executar({ tipo: "provedor", evento: { id: "falha-pro", tipo: "pagamento_falhou", cobrancaId: primeira.id } });
  assert.match(c.textos("profissional"), /pagamento falhou/);
  c.tocar("Gerar novo código", "profissional");
  const segunda = cobrancas()[1];
  c.agora = segunda.venceEm;
  perguntar("Quando meu plano vence?");
  assert.match(c.textos("profissional"), /código venceu/);
  assert.equal(assinatura().estado, "aguardando_pagamento");
  c.tocar("Gerar novo código", "profissional");
  assert.equal(cobrancas().length, 3);
  const terceira = cobrancas()[2];
  pagar(terceira.id);
  pagar(terceira.id);
  const confirmar = valor => ({ tipo: "pagamento_confirmado", cobrancaId: terceira.id, valor, transacaoId: `TX-${valor}`,
    moeda: "BRL", obrigacaoId: terceira.obrigacaoId, pagadorId: terceira.pagadorId });
  c.executar({ tipo: "provedor", evento: { id: "valor-incorreto", ...confirmar(3900) } });
  assert.equal(assinatura().estado, "aguardando_pagamento");
  const evento = { id: "confirmado", ...confirmar(3990) };
  c.executar({ tipo: "provedor", evento });
  c.executar({ tipo: "provedor", evento });
  assert.equal(assinatura().estado, "ativa");
  assert.equal(Object.keys(c.sessao.assinaturas.lista).length, 1);
  assert.equal(c.sessao.financeiro.lancamentos.filter(l => l.tipo === "mensalidade_recebida").length, 1);
  perguntar("Como faço para cancelar minha assinatura?");
  assert.equal(assinatura().estado, "ativa");
  perguntar("Quero cancelar minha assinatura");
  assert.equal(assinatura().estado, "cancelamento_agendado");
  const fimPago = assinatura().fim;
  perguntar("Quero renovar o plano");
  perguntar("Quando meu plano vence?");
  assert.match(c.textos("profissional"), /período pago continua até/);
  c.tocar("Desistir da adesão", "profissional");
  assert.equal(assinatura().fim, fimPago);
  assert.equal(assinatura().estado, "cancelamento_agendado");
  const desistida = Object.values(c.sessao.assinaturas.lista).at(-1);
  assert.equal(desistida.estado, "desistida");
  assert.equal(c.sessao.financeiro.cobrancas[desistida.cobrancaId].estado, "cancelada");
  pagar(desistida.cobrancaId);
  assert.equal(c.sessao.financeiro.lancamentos.filter(l => l.tipo === "mensalidade_recebida").length, 1);
});

test("V6-09: Pro renova manualmente enquanto ativo e mantém apenas um período futuro após recarga e cancelamento", () => {
  const c = new Conversa("lia");
  const texto = (texto) => c.executar({ tipo: "texto", conversa: "profissional", texto });
  texto("Plano Pro");
  c.tocar("Assinar", "profissional");
  const [inicio] = Object.values(c.sessao.financeiro.cobrancas);
  c.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: inicio.id });
  c.atenderProvedor();
  texto("minha agenda");
  c.responderValor("conta_profissional", { acao: "agenda", dias: ["4", "6"], periodos: ["tarde"], sabado: "normal" });
  assert.equal(c.sessao.agenda.ajustes.h4.datasEspeciais.sabado.modo, "normal");
  texto("Quero renovar o plano");
  const renovacao = Object.values(c.sessao.financeiro.cobrancas).at(-1);
  assert.notEqual(renovacao.id, inicio.id);
  c.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: renovacao.id, meio: "cartao" });
  c.atenderProvedor();
  c.sessao = store.sessaoDeDados(armazenamento.limpar({ ...store.projecao(c.sessao), versao: armazenamento.VERSAO }));
  texto("Quero renovar o plano");
  assert.match(c.textos("profissional"), /Próximo período pago/);
  assert.equal(Object.keys(c.sessao.financeiro.cobrancas).length, 2);
  texto("Quero cancelar o plano");
  const [atual, futuro] = Object.values(c.sessao.assinaturas.lista);
  assert.equal(atual.fim, futuro.inicio);
  assert.ok(futuro.pagaEm < futuro.inicio);
  assert.equal(futuro.estado, "cancelamento_agendado");
  const assinaturas = require("../public/js/negocio/assinaturas.js");
  assert.equal(assinaturas.temBeneficio(c.sessao.assinaturas, atual.profissionalId, futuro.inicio), true);
  assert.equal(assinaturas.temBeneficio(c.sessao.assinaturas, atual.profissionalId, futuro.fim), false);
});

test("V6-09: remarcação com acréscimo configurado no gratuito conserva o sinal original", () => {
  const c = new Conversa("lia");
  c.executar({ tipo: "texto", conversa: "profissional", texto: "minha agenda" });
  const resultado = c.responderValor("conta_profissional", { acao: "agenda", dias: ["4", "6"], periodos: ["tarde"],
    sabado: "acrescimo", sabadoValor: "30", domingo: "indisponivel" });
  assert.equal(resultado.fluxo.aplicado, true);
  assert.equal(c.sessao.agenda.ajustes.h4.datasEspeciais.sabado.valor, 3000);
  c.executar({ tipo: "sistema", acao: "perfil", perfil: "mariana" });
  const pedido = ateOEnvio(c);
  c.tocar("Aceitar", "profissional");
  c.tocar("Seguir com a reserva", "cliente");
  c.pagarSinal();
  c.executar({ tipo: "texto", conversa: "cliente", texto: "Na verdade prefiro sábado à tarde" });
  c.tocar("Sim, mudar", "cliente");
  c.tocar("Aceitar", "profissional");
  assert.match(c.textos("cliente"), /Acréscimo de sábado: R\$ 30/);
  c.tocar("Seguir com a reserva", "cliente");
  const remarcado = c.pedido(pedido.id);
  assert.equal(remarcado.estado, "reserved");
  assert.equal(remarcado.vaga.dia, "2026-12-05");
  assert.equal(c.sessao.propostas[remarcado.acordoId].composicao.total, 22000);
  assert.deepEqual(Object.values(c.sessao.financeiro.cobrancas).map(c => c.valor), [3800]);
  c.agora = remarcado.vaga.fim;
  c.executar({ tipo: "demo", acao: "avancar_servico", pedidoId: remarcado.id });
  c.tocar("Concluí", "profissional");
  c.tocar("Manter R$ 190", "profissional");
  c.tocar("Só mão de obra", "profissional");
  c.tocar("Está certo", "cliente");
  assert.deepEqual(Object.values(c.sessao.financeiro.cobrancas).map(c => c.valor), [3800, 18200]);
});

// ---------- Áudio (percurso 6) ----------

test("percurso 6: atendimento iniciado por áudio transcrito segue como texto e registra o método", () => {
  const c = new Conversa();
  c.executar({ tipo: "audio", conversa: "cliente", audio: { src: "blob:teste", duracao: 6 }, transcricao: cenarios.REFERENCIA, metodo: "local" });
  const audio = c.sessao.mensagens.find((item) => item.tipo === "audio");
  assert.equal(audio.audio.transcricao, cenarios.REFERENCIA);
  assert.match(c.textos("cliente"), /^Entendi assim: “Oi, preciso de um encanador/);
  assert.ok(c.ultimas.some((item) => item.opcoes), "segue para as opções como se fosse texto");
  assert.ok(c.sessao.eventos.some((item) => item.metodo === "audio"));
  const pedido = c.sessao.pedidos[c.sessao.pedidos.length - 1];
  assert.equal(pedido.origemPedido, "audio");
});

test("áudio sem transcrição: o Seu Zé pede o texto e não inventa resposta", () => {
  const c = new Conversa();
  const antes = c.sessao.pedidos.length;
  c.executar({ tipo: "audio", conversa: "cliente", audio: { src: "blob:teste", duracao: 4 }, transcricao: null });
  assert.equal(c.textos("cliente"), "Recebi seu áudio, mas não consegui entender por aqui. Pode me escrever o que você disse?");
  assert.equal(c.sessao.pedidos.length, antes, "nenhum pedido criado a partir de áudio não entendido");
});

test("A02: proposta de preço e horário retoma após o acesso e reserva a revisão aceita", () => {
  const c = new Conversa();
  c.executar({ tipo: "texto", conversa: "cliente", texto: "Minha torneira da cozinha está pingando, amanhã à tarde, no Centro" });
  c.tocar("Pedir à Joana", "cliente");
  const pedido = c.sessao.pedidos.find((item) => item.estado === "pending");
  assert.notEqual(pedido.vaga.hora, "16:00");
  c.executar({ tipo: "demo", acao: "expirar_sessao" });
  c.executar({ tipo: "texto", conversa: "cliente", texto: "Em vez de 175, oferece pra Joana 155 na quinta às 16h." });
  assert.deepEqual(Object.values(c.sessao.propostas || {}), []);
  c.executar({ tipo: "demo", acao: "restaurar_acesso" });
  assert.deepEqual(Object.values(c.sessao.propostas || {}), []);
  c.tocar("Enviar proposta", "cliente");
  const [proposta] = Object.values(c.sessao.propostas);
  assert.equal(proposta.maoDeObra, 15500);
  assert.equal(proposta.vaga.hora, "16:00");
  assert.equal(c.pedido(pedido.id).vaga.inicio, pedido.vaga.inicio);
  c.executar({ tipo: "sistema", acao: "perfil", perfil: "joana" });
  c.tocar("Aceitar R$ 155", "profissional");
  c.executar({ tipo: "sistema", acao: "perfil", perfil: "mariana" });
  assert.equal(c.pedido(pedido.id).vaga.inicio, proposta.vaga.inicio);
  c.tocar("Seguir com a reserva", "cliente");
  c.pagarSinal();
  assert.equal(c.pedido(pedido.id).estado, "reserved");
});

test("A02: contraproposta após acesso mantém o horário da revisão respondida", () => {
  const c = new Conversa();
  const pedido = ateOEnvio(c);
  c.executar({ tipo: "texto", conversa: "cliente", texto: "consigo 150" });
  c.tocar("Enviar proposta", "cliente");
  c.tocar("Contrapropor", "profissional");
  c.executar({ tipo: "sistema", acao: "perspectiva", perspectiva: "profissional" });
  c.executar({ tipo: "demo", acao: "expirar_sessao" });
  c.executar({ tipo: "texto", conversa: "profissional", texto: "170" });
  c.executar({ tipo: "demo", acao: "restaurar_acesso" });
  c.tocar("Enviar proposta", "profissional");
  const revisao = Object.values(c.sessao.propostas).at(-1);
  assert.equal(revisao.maoDeObra, 17000);
  assert.equal(revisao.vaga.inicio, pedido.vaga.inicio);
});

test("D1: fechamento com material guarda a composição sem criar cobrança ou comissão", () => {
  const c = new Conversa();
  const pedido = c.ateOServico();
  c.tocar("Concluí", "profissional");
  c.tocar("Manter R$ 190", "profissional");
  c.tocar("Teve material", "profissional");
  c.executar({ tipo: "texto", conversa: "profissional", texto: "40" });
  const fechamento = Object.values(c.sessao.financeiro.fechamentos)[0];
  assert.equal(fechamento.composicao.itens.materiais, 4000);
  assert.match(c.textos("cliente"), /Confirmar a realização registra que o serviço foi feito\. O aceite dos novos valores acontece depois da revisão\./);
  c.tocar("Confirmar realização", "cliente");
  assert.match(c.textos("cliente"), /O valor de R\$ 230 ficou fora do combinado \(combinado: R\$ 190\) e precisa de revisão antes do pagamento\. Nenhuma cobrança do saldo foi criada\./);
  assert.equal(c.pedido(pedido.id).estado, "completed", "o toque confirma só a realização");
  assert.deepEqual(Object.values(c.sessao.financeiro.cobrancas), []);
  assert.deepEqual(c.sessao.financeiro.lancamentos, []);
});

test("A10: avaliação em dezembro preserva a competência de novembro", () => {
  const pedidos = require("../public/js/pedidos.js");
  const model = require("../public/js/model.js");
  const novembro = clock.interpretarRelogio("2026-11-30T12:00");
  const dezembro = clock.interpretarRelogio("2026-12-01T12:00");
  const pedido = model.criarPedido("P1", {
    profissionalId: "h4", estado: "completed", valorFinal: 190, avaliacao: 5,
    atualizadoEm: dezembro, eventos: [{ tipo: "completed", em: novembro, por: "cliente" }],
  });
  assert.equal(pedidos.ganhosDoMes([pedido], "h4", novembro, config).liquido, 161.5);
  assert.equal(pedidos.ganhosDoMes([pedido], "h4", dezembro, config).total, 0);
});

test("A10: relato de falta antes do horário oferece ajuda, e depois gera um único protocolo", () => {
  const c = new Conversa();
  const montado = cenarios.montar("cancelamento", { config, agoraReal: c.agora });
  c.sessao = montado.sessao;
  c.agora = montado.relogio;
  const entrada = { tipo: "texto", conversa: "cliente", texto: "Ela não chegou. Alguém consegue falar com ela?" };
  c.executar(entrada);
  assert.match(c.textos("cliente"), /amanhã.*Ainda não passou do horário/);
  assert.deepEqual(Object.values(c.sessao.ocorrencias || {}), []);
  const pedido = c.sessao.pedidos.find((item) => item.estado === "reserved");
  c.agora = pedido.vaga.inicio + clock.MINUTO;
  c.executar(entrada);
  assert.match(c.textos("cliente"), /protocolo ZT-/);
  c.executar(entrada);
  assert.equal(Object.values(c.sessao.ocorrencias).length, 1);
  assert.equal(c.pedido(pedido.id).estado, "reserved");
});

test("A02: recusa de remarcação libera só a nova vaga e mantém a reserva anterior", () => {
  const c = new Conversa();
  const pedido = ateOEnvio(c);
  c.tocar("Aceitar", "profissional");
  c.tocar("Seguir com a reserva", "cliente");
  c.pagarSinal();
  const original = c.pedido(pedido.id).vaga;
  c.executar({ tipo: "texto", conversa: "cliente", texto: "Na verdade prefiro sexta de manhã" });
  c.tocar("Sim, mudar", "cliente");
  const pendente = c.pedido(pedido.id);
  assert.equal(pendente.estado, "pending");
  assert.notEqual(pendente.vaga.inicio, original.inicio);
  const pedidos = require("../public/js/pedidos.js");
  const armazenamento = require("../public/js/armazenamento.js");
  const guardado = armazenamento.limparPedido(pedidos.paraArmazenar(pendente));
  const restauravel = pedidos.deArmazenamento(guardado);
  assert.equal(restauravel.reservaAnterior.vaga.inicio, original.inicio);
  const ocupadas = pedidos.ocupadas([restauravel]).map((vaga) => vaga.inicio);
  assert.ok(ocupadas.includes(original.inicio) && ocupadas.includes(pendente.vaga.inicio));
  c.tocar("Recusar", "profissional");
  const restaurado = c.pedido(pedido.id);
  assert.equal(restaurado.estado, "reserved");
  assert.equal(restaurado.vaga.inicio, original.inicio);
  assert.match(c.textos("cliente"), /horário anterior continua confirmado/);
  assert.equal(c.sessao.eventos.filter(e => e.pedidoId === pedido.id && e.tipo === "reserva").length, 1);
});

test("uma visita de diagnóstico conserva rubricas e centavos na revisão, recarga e fechamento", () => {
  const c = new Conversa();
  const pedido = ateOEnvio(c);
  c.executar({ tipo: "texto", conversa: "cliente", texto: "Visita de diagnóstico por 155,50 e deslocamento 12,80" });
  assert.match(c.textos("cliente"), /155,50.*diagnóstico.*12,80/);
  c.tocar("Enviar proposta", "cliente");
  c.tocar("Aceitar R$ 155,50", "profissional");
  c.tocar("Seguir com a reserva", "cliente");
  c.pagarSinal();
  const reservado = c.pedido(pedido.id);
  assert.equal(reservado.estimativa, 155.5);
  const revisao = c.sessao.propostas[reservado.acordoId];
  assert.equal(revisao.termos.itens.deslocamento, 1280);
  const { projecao, sessaoDeDados } = require("../public/js/store.js");
  const { limpar, VERSAO } = require("../public/js/armazenamento.js");
  c.sessao = sessaoDeDados(limpar({ ...projecao(c.sessao), versao: VERSAO }));
  c.agora = reservado.vaga.fim;
  c.executar({ tipo: "demo", acao: "avancar_servico", pedidoId: reservado.id });
  c.tocar("Concluí", "profissional");
  c.tocar("Manter R$ 155,50", "profissional");
  c.tocar("Enviar composição", "profissional");
  c.tocar("Está certo", "cliente");
  assert.equal(Object.values(c.sessao.financeiro.fechamentos)[0].composicao.total, 16830);
  const [sinal, saldo] = Object.values(c.sessao.financeiro.cobrancas);
  assert.equal(sinal.valor, 3366);
  assert.equal(saldo.valor, 13464);
  assert.equal(c.sessao.financeiro.obrigacoes[saldo.obrigacaoId].valor, 13464);
});

test("fechamento sem resposta: a Operação envia um único lembrete e o valor continua pendente", () => {
  const c = new Conversa();
  const pedido = c.ateOServico();
  c.tocar("Concluí", "profissional");
  c.tocar("Manter R$ 190", "profissional");
  c.tocar("Só mão de obra", "profissional");
  c.agora += 16 * clock.MINUTO;
  const linha = dialog.estadoOperacao(c.sessao, c.agora).semResposta.find((p) => p.pedidoId === pedido.id);
  c.executar({ tipo: "sistema", acao: "perspectiva", perspectiva: "operacao" });
  const comando = { tipo: "operacao", acao: "avisar_sem_resposta", pedidoId: pedido.id, fechamentoId: linha.fechamentoId };
  assert.equal(c.executar(comando).fluxo.ok, true);
  assert.equal(c.executar(comando).fluxo.ok, false);
  assert.equal(c.pedido(pedido.id).estado, "reserved");
  assert.deepEqual(c.sessao.financeiro.cobrancas, {});
});

test("A10: contestação, decisão motivada e reabertura conservam nota e protocolo", () => {
  const c = new Conversa();
  const pedido = c.ateOServico();
  c.tocar("Concluí", "profissional");
  c.tocar("Manter R$ 190", "profissional");
  c.tocar("Só mão de obra", "profissional");
  c.tocar("Está certo", "cliente");
  const cobranca = Object.values(c.sessao.financeiro.cobrancas)[0];
  c.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: cobranca.id });
  c.atenderProvedor();
  c.tocar("5 Excelente", "cliente");
  c.executar({ tipo: "sistema", acao: "perfil", perfil: "lia" });
  c.executar({ tipo: "texto", conversa: "profissional", texto: "quero contestar a avaliação" });
  c.tocar(`Pedido ${pedido.id} · 5/5`, "profissional");
  const caso = Object.values(c.sessao.ocorrencias)[0];
  assert.equal(caso.motivo, "contestacao_avaliacao");
  assert.equal(Object.values(c.sessao.avaliacoes)[0].situacao, "em_moderacao");
  c.executar({ tipo: "sistema", acao: "perspectiva", perspectiva: "operacao" });
  c.executar({ tipo: "operacao", acao: "decidir", ocorrenciaId: caso.id, decisao: "nota_confirmada" });
  assert.equal(Object.values(c.sessao.avaliacoes)[0].situacao, "publicada");
  c.executar({ tipo: "sistema", acao: "perspectiva", perspectiva: "cliente" });
  c.executar({ tipo: "texto", conversa: "cliente", texto: "meu protocolo" });
  c.tocar(caso.protocolo, "cliente");
  assert.equal(c.sessao.ocorrencias[caso.id].status, "aberta");
  assert.equal(c.sessao.ocorrencias[caso.id].protocolo, caso.protocolo);
  c.executar({ tipo: "sistema", acao: "perspectiva", perspectiva: "operacao" });
  c.executar({ tipo: "operacao", acao: "decidir", ocorrenciaId: caso.id, decisao: "nota_pedido_incorreto" });
  const nota = Object.values(c.sessao.avaliacoes)[0];
  assert.equal(nota.situacao, "removida");
  assert.equal(nota.moderacao.at(-1).fundamento, "nota_pedido_incorreto");
  assert.equal(c.sessao.financeiro.cobrancas[cobranca.id].estado, "liquidada");
});
