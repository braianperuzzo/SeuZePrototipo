"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const model = require("../public/js/model.js");

const hydraulic = {
  category: "Hidráulica",
  description: "Torneira pingando",
  region: "Centro",
  day: "Hoje",
  period: "Tarde",
};

const electrical = {
  category: "Eletricidade",
  description: "Troca de luminária",
  region: "Vila Nova",
  day: "Amanhã",
  period: "Manhã",
};

const repairs = {
  category: "Pequenos reparos",
  description: "Instalação de prateleira",
  region: "Centro",
  day: "Amanhã",
  period: "Tarde",
};

function matchIds(order) {
  return model.findMatches(order).map((professional) => professional.id);
}

function requestLia(order = model.createOrder(hydraulic)) {
  return model.requestProfessional(model.selectProfessional(order, "H03"));
}

test("hidráulica no Centro à tarde retorna Joana, Rui e Lia por horário", () => {
  const order = model.createOrder(hydraulic);
  const matches = model.findMatches(order);
  assert.deepEqual(matches.map(({ name, time }) => [name, time]), [
    ["Joana Prado", "14h"],
    ["Rui Avelar", "15h"],
    ["Lia Nunes", "16h30"],
  ]);
  assert.equal(model.selectProfessional(order, "H00"), order);
  assert.equal(model.selectProfessional(order, "H04"), order);
});

test("a busca retorna duas opções de eletricidade e uma de pequenos reparos", () => {
  assert.deepEqual(matchIds(model.createOrder(electrical)), ["E01", "E02"]);
  assert.deepEqual(matchIds(model.createOrder(repairs)), ["R01"]);
});

test("corrigir apenas o dia recupera opções, mantendo os demais dados", () => {
  const order = model.createOrder({ ...electrical, day: "Hoje" });
  assert.deepEqual(matchIds(order), []);
  const updated = model.updateOrder(order, { day: "Amanhã" });
  assert.deepEqual(matchIds(updated), ["E01", "E02"]);
  assert.deepEqual(updated, { ...order, day: "Amanhã" });
  assert.deepEqual(matchIds(order), []);
});

test("dia, período, região e categoria são critérios independentes", () => {
  const order = model.createOrder(hydraulic);
  for (const change of [{ day: "Amanhã" }, { period: "Manhã" }, { region: "Vila Nova" }, { category: "Eletricidade" }]) {
    assert.deepEqual(matchIds(model.updateOrder(order, change)), []);
  }
});

test("a descrição é obrigatória, não aceita espaços em branco e respeita o limite", () => {
  const order = model.createOrder({ category: "Hidráulica" });
  assert.equal(model.updateOrder(order, { description: "    " }), order);
  assert.equal(model.updateOrder(order, { description: "x".repeat(161) }), order);
  assert.equal(model.updateOrder(order, { description: " " + "x".repeat(160) }), order);
  assert.equal(model.updateOrder(order, { description: "x".repeat(160) }).description.length, 160);
  assert.equal(model.updateOrder(order, { description: "  Torneira pingando  " }).description, "Torneira pingando");
  assert.equal(model.isOrderComplete(order), false);
  assert.deepEqual(matchIds(order), []);
});

test("o pedido compartilhado mantém os dados e funciona com ou sem foto de exemplo", () => {
  for (const photo of ["", "torneira"]) {
    const created = model.createOrder({ ...hydraulic, photo });
    const pending = requestLia(created);
    assert.deepEqual(pending, { ...created, status: "pending", professionalId: "H03" });
    assert.equal(pending.photo, photo);
    assert.equal(model.getProfessional(pending.professionalId).price, 190);
  }
  const withPhoto = model.createOrder({ ...hydraulic, photo: "torneira" });
  assert.equal(model.updateOrder(withPhoto, { photo: "https://example.org/photo" }), withPhoto);
  assert.equal(model.updateOrder(withPhoto, { category: "Eletricidade" }).photo, "");
});

test("a resposta simulada de Rui é uma recusa e Bento aparece após a recusa", () => {
  const order = model.createOrder(hydraulic);
  const pending = model.requestProfessional(model.selectProfessional(order, "H02"));
  const declined = model.simulateResponse(pending);
  assert.equal(declined.status, "declined");
  assert.equal(model.confirmReservation(declined), declined);
  assert.deepEqual(matchIds(declined), ["H01", "H03", "H04"]);
  const options = model.returnToOptions(declined);
  assert.deepEqual(options, { ...order, declinedIds: ["H02"] });
  assert.equal(model.selectProfessional(options, "H02"), options);
  const changed = model.updateOrder(options, { description: "Vazamento no sifão" });
  assert.deepEqual(matchIds(changed), ["H01", "H03", "H04"]);
  assert.equal(model.selectProfessional(changed, "H04").status, "selected");
});

