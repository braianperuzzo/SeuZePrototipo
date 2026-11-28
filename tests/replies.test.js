"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const replies = require("../public/js/replies.js");

test("normaliza maiúsculas, acentos, variações de espaço e pontuação", () => {
  assert.equal(replies.normalize("  É hoje... À TARDE!  "), "e hoje a tarde");
  assert.equal(replies.normalize("Vila-Nova"), "vila nova");
});

test("reconhece profissões e categorias sem tratar o nome da categoria como descrição", () => {
  assert.deepEqual(replies.serviceIntent("Preciso de um ENCANADOR"), {
    category: "Hidráulica", hasDescription: false,
  });
  assert.deepEqual(replies.serviceIntent("Vocês têm eletricista?"), {
    category: "Eletricidade", hasDescription: false,
  });
  assert.deepEqual(replies.serviceIntent("Preciso de um faz-tudo."), {
    category: "Pequenos reparos", hasDescription: false,
  });
  assert.deepEqual(replies.serviceIntent("A torneira"), {
    category: "Hidráulica", hasDescription: false,
  });
});

test("interpreta necessidades comuns dos três tipos de serviço", () => {
  for (const [message, category] of [
    ["Minha torneira está vazando", "Hidráulica"],
    ["Meu ralo está entupido", "Hidráulica"],
    ["Troca de luminária", "Eletricidade"],
    ["Minha lâmpada fica piscando", "Eletricidade"],
    ["Instalação de prateleira", "Pequenos reparos"],
    ["A dobradiça quebrou", "Pequenos reparos"],
  ]) {
    assert.deepEqual(replies.serviceIntent(message), { category, hasDescription: true });
  }
});

test("deixa a categoria em aberto quando faltam pistas ou há opções conflitantes", () => {
  assert.equal(replies.serviceIntent("Bom dia, preciso de ajuda"), null);
  assert.equal(replies.serviceIntent("Talvez seja um encanador ou eletricista"), null);
});

test("interpreta dia e período juntos ou separados, sem depender da data real", () => {
  assert.deepEqual(replies.availability("Hoje à tarde"), { day: "Hoje", period: "Tarde" });
  assert.deepEqual(replies.availability("AMANHÃ bem cedinho"), { day: "Amanhã", period: "Manhã" });
  assert.deepEqual(replies.availability("amanha cedo"), { day: "Amanhã", period: "Manhã" });
  assert.deepEqual(replies.availability("Pela manhã"), { period: "Manhã" });
  assert.deepEqual(replies.availability("depois do almoço"), { period: "Tarde" });
  assert.deepEqual(replies.availability("Boa tarde, amanhã de manhã"), { day: "Amanhã", period: "Manhã" });
});

test("uma saudação, um dia em disputa ou um período em disputa não se tornam escolhas", () => {
  assert.deepEqual(replies.availability("Boa tarde!"), {});
  assert.deepEqual(replies.availability("hoje ou amanhã à tarde"), { period: "Tarde" });
  assert.deepEqual(replies.availability("amanhã, de manhã ou de tarde"), { day: "Amanhã" });
  assert.deepEqual(replies.availability("sexta-feira à noite"), {});
});

test("saudações e pedidos de ajuda iniciam a conversa", () => {
  for (const message of ["Oi!", "OLÁ", "Bom dia", "Boa tarde!", "Preciso de ajuda", "Pode me ajudar?"]) {
    assert.equal(replies.commonIntent(message), "greeting");
  }
  assert.equal(replies.commonIntent("asdfgh"), null);
});

test("distingue cancelar, pedir atendimento humano e continuar sem foto", () => {
  for (const message of ["Quero cancelar", "Olá, gostaria de cancelar o meu pedido", "Cancele a reserva, por favor", "Desisto do serviço"]) {
    assert.equal(replies.commonIntent(message), "cancel");
  }
  for (const message of ["Quero falar com alguém", "Posso falar com a atendente?", "Preciso de atendimento humano"]) {
    assert.equal(replies.commonIntent(message), "human");
  }
  for (const message of ["Continuar sem foto", "Não tenho foto", "Não quero enviar imagem", "Prefiro não mandar"]) {
    assert.equal(replies.commonIntent(message), "skipPhoto");
  }
  assert.equal(replies.commonIntent("Não quero cancelar"), null);
  assert.equal(replies.commonIntent("Cancelar edição"), null);
  assert.equal(replies.commonIntent("Não quero falar com alguém"), null);
});
