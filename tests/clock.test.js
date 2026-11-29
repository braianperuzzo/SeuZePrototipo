"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const clock = require("../public/js/clock.js");

const em = (texto) => clock.interpretarRelogio(texto);

test("formata hora em 24 h e datas em português", () => {
  assert.equal(clock.hora(em("2026-12-02T09:05")), "09:05");
  assert.equal(clock.hora(em("2026-12-02T21:30")), "21:30");
  assert.equal(clock.chaveDia(em("2026-12-02T23:59")), "2026-12-02");
  assert.equal(clock.dataCompleta(em("2026-11-28T10:00")), "28 de novembro de 2026");
  assert.equal(clock.rotuloRelogio(em("2026-12-02T10:00")), "qua 02/12 10:00");
});

test("separadores: Hoje, Ontem, dia da semana até 6 dias e depois data completa", () => {
  const agora = em("2026-12-02T10:00");
  assert.equal(clock.separador(em("2026-12-02T08:00"), agora), "Hoje");
  assert.equal(clock.separador(em("2026-12-01T23:50"), agora), "Ontem");
  assert.equal(clock.separador(em("2026-11-30T10:00"), agora), "Segunda-feira");
  assert.equal(clock.separador(em("2026-11-26T10:00"), agora), "Quinta-feira");
  assert.equal(clock.separador(em("2026-11-25T10:00"), agora), "25 de novembro de 2026");
});

test("rótulos de dia relativos ao relógio", () => {
  const agora = em("2026-12-02T10:00");
  assert.equal(clock.descreverDia("2026-12-02", agora), "hoje");
  assert.equal(clock.descreverDia("2026-12-03", agora), "amanhã");
  assert.equal(clock.descreverDia("2026-12-04", agora), "sexta, 04/12");
  assert.equal(clock.rotuloDia("2026-12-04", agora), "Sex, 04/12");
  assert.equal(clock.rotuloDia("2026-12-03", agora), "Amanhã");
});

test("?relogio= válido fixa o ponto de partida; inválido é ignorado", () => {
  assert.equal(clock.lerParametroUrl("?relogio=2026-12-02T10:00"), em("2026-12-02T10:00"));
  assert.equal(clock.lerParametroUrl("?x=1&relogio=2026-12-02T10%3A00"), em("2026-12-02T10:00"));
  for (const invalido of ["?relogio=2026-13-02T10:00", "?relogio=2026-02-30T10:00", "?relogio=amanha", "?relogio=2026-12-02 10:00", "?relogio=2026-12-02T25:00", ""]) {
    assert.equal(clock.lerParametroUrl(invalido), null, invalido);
  }
});

test("modo real acompanha a fonte; modo URL avança em tempo real a partir do ponto", () => {
  let real = em("2026-11-28T15:00");
  const relogio = clock.criarRelogio(() => real);
  assert.equal(relogio.modo(), "real");
  assert.equal(relogio.agoraMs(), real);
  assert.equal(relogio.simulado(), false);

  assert.equal(relogio.configurarUrl("?relogio=2026-12-02T10:00"), true);
  assert.equal(relogio.modo(), "url");
  assert.equal(relogio.agoraMs(), em("2026-12-02T10:00"));
  real += 5 * clock.MINUTO;
  assert.equal(clock.hora(relogio.agoraMs()), "10:05");
  assert.equal(relogio.simulado(), true);
});

test("parâmetro inválido usa o modo real", () => {
  const real = em("2026-11-28T15:00");
  const relogio = clock.criarRelogio(() => real);
  assert.equal(relogio.configurarUrl("?relogio=ontem"), false);
  assert.equal(relogio.modo(), "real");
  assert.equal(relogio.agoraMs(), real);
});

test("cenário fixa o relógio até Reiniciar, que volta ao modo da URL", () => {
  let real = em("2026-11-28T15:00");
  const relogio = clock.criarRelogio(() => real);
  relogio.configurarUrl("");
  relogio.definirCenario(em("2026-12-06T10:00"));
  assert.equal(relogio.modo(), "cenario");
  real += clock.MINUTO;
  assert.equal(clock.hora(relogio.agoraMs()), "10:01");
  relogio.reiniciar();
  assert.equal(relogio.modo(), "real");
  assert.equal(relogio.agoraMs(), real);

  relogio.configurarUrl("?relogio=2026-12-02T10:00");
  relogio.definirCenario(em("2026-12-06T10:00"));
  relogio.reiniciar();
  assert.equal(relogio.modo(), "url");
  assert.equal(relogio.agoraMs(), em("2026-12-02T10:00"));
});

test("deslocamento avança o relógio em qualquer modo e some no Reiniciar", () => {
  const real = em("2026-12-02T10:00");
  const relogio = clock.criarRelogio(() => real);
  relogio.avancarPara(em("2026-12-03T16:00"));
  assert.equal(relogio.agoraMs(), em("2026-12-03T16:00"));
  assert.equal(relogio.simulado(), true);
  relogio.avancarPara(em("2026-12-01T10:00"));
  assert.equal(relogio.agoraMs(), em("2026-12-03T16:00"), "não volta no tempo");
  relogio.reiniciar();
  assert.equal(relogio.agoraMs(), real);
  relogio.definirCenario(em("2026-12-02T10:00"));
  relogio.avancarPara(em("2026-12-02T15:30"));
  assert.equal(clock.hora(relogio.agoraMs()), "15:30");
});

test("virada de dia muda o separador da mensagem anterior para Ontem", () => {
  let real = em("2026-12-01T23:59");
  const relogio = clock.criarRelogio(() => real);
  const mensagem = relogio.agoraMs();
  assert.equal(clock.separador(mensagem, relogio.agoraMs()), "Hoje");
  real += 2 * clock.MINUTO;
  assert.equal(clock.chaveDia(relogio.agoraMs()), "2026-12-02");
  assert.equal(clock.separador(mensagem, relogio.agoraMs()), "Ontem");
  assert.equal(clock.somarDias("2026-12-31", 1), "2027-01-01");
});

// v4: com ?relogio= na URL e um cenário carregado, recarregar continua no instante do cenário (nunca volta no tempo).
test("relógio de cenário continua depois de recarregar, mesmo com ?relogio= na URL", () => {
  let real = 1000;
  const primeiro = clock.criarRelogio(() => real);
  primeiro.configurarUrl("?relogio=2026-12-02T10:00");
  primeiro.definirCenario(em("2026-12-02T16:00"));
  real += 5 * 60 * 1000;
  const guardado = primeiro.estado();
  const segundo = clock.criarRelogio(() => real);
  segundo.configurarUrl("?relogio=2026-12-02T10:00");
  segundo.restaurar(guardado);
  assert.equal(segundo.modo(), "cenario");
  assert.equal(segundo.agoraMs(), em("2026-12-02T16:05"));
  const outro = clock.criarRelogio(() => real);
  outro.configurarUrl("?relogio=2026-12-03T09:00");
  outro.restaurar({ modo: "url", origem: String(em("2026-12-02T10:00")), agoraMs: em("2026-12-02T11:00"), deslocamentoMs: 0 });
  assert.equal(outro.agoraMs(), em("2026-12-03T09:00"), "outra origem na URL começa do ponto novo");
});
