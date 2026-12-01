"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const config = require("../public/js/config.js");
const model = require("../public/js/model.js");

const vaga = { profissionalId: "h4", dia: "2026-12-03", hora: "14:00", inicio: 1, periodo: "tarde" };
const outraVaga = { profissionalId: "h4", dia: "2026-12-04", hora: "09:00", inicio: 2, periodo: "manha" };
const base = () => model.criarPedido("p1", { categoria: "hidraulica", problema: "Torneira pingando", tipo: "reparo", regiao: "centro", preferencia: { dia: "2026-12-03", periodo: "tarde" } });

function noEstado(estado) {
  let pedido = base();
  if (estado === "draft") return pedido;
  if (estado === "cancelled") return model.cancelar(pedido);
  pedido = model.escolher(pedido, "h4", vaga, 190);
  if (estado === "selected") return pedido;
  pedido = model.enviar(pedido);
  if (estado === "pending") return pedido;
  if (estado === "declined") return model.recusar(pedido);
  if (estado === "countered") return model.proporHorario(pedido, outraVaga);
  pedido = model.aceitar(pedido);
  if (estado === "accepted") return pedido;
  pedido = model.confirmar(pedido);
  if (estado === "reserved") return pedido;
  return model.concluir(pedido, 190);
}

test("pedido nasce em draft, versão 1 e imutável", () => {
  const pedido = base();
  assert.equal(pedido.estado, "draft");
  assert.equal(pedido.versao, 1);
  assert.ok(Object.isFrozen(pedido));
  assert.throws(() => { pedido.preferencia.dia = "x"; });
});

test("transições válidas", () => {
  const escolhido = noEstado("selected");
  assert.equal(escolhido.estado, "selected");
  assert.equal(escolhido.profissionalId, "h4");
  assert.equal(model.enviar(escolhido).estado, "pending");
  assert.equal(model.verOutras(escolhido).estado, "draft");
  const pendente = noEstado("pending");
  assert.equal(model.aceitar(pendente).estado, "accepted");
  assert.equal(model.recusar(pendente).estado, "declined");
  assert.deepEqual(model.recusar(pendente).recusas, ["h4"]);
  assert.equal(model.proporHorario(pendente, outraVaga).estado, "countered");
  const contraproposta = noEstado("countered");
  const reservadoPelaProposta = model.aceitarProposta(contraproposta);
  assert.equal(reservadoPelaProposta.estado, "reserved");
  assert.equal(reservadoPelaProposta.vaga, outraVaga);
  assert.equal(model.verOutras(contraproposta).estado, "draft");
  assert.equal(model.confirmar(noEstado("accepted")).estado, "reserved");
  const recusado = noEstado("declined");
  assert.equal(model.escolher(recusado, "h2", vaga, 175).estado, "selected");
  assert.equal(model.verOutras(recusado).estado, "draft");
  const concluido = model.concluir(noEstado("reserved"), 200);
  assert.equal(concluido.estado, "completed");
  assert.equal(concluido.valorFinal, 200);
  for (const estado of ["draft", "selected", "pending", "countered", "accepted", "declined", "reserved"]) {
    assert.equal(model.cancelar(noEstado(estado)).estado, "cancelled", estado);
  }
});

test("transições inválidas devolvem o mesmo pedido", () => {
  const casos = [
    ["draft", (p) => model.enviar(p)], ["draft", (p) => model.aceitar(p)], ["draft", (p) => model.confirmar(p)],
    ["selected", (p) => model.aceitar(p)], ["selected", (p) => model.confirmar(p)],
    ["pending", (p) => model.confirmar(p)], ["pending", (p) => model.escolher(p, "h2", vaga, 1)],
    ["accepted", (p) => model.aceitar(p)], ["accepted", (p) => model.concluir(p, 190)],
    ["countered", (p) => model.confirmar(p)], ["reserved", (p) => model.aceitar(p)],
    ["reserved", (p) => model.concluir(p, 20)], ["reserved", (p) => model.concluir(p, 2001)], ["reserved", (p) => model.concluir(p, 180.005)],
    ["completed", (p) => model.cancelar(p)], ["cancelled", (p) => model.cancelar(p)], ["cancelled", (p) => model.escolher(p, "h2", vaga, 1)],
    ["completed", (p) => model.avaliar(p, 6)], ["draft", (p) => model.avaliar(p, 5)],
  ];
  for (const [estado, acao] of casos) {
    const pedido = noEstado(estado);
    assert.equal(acao(pedido), pedido, `${estado}: ${acao}`);
  }
});

test("avaliação e problema relatado só depois da conclusão", () => {
  const concluido = noEstado("completed");
  assert.equal(model.avaliar(concluido, 5).avaliacao, 5);
  const avaliado = model.avaliar(concluido, 4);
  assert.equal(model.avaliar(avaliado, 1), avaliado);
  // v3: o relato vai para a equipe; o pedido guarda só que houve relato (sem texto livre).
  assert.equal(model.relatarProblema(concluido).problemaRelatado, true);
  assert.equal(model.relatarProblema(noEstado("reserved")).problemaRelatado, false);
});

const materiais = {
  categoria: { categoria: "eletricidade" },
  problemaId: { problemaId: "entupimento" },
  tipo: { tipo: "instalacao" },
  regiao: { regiao: "sul" },
  dia: { preferencia: { dia: "2026-12-04" } },
  periodo: { preferencia: { periodo: "manha" } },
  horario: { preferencia: { horario: "16:00" } },
  urgencia: { urgencia: "urgente" },
};
const esperado = {
  draft: { efeito: "atualizado", estado: "draft" },
  selected: { efeito: "desfez_escolha", estado: "draft" },
  pending: { efeito: "invalidou", estado: "draft" },
  countered: { efeito: "invalidou", estado: "draft" },
  accepted: { efeito: "invalidou", estado: "draft" },
  reserved: { efeito: "requer_confirmacao", estado: "reserved" },
  completed: { efeito: "bloqueado", estado: "completed" },
  cancelled: { efeito: "bloqueado", estado: "cancelled" },
};

