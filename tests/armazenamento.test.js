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
    aparelho: { perfilCliente: "bruno", perfilProfissional: "lia", perspectiva: "cliente", relogio: { modo: "url", origem: String(agora), agoraMs: agora, deslocamentoMs: 0 }, pendentes: {}, materializados: ["bruno"], seq: { pedido: 1 }, tema: "escuro", atendimentoId: null },
    contas: contas.cadastrarCliente({}, "bruno", { regiao: "centro", digitou: true }, agora, "4721"),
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

// v4: a chave mudou para seuze.v4 (os perfis mudaram de nome) e a da v3 é apagada na carga.
test("grava e lê só pela chave seuze.v4, com revisão crescente; a chave da v3 é apagada", () => {
  const armazem = new ArmazemFalso();
  armazem.setItem("seuze.v3", JSON.stringify({ versao: 1, contas: {} }));
  const um = armazenamento.criarArmazenamento({ armazem, janela: null });
  assert.equal(armazenamento.CHAVE, "seuze.v4");
  assert.equal(armazem.getItem("seuze.v3"), null, "chave antiga apagada");
  assert.equal(um.disponivel, true);
  assert.equal(um.salvar(dados()), true);
  assert.equal(um.salvar(dados()), true);
  assert.deepEqual([...armazem.dados.keys()], ["seuze.v4"]);
  const { dados: lido } = armazenamento.criarArmazenamento({ armazem, janela: null }).carregar();
  assert.equal(lido.revisao, 2);
  assert.equal(lido.pedidos.P1.estado, "pending");
  assert.equal(lido.aparelho.tema, "escuro", "a preferência de tema fica no mesmo objeto");
  assert.deepEqual(Object.keys(lido).sort(), [...armazenamento.CHAVES_RAIZ].sort(), "nenhuma chave fora do esquema");
});

test("tema: só claro, escuro ou automático; sem preferência é automático", () => {
  for (const tema of ["claro", "escuro", "auto"]) {
    const valor = dados();
    valor.aparelho.tema = tema;
    assert.equal(armazenamento.limpar({ ...valor, versao: 1 }).aparelho.tema, tema);
  }
  const invalido = dados();
  invalido.aparelho.tema = "roxo";
  assert.equal(armazenamento.limpar({ ...invalido, versao: 1 }).aparelho.tema, "auto");
  const sem = dados();
  delete sem.aparelho.tema;
  assert.equal(armazenamento.limpar({ ...sem, versao: 1 }).aparelho.tema, "auto");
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
  sujo.contas["conta-0001"].email = "bruno.ficticio@exemplo.com";
  sujo.contas["conta-0001"].referencia = "portão verde";
  sujo.digitados = { "conta-0001": { nome: "Bruno Digitado", email: "bruno.ficticio@exemplo.com", referencia: "portão verde" } };
  modulo.salvar(sujo);
  const bruto = armazem.getItem("seuze.v4");
  for (const proibido of ["texto livre", "-23.5", "coordenadas", "blob:", "moro na rua", "mensagens", "11999999999", "minha resposta livre", "latitude",
    "bruno.ficticio", "portão verde", "Bruno Digitado", "digitados"]) {
    assert.ok(!bruto.includes(proibido), `não grava ${proibido}`);
  }
  assert.ok(bruto.includes("\"dadosDigitados\":true"), "guarda só que houve dados digitados");
});

test("dado corrompido ou de versão desconhecida é descartado com segurança; versão sem número migra", () => {
  const armazem = new ArmazemFalso();
  armazem.setItem("seuze.v4", "{isso não é json");
  let resultado = armazenamento.criarArmazenamento({ armazem, janela: null }).carregar();
  assert.deepEqual([resultado.dados, resultado.descartado], [null, true]);
  armazem.setItem("seuze.v4", JSON.stringify({ ...dados(), versao: 99 }));
  resultado = armazenamento.criarArmazenamento({ armazem, janela: null }).carregar();
  assert.equal(resultado.dados, null);
  const antigo = dados();
  delete antigo.versao;
  armazem.setItem("seuze.v4", JSON.stringify(antigo));
  resultado = armazenamento.criarArmazenamento({ armazem, janela: null }).carregar();
  assert.equal(resultado.dados.versao, 1);
  const conta = { ...dados().contas["conta-0001"], nome: "Nome Real Inventado" };
  assert.equal(armazenamento.limparConta(conta), null, "nome diferente do perfil de demonstração não é aceito");
  const outroPerfil = { ...dados().contas["conta-0001"], nome: "Mariana Alves" };
  assert.equal(armazenamento.limparConta(outroPerfil), null, "nome de outro perfil também não");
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
  janela.disparar("seuze.v4");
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
  assert.equal(armazem.getItem("seuze.v4"), null);
});
