"use strict";

/*
 * Armazenamento (seções 6.8 e 13.1): gravação, leitura, migração, descarte,
 * indisponibilidade, campos proibidos e outra aba.
 */
const assert = require("node:assert/strict");
const test = require("node:test");
const armazenamento = require("../public/js/armazenamento.js");
const contas = require("../public/js/contas.js");
const clock = require("../public/js/clock.js");

const agora = clock.interpretarRelogio("2026-12-02T10:00");

class ArmazemFalso {
  constructor() { this.dados = new Map(); }
  getItem(chave) { return this.dados.has(chave) ? this.dados.get(chave) : null; }
  setItem(chave, valor) { this.dados.set(chave, String(valor)); }
  removeItem(chave) { this.dados.delete(chave); }
}

class JanelaFalsa {
  constructor() { this.ouvintes = []; }
  addEventListener(tipo, funcao) { if (tipo === "storage") this.ouvintes.push(funcao); }
  disparar(chave) { for (const funcao of this.ouvintes) funcao({ key: chave }); }
}

function dados() {
  return {
    aparelho: { perfilCliente: "ana", perfilProfissional: "lia", perspectiva: "cliente", relogio: { modo: "url", origem: String(agora), agoraMs: agora, deslocamentoMs: 0 }, pendentes: {}, materializados: ["ana"], seq: { pedido: 1 } },
    contas: contas.cadastrarCliente({}, "ana", { nome: "Ana Souza", regiao: "centro" }, agora, "4721"),
    pedidos: {
      P1: {
        id: "P1", chave: "conta-0001-1", clienteId: "conta-0001", profissionalId: "h4", versao: 1, estado: "pending", problemaId: "torneira", categoria: "hidraulica",
        detalhes: ["lugar:cozinha"], tipo: "reparo", urgencia: "normal", regiao: "centro", quando: { dia: "2026-12-03", periodo: "tarde" },
        vaga: { profissionalId: "h4", dia: "2026-12-03", hora: "15:00", inicio: agora + 29 * 3600 * 1000, periodo: "tarde" }, estimativa: 190, fotos: 1, eventos: [{ tipo: "pending", em: agora, por: "cliente" }],
      },
    },
    agenda: { ajustes: {}, ocupadas: [] },
    avisos: { armazenamentoIndisponivel: false, retomada: false },
  };
}

test("grava e lê só pela chave seuze.v3, com revisão crescente", () => {
  const armazem = new ArmazemFalso();
  const um = armazenamento.criarArmazenamento({ armazem, janela: null });
  assert.equal(um.disponivel, true);
  assert.equal(um.salvar(dados()), true);
  assert.equal(um.salvar(dados()), true);
  assert.deepEqual([...armazem.dados.keys()], ["seuze.v3"]);
  const { dados: lido } = armazenamento.criarArmazenamento({ armazem, janela: null }).carregar();
  assert.equal(lido.revisao, 2);
  assert.equal(lido.pedidos.P1.estado, "pending");
  assert.deepEqual(Object.keys(lido).sort(), [...armazenamento.CHAVES_RAIZ].sort(), "nenhuma chave fora do esquema");
});

test("campos proibidos e texto livre são descartados na gravação", () => {
  const armazem = new ArmazemFalso();
  const modulo = armazenamento.criarArmazenamento({ armazem, janela: null });
  const sujo = dados();
  sujo.pedidos.P1.problema = "texto livre do cliente com endereço real";
  sujo.pedidos.P1.latitude = -23.5;
  sujo.pedidos.P1.coordenadas = { lat: 1, lng: 2 };
  sujo.pedidos.P1.foto = "blob:http://exemplo/123";
  sujo.pedidos.P1.detalhes.push("moro na rua tal");
  sujo.mensagens = [{ texto: "oi" }];
  sujo.contas["conta-0001"].telefone = "11999999999";
  sujo.aparelho.pendentes["conta-0001"] = { comando: { tipo: "responder", texto: "minha resposta livre" }, contaId: "conta-0001", criadoEm: agora };
  modulo.salvar(sujo);
  const bruto = armazem.getItem("seuze.v3");
  for (const proibido of ["texto livre", "-23.5", "coordenadas", "blob:", "moro na rua", "mensagens", "11999999999", "minha resposta livre", "latitude"]) {
    assert.ok(!bruto.includes(proibido), `não grava ${proibido}`);
  }
});

test("dado corrompido ou de versão desconhecida é descartado com segurança; versão sem número migra", () => {
  const armazem = new ArmazemFalso();
  armazem.setItem("seuze.v3", "{isso não é json");
  let resultado = armazenamento.criarArmazenamento({ armazem, janela: null }).carregar();
  assert.deepEqual([resultado.dados, resultado.descartado], [null, true]);
  armazem.setItem("seuze.v3", JSON.stringify({ ...dados(), versao: 99 }));
  resultado = armazenamento.criarArmazenamento({ armazem, janela: null }).carregar();
  assert.equal(resultado.dados, null);
  const antigo = dados();
  delete antigo.versao;
  armazem.setItem("seuze.v3", JSON.stringify(antigo));
  resultado = armazenamento.criarArmazenamento({ armazem, janela: null }).carregar();
  assert.equal(resultado.dados.versao, 1);
  const conta = { ...dados().contas["conta-0001"], nome: "Nome Real Inventado" };
  assert.equal(armazenamento.limparConta(conta), null, "nome fora da lista fictícia não é aceito");
});

test("sem localStorage, funciona só em memória e sem erro", () => {
  const quebrado = { getItem() { throw new Error("negado"); }, setItem() { throw new Error("cota"); }, removeItem() {} };
  const modulo = armazenamento.criarArmazenamento({ armazem: quebrado, janela: null });
  assert.equal(modulo.disponivel, false);
  assert.equal(modulo.salvar(dados()), false);
  assert.deepEqual(modulo.carregar(), { dados: null, descartado: false });
  assert.equal(armazenamento.criarArmazenamento({ armazem: null, janela: null }).disponivel, false);
});

test("outra aba: evento storage ou revisão maior param a gravação", () => {
  const armazem = new ArmazemFalso();
  const janela = new JanelaFalsa();
  const modulo = armazenamento.criarArmazenamento({ armazem, janela });
  let avisado = 0;
  modulo.aoOutraAba(() => { avisado += 1; });
  modulo.salvar(dados());
  janela.disparar("seuze.v3");
  assert.equal(modulo.bloqueado, true);
  assert.equal(modulo.salvar(dados()), false);
  assert.equal(avisado, 1);
  const outro = new ArmazemFalso();
  const a = armazenamento.criarArmazenamento({ armazem: outro, janela: null });
  const b = armazenamento.criarArmazenamento({ armazem: outro, janela: null });
  a.carregar();
  b.carregar();
  assert.equal(a.salvar(dados()), true);
  assert.equal(b.salvar(dados()), false, "a aba que ficou para trás não sobrescreve a gravação da outra");
  assert.equal(b.bloqueado, true);
});

test("restaurar apaga a chave inteira", () => {
  const armazem = new ArmazemFalso();
  const modulo = armazenamento.criarArmazenamento({ armazem, janela: null });
  modulo.salvar(dados());
  modulo.apagar();
  assert.equal(armazem.getItem("seuze.v3"), null);
});