for (const [campo, patch] of Object.entries(materiais)) {
  test(`invalidação por ${campo} em cada estado (5.5)`, () => {
    for (const [estado, resultado] of Object.entries(esperado)) {
      const pedido = noEstado(estado);
      const alteracao = model.alterar(pedido, patch);
      assert.equal(alteracao.efeito, resultado.efeito, `${campo} em ${estado}`);
      assert.equal(alteracao.pedido.estado, resultado.estado, `${campo} em ${estado}`);
      const mudou = ["atualizado", "desfez_escolha", "invalidou"].includes(resultado.efeito);
      assert.equal(alteracao.pedido.versao, pedido.versao + (mudou ? 1 : 0), `versão de ${campo} em ${estado}`);
      if (mudou) assert.equal(alteracao.pedido.profissionalId, null);
      if (resultado.efeito === "invalidou") assert.equal(alteracao.pedido.profissionalAnterior, "h4");
      if (!mudou) assert.equal(alteracao.pedido, pedido);
    }
  });
}

test("alteração não material não invalida nem muda a versão", () => {
  for (const estado of ["draft", "selected", "pending", "accepted", "reserved"]) {
    const pedido = noEstado(estado);
    // v3: fotos é a quantidade; o problema é descrito por códigos em detalhes.
    const foto = model.alterar(pedido, { fotos: 1 });
    assert.equal(foto.efeito, "nao_material");
    assert.equal(foto.pedido.estado, estado);
    assert.equal(foto.pedido.versao, pedido.versao);
    assert.equal(foto.pedido.fotos, 1);
    const detalhe = model.alterar(pedido, { detalhes: ["lugar:cozinha"] });
    assert.equal(detalhe.efeito, "nao_material");
    assert.equal(detalhe.pedido.versao, pedido.versao);
  }
  assert.equal(model.alterar(base(), { regiao: "centro" }).efeito, "sem_mudanca");
});

test("reservado: remarcação só de horário com o mesmo profissional, senão nova busca", () => {
  const reservado = noEstado("reserved");
  const remarcado = model.alterarReservado(reservado, { preferencia: { dia: "2026-12-04", periodo: "manha" } }, outraVaga);
  assert.equal(remarcado.efeito, "remarcacao");
  assert.equal(remarcado.pedido.estado, "pending");
  assert.equal(remarcado.pedido.versao, reservado.versao + 1);
  assert.equal(remarcado.pedido.vaga, outraVaga);
  assert.equal(remarcado.pedido.profissionalId, "h4");
  assert.equal(remarcado.pedido.remarcacao, true);
  assert.equal(model.confirmar(model.aceitar(remarcado.pedido)).estado, "reserved", "remarcação exige novo aceite e nova confirmação");

  const semVaga = model.alterarReservado(reservado, { preferencia: { dia: "2026-12-04" } }, null);
  assert.equal(semVaga.efeito, "nova_busca");
  assert.equal(semVaga.pedido.estado, "draft");
  const regiao = model.alterarReservado(reservado, { regiao: "sul" }, outraVaga);
  assert.equal(regiao.efeito, "nova_busca");
  assert.equal(regiao.pedido.profissionalId, null);
});

test("troca de profissional incrementa a versão quando a solicitação já foi enviada", () => {
  const pendente = noEstado("pending");
  const trocado = model.trocarProfissional(pendente);
  assert.equal(trocado.estado, "draft");
  assert.equal(trocado.versao, pendente.versao + 1);
  assert.equal(model.trocarProfissional(noEstado("selected")).versao, 1);
  const reservado = noEstado("reserved");
  assert.equal(model.trocarProfissional(reservado), reservado);
  assert.equal(model.trocarProfissional(reservado, true).estado, "draft");
});

test("valores: estimativa, valor final, comissão e líquido", () => {
  const comValor = (estimativa, valorFinal = null) => model.calcularValores({ estimativa, valorFinal }, config);
  assert.deepEqual(comValor(190, 190), { estimativa: 190, valorFinal: 190, comissao: 28.5, liquido: 161.5 });
  assert.deepEqual(comValor(180, 180), { estimativa: 180, valorFinal: 180, comissao: 27, liquido: 153 });
  assert.deepEqual(comValor(180, 200), { estimativa: 180, valorFinal: 200, comissao: 30, liquido: 170 });
  assert.deepEqual(comValor(180), { estimativa: 180, valorFinal: null, comissao: 27, liquido: 153 });
  assert.equal(comValor(1, 333).comissao, 49.95);
  assert.equal(comValor(1, 333).liquido, 283.05);
  assert.equal(comValor(1, 51).comissao, 7.65);
  assert.equal(comValor(1, 77).comissao, 11.55);
  assert.equal(model.calcularValores({ estimativa: 190, valorFinal: 190 }, { ...config, COMISSAO: 0.1 }).comissao, 19);
});

test("formatador único de moeda pt-BR", () => {
  assert.equal(model.formatarMoeda(180), "R$ 180");
  assert.equal(model.formatarMoeda(180, true), "R$ 180,00");
  assert.equal(model.formatarMoeda(28.5), "R$ 28,50");
  assert.equal(model.formatarMoeda(1500, true), "R$ 1.500,00");
  assert.equal(model.formatarMoeda(39.9), "R$ 39,90");
});
