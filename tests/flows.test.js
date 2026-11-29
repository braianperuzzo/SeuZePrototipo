"use strict";

/*
 * Motor de Flows (seções 6.1, 6.2 e 13.1): limites do nível A, navegação,
 * validação, pré-preenchimento, OptIns desmarcados e nenhum texto livre.
 */
const assert = require("node:assert/strict");
const test = require("node:test");
const flows = require("../public/js/flows.js");
const definicoes = require("../public/js/data/flows.js");

test("todos os Flows respeitam os limites do nível A", () => {
  assert.deepEqual(flows.errosDeTodas(), []);
});

test("um Flow inválido de teste falha no validador", () => {
  const invalido = {
    id: "teste", telas: [{
      id: "a", titulo: "A",
      componentes: [
        { tipo: "TextInput", entrada: "text", nome: "x", rotulo: "Um rótulo bem comprido demais" },
        { tipo: "TextArea", nome: "y" },
        { tipo: "OptIn", nome: "o", rotulo: "x".repeat(121), marcado: true },
        { tipo: "EmbeddedLink", rotulo: "Um link com texto longo demais", destino: "nenhuma" },
        { tipo: "Dropdown", nome: "d", opcoes: Array.from({ length: 11 }, (_, i) => ({ id: String(i), titulo: String(i) })) },
      ],
      rodape: { rotulo: "Um rodapé com mais de trinta e cinco letras", acao: { tipo: "navigate", tela: "inexistente" } },
    }],
  };
  const erros = flows.errosDaDefinicao(invalido).join("\n");
  for (const trecho of ["TextInput text", "TextArea", "rótulo de TextInput", "OptIn com mais de 120", "marcado por padrão", "EmbeddedLink com mais de 25", "tela inexistente", "Footer com mais de 35", "mais de 10 opções"]) {
    assert.match(erros, new RegExp(trecho), trecho);
  }
});

test("nenhum Flow aceita texto livre e todo OptIn começa desmarcado", () => {
  for (const definicao of definicoes.lista) {
    for (const tela of definicao.telas) {
      for (const componente of tela.componentes) {
        assert.notEqual(componente.tipo, "TextArea");
        if (componente.tipo === "TextInput") assert.ok(["number", "passcode"].includes(componente.entrada), `${definicao.id}: ${componente.nome}`);
        if (componente.tipo === "OptIn") {
          assert.ok(!componente.inicial && !componente.marcado, `${definicao.id}: ${componente.nome}`);
          assert.equal(flows.valorInicial(componente, {}), false);
        }
      }
    }
  }
});

test("pré-preenchimento: nome do perfil, região do pedido e PIN atribuído", () => {
  const definicao = definicoes.porId("cadastro_cliente");
  const dados = flows.dadosCompletos({ nome: "Ana Souza", regiao: "centro", pin: "4721", whatsapp: "(11) 9 0000-0001 (fictício)" });
  const tela = definicao.telas[0];
  const nome = tela.componentes.find((item) => item.nome === "nome");
  const regiao = tela.componentes.find((item) => item.nome === "regiao");
  assert.equal(flows.valorInicial(nome, dados), "Ana Souza");
  assert.equal(flows.valorInicial(regiao, dados), "centro");
  const pin = tela.componentes.find((item) => /PIN/.test(item.texto || ""));
  assert.match(flows.preencher(pin.texto, dados), /4 7 2 1/);
});

test("validação de campos com erro de até 30 caracteres", () => {
  const cadastro = definicoes.porId("cadastro_cliente").telas[0];
  const erros = flows.validarTela(cadastro, { nome: "", regiao: "centro", termos: false }, {});
  assert.deepEqual(Object.keys(erros).sort(), ["nome", "termos"]);
  for (const texto of Object.values(erros)) assert.ok(texto.length <= 30);
  const acesso = definicoes.porId("acesso").telas[0];
  assert.equal(flows.validarTela(acesso, { pin: "12" }, {}).pin, "Digite os 4 dígitos");
  const valor = definicoes.porId("cadastro_profissional").telas.find((tela) => tela.id === "valor");
  assert.equal(flows.validarTela(valor, { valorBase: "50", termos: true }, {}).valorBase, "Entre 80 e 400");
});

test("navegação: as telas do cadastro do profissional seguem na ordem e terminam com complete", () => {
  const definicao = definicoes.porId("cadastro_profissional");
  const ordem = [];
  let tela = definicao.telas[0];
  while (tela) {
    ordem.push(tela.id);
    const acao = tela.rodape.acao;
    tela = acao.tipo === "navigate" ? flows.telaPorId(definicao, acao.tela) : null;
  }
  assert.deepEqual(ordem, ["servicos", "regioes", "horarios", "valor"]);
  assert.equal(definicao.telas.find((item) => item.id === "valor").rodape.acao.tipo, "complete");
});

test("especialidades dependem das áreas marcadas", () => {
  const nenhuma = flows.dadosCompletos({}, {}, { areas: [] }).especialidadesDasAreas;
  const eletrica = flows.dadosCompletos({}, {}, { areas: ["eletricidade"] }).especialidadesDasAreas.map((item) => item.id);
  assert.deepEqual(nenhuma, []);
  assert.ok(eletrica.includes("tomadas"));
  assert.ok(!eletrica.includes("torneiras"));
});

test("revalidação da resposta recusa nome fora da lista e região inventada", () => {
  const definicao = definicoes.porId("cadastro_cliente");
  assert.equal(flows.validarResposta(definicao, { nome: "Ana Souza", regiao: "centro", termos: true }).ok, true);
  assert.equal(flows.validarResposta(definicao, { nome: "Fulano Real", regiao: "centro", termos: true }).ok, false);
  assert.equal(flows.validarResposta(definicao, { nome: "Ana Souza", regiao: "zona oeste", termos: true }).ok, false);
  assert.equal(flows.validarResposta(definicao, { nome: "Ana Souza", regiao: "centro", termos: false }).ok, false);
});