test("a decisão manual tem prioridade sobre o comportamento automático", () => {
  const rui = model.requestProfessional(model.selectProfessional(model.createOrder(hydraulic), "H02"));
  assert.equal(model.respondToRequest(rui, true).status, "accepted");
  assert.equal(model.respondToRequest(requestLia(), false).status, "declined");
  assert.equal(model.simulateResponse(requestLia()).status, "accepted");
});

test("uma edição invalida seleção, solicitação e aceite anteriores", () => {
  const selected = model.selectProfessional(model.createOrder(hydraulic), "H03");
  const pending = model.requestProfessional(selected);
  const accepted = model.respondToRequest(pending, true);
  for (const order of [selected, pending, accepted]) {
    assert.equal(model.updateOrder(order, { period: "Tarde" }), order);
    const edited = model.updateOrder(order, { period: "Manhã" });
    assert.equal(edited.status, "draft");
    assert.equal(edited.professionalId, null);
    assert.equal(edited.description, hydraulic.description);
    assert.equal(model.confirmReservation(edited), edited);
    assert.equal(model.respondToRequest(edited, true), edited);
  }
});

test("o aceite exige confirmação do cliente antes da conclusão", () => {
  const pending = requestLia();
  assert.equal(model.confirmReservation(pending), pending);
  assert.equal(model.completeOrder(pending), pending);
  const accepted = model.respondToRequest(pending, true);
  assert.equal(accepted.status, "accepted");
  assert.equal(model.completeOrder(accepted), accepted);
  const reserved = model.confirmReservation(accepted);
  assert.equal(reserved.status, "reserved");
  assert.equal(model.updateOrder(reserved, { region: "Vila Nova" }), reserved);
  assert.equal(model.earnedCommission(reserved), 0);
  const completed = model.completeOrder(reserved);
  assert.equal(completed.status, "completed");
  assert.equal(model.cancelOrder(completed), completed);
  assert.equal(model.commission(190), 28.50);
  assert.equal(model.earnedCommission(completed), 28.50);
});

test("cancelar antes da conclusão não gera comissão e permite recomeçar com os dados preservados", () => {
  const pending = requestLia();
  const accepted = model.respondToRequest(pending, true);
  const reserved = model.confirmReservation(accepted);
  for (const order of [pending, accepted, reserved]) {
    const cancelled = model.cancelOrder(order);
    assert.equal(cancelled.status, "cancelled");
    assert.equal(model.earnedCommission(cancelled), 0);
    assert.equal(model.confirmReservation(cancelled), cancelled);
    assert.equal(model.completeOrder(cancelled), cancelled);
    assert.deepEqual(model.returnToOptions(cancelled), model.createOrder(hydraulic));
  }
});

test("ações repetidas não alteram o pedido nem registram recusas adicionais", () => {
  const pending = requestLia();
  assert.equal(model.requestProfessional(pending), pending);
  const declined = model.respondToRequest(pending, false);
  assert.equal(model.respondToRequest(declined, false), declined);
  assert.deepEqual(declined.declinedIds, ["H03"]);
  const accepted = model.respondToRequest(pending, true);
  assert.equal(model.respondToRequest(accepted, true), accepted);
  const reserved = model.confirmReservation(accepted);
  assert.equal(model.confirmReservation(reserved), reserved);
  const completed = model.completeOrder(reserved);
  assert.equal(model.completeOrder(completed), completed);
  const cancelled = model.cancelOrder(reserved);
  assert.equal(model.cancelOrder(cancelled), cancelled);
});

test("o cenário isolado de Lia é independente de outros pedidos e pode ser reiniciado", () => {
  const isolated = model.createProfessionalDemo();
  assert.deepEqual(isolated, requestLia());
  const declined = model.respondToRequest(isolated, false);
  assert.equal(declined.status, "declined");
  assert.deepEqual(model.createProfessionalDemo(), isolated);
  assert.deepEqual(model.createOrder().declinedIds, []);
  assert.equal(model.createOrder().professionalId, null);
});
