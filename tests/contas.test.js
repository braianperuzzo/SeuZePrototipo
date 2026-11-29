"use strict";

/*
 * Contas, sessão, PIN e guarda único (seções 6.4, 6.5 e 13.1).
 */
const assert = require("node:assert/strict");
const test = require("node:test");
const config = require("../public/js/config.js");
const clock = require("../public/js/clock.js");
const contas = require("../public/js/contas.js");
const contasDemo = require("../public/js/data/contas-demo.js");

const agora = clock.interpretarRelogio("2026-12-02T10:00");
const HORA = 3600 * 1000;
// v4: o cliente novo passou a ser o Bruno; o nome digitado não entra na conta (N1 com o ajuste do responsável).
const ANA = contasDemo.contaIdDe("bruno");
const LIA = contasDemo.contaIdDe("lia");

function cliente(criadaEm = agora) {
  return contas.cadastrarCliente({}, "bruno", { regiao: "centro", lembrar: false, digitou: true }, criadaEm, "4721");
}

test("cadastro cria conta e sessão; repetido atualiza a mesma conta, sem duplicar; o nome guardado é o do perfil", () => {
  const um = cliente();
  assert.deepEqual(Object.keys(um), [ANA]);
  assert.equal(contas.estadoSessao(um[ANA], agora, config), "ativa");
  assert.equal(um[ANA].nome, "Bruno Lima");
  assert.equal(um[ANA].dadosDigitados, true);
  const dois = contas.cadastrarCliente(um, "bruno", { nome: "Nome Digitado", regiao: "sul" }, agora + HORA, "9999");
  assert.deepEqual(Object.keys(dois), [ANA]);
  assert.equal(dois[ANA].nome, "Bruno Lima", "o nome digitado nunca vai para a conta");
  assert.equal(dois[ANA].regiao, "sul");
  assert.equal(dois[ANA].pinDemonstracao, "4721", "PIN atribuído no primeiro cadastro continua");
});

test("sessão: antes, exatamente em e depois de 24 h; relógio voltando não renova", () => {
  const conta = cliente()[ANA];
  assert.equal(contas.estadoSessao(conta, agora + 24 * HORA - 1, config), "ativa");
  assert.equal(contas.estadoSessao(conta, agora + 24 * HORA, config), "expirada");
  assert.equal(contas.estadoSessao(conta, agora + 30 * HORA, config), "expirada");
  assert.equal(contas.estadoSessao(conta, agora - HORA, config), "expirada", "sessão com data futura não vale");
  assert.equal(contas.estadoSessao(null, agora, config), "sem_conta");
});

test("encerrar e expirar pelo painel Demo", () => {
  let mapa = cliente();
  mapa = contas.encerrarSessao(mapa, ANA);
  assert.equal(contas.estadoSessao(mapa[ANA], agora, config), "encerrada");
  mapa = contas.expirarSessao(cliente(), ANA, agora, config);
  assert.equal(contas.estadoSessao(mapa[ANA], agora, config), "expirada");
});

test("PIN certo, errado, terceiro erro, bloqueio e fim do bloqueio", () => {
  let mapa = contas.expirarSessao(cliente(), ANA, agora, config);
  let r = contas.conferirPin(mapa, ANA, "0000", agora, config);
  assert.deepEqual([r.ok, r.motivo, r.restam], [false, "incorreto", 2]);
  r = contas.conferirPin(r.contas, ANA, "1111", agora, config);
  assert.equal(r.restam, 1);
  r = contas.conferirPin(r.contas, ANA, "2222", agora, config);
  assert.deepEqual([r.ok, r.motivo], [false, "bloqueada"]);
  assert.equal(r.liberaEm, agora + 15 * 60 * 1000);
  mapa = r.contas;
  assert.equal(contas.estadoSessao(mapa[ANA], agora, config), "bloqueada");
  assert.equal(contas.conferirPin(mapa, ANA, "4721", agora + 60 * 1000, config).motivo, "bloqueada", "nem o PIN certo entra durante o bloqueio");
  const depois = contas.conferirPin(mapa, ANA, "4721", agora + 15 * 60 * 1000, config);
  assert.equal(depois.ok, true);
  assert.equal(contas.estadoSessao(depois.contas[ANA], agora + 15 * 60 * 1000, config), "ativa");
  const desbloqueado = contas.desbloquear(mapa, ANA);
  assert.equal(contas.conferirPin(desbloqueado, ANA, "4721", agora, config).ok, true);
});

test("PIN atribuído tem 4 dígitos e nunca é trivial", () => {
  let semente = 0;
  const aleatorio = () => ((semente = (semente * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 300; i += 1) {
    const pin = contas.gerarPin(aleatorio, ["2580", "1357"]);
    assert.match(pin, /^\d{4}$/);
    assert.equal(contas.pinTrivial(pin), false, pin);
  }
  for (const pin of ["0000", "1234", "4321", "1212", "9999"]) assert.equal(contas.pinTrivial(pin), true, pin);
});

test("profissional cadastrado fica em análise; só a aprovação marca identidade verificada", () => {
  let mapa = contas.cadastrarProfissional({}, "carlos", { nome: "Carlos Mendes", areas: ["eletricidade"], regioes: ["centro"], dias: [1, 2], periodos: ["manha"], valorBase: 180 }, agora, "4721");
  const id = contasDemo.contaIdDe("carlos");
  assert.equal(mapa[id].profissional.situacao, "em_analise");
  assert.equal(mapa[id].profissional.identidadeVerificada, false);
  mapa = contas.aprovarProfissional(mapa, id);
  assert.equal(mapa[id].profissional.situacao, "aprovado");
  assert.equal(mapa[id].profissional.identidadeVerificada, true);
});

// Matriz operação x estado (13.1).
function estados(tipo) {
  const perfil = tipo === "cliente" ? "bruno" : "lia";
  const id = contasDemo.contaIdDe(perfil);
  const ativa = tipo === "cliente" ? cliente() : { [id]: contas.contaDeFabrica("lia", agora) };
  return {
    sem_conta: {},
    ativa,
    expirada: contas.expirarSessao(ativa, id, agora, config),
    encerrada: contas.encerrarSessao(ativa, id),
    bloqueada: { [id]: { ...contas.expirarSessao(ativa, id, agora, config)[id], bloqueadaAte: agora + 10 * 60 * 1000 } },
  };
}

test("guarda: operações livres nunca pedem autenticação, em qualquer estado", () => {
  for (const tipo of ["cliente", "profissional"]) {
    const id = tipo === "cliente" ? ANA : LIA;
    for (const [nomeEstado, mapa] of Object.entries(estados(tipo))) {
      for (const operacao of contas.OPERACOES.livres) {
        assert.deepEqual(contas.exigirSessao({ contas: mapa }, id, operacao, agora, { config }), { ok: true }, `${tipo} ${nomeEstado} ${operacao}`);
      }
    }
  }
});

test("guarda: operações protegidas exigem sessão ativa, para cliente e profissional", () => {
  for (const tipo of ["cliente", "profissional"]) {
    const id = tipo === "cliente" ? ANA : LIA;
    for (const [nomeEstado, mapa] of Object.entries(estados(tipo))) {
      for (const operacao of contas.OPERACOES[tipo]) {
        const resultado = contas.exigirSessao({ contas: mapa }, id, operacao, agora, { config });
        if (nomeEstado === "ativa") assert.deepEqual(resultado, { ok: true }, `${tipo} ${operacao}`);
        else assert.deepEqual(resultado, { ok: false, motivo: nomeEstado }, `${tipo} ${nomeEstado} ${operacao}`);
      }
    }
  }
});

test("guarda: confere também se a conta é parte do pedido e o tipo da operação", () => {
  const mapa = { ...cliente(), [LIA]: contas.contaDeFabrica("lia", agora) };
  const deAna = { id: "P1", clienteId: ANA, profissionalId: "h4" };
  const deOutro = { id: "P2", clienteId: "conta-0002", profissionalId: "h2" };
  assert.equal(contas.exigirSessao({ contas: mapa }, ANA, "confirmar", agora, { pedido: deAna }).ok, true);
  assert.deepEqual(contas.exigirSessao({ contas: mapa }, ANA, "confirmar", agora, { pedido: deOutro }), { ok: false, motivo: "sem_permissao" });
  assert.equal(contas.exigirSessao({ contas: mapa }, LIA, "aceitar", agora, { pedido: deAna }).ok, true);
  assert.deepEqual(contas.exigirSessao({ contas: mapa }, LIA, "aceitar", agora, { pedido: deOutro }), { ok: false, motivo: "sem_permissao" });
  assert.deepEqual(contas.exigirSessao({ contas: mapa }, ANA, "aceitar", agora, {}), { ok: false, motivo: "sem_permissao" }, "cliente não faz operação de profissional");
  assert.deepEqual(contas.exigirSessao({ contas: mapa }, ANA, "inventada", agora, {}), { ok: false, motivo: "operacao_desconhecida" });
});
