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
        // V5: Dropdown aceita até 200 opções (cidades); o limite de 10 vale para as outras listas.
        { tipo: "RadioButtonsGroup", nome: "d", opcoes: Array.from({ length: 11 }, (_, i) => ({ id: String(i), titulo: String(i) })) },
      ],
      rodape: { rotulo: "Um rodapé com mais de trinta e cinco letras", acao: { tipo: "navigate", tela: "inexistente" } },
    }],
  };
  const erros = flows.errosDaDefinicao(invalido).join("\n");
  // v4: TextInput de texto é permitido, mas só com formato de validação (nome, e-mail ou texto curto).
  for (const trecho of ["TextInput de texto sem formato", "TextArea", "rótulo de TextInput", "OptIn com mais de 120", "marcado por padrão", "EmbeddedLink com mais de 25", "tela inexistente", "Footer com mais de 35", "mais de 10 opções"]) {
    assert.match(erros, new RegExp(trecho), trecho);
  }
});

// v4 (seção 9): nome, e-mail e ponto de referência são digitáveis; todo campo de texto tem formato e limite.
test("campos de texto só com formato de validação; nenhum TextArea; todo OptIn começa desmarcado", () => {
  const digitaveis = new Set();
  for (const definicao of definicoes.lista) {
    for (const tela of definicao.telas) {
      for (const componente of tela.componentes) {
        assert.notEqual(componente.tipo, "TextArea");
        if (componente.tipo === "TextInput" && ["text", "email"].includes(componente.entrada)) {
          assert.ok(["nome", "email", "livre", "moeda"].includes(componente.formato), `${definicao.id}: ${componente.nome}`);
          digitaveis.add(componente.nome);
        }
        if (componente.tipo === "OptIn") {
          assert.ok(!componente.inicial && !componente.marcado, `${definicao.id}: ${componente.nome}`);
          assert.equal(flows.valorInicial(componente, {}), false);
        }
      }
    }
  }
  // V5 (D5): entra o código de recuperação, digitado só na tela de "Esqueci a senha".
  assert.deepEqual([...digitaveis].sort(), ["adicionais", "codigo", "desconto", "descricao", "deslocamento", "domingoValor", "email", "feriadoValor", "maoDeObra", "materiais", "nome", "referencia", "sabadoValor"]);
});

// V5 (D5): senha oculta, criada pela pessoa, com confirmação; nunca chega ao diálogo em claro.
test("senha: regras na criação, confirmação conferida e resposta com senha em claro recusada", () => {
  const cadastro = definicoes.porId("cadastro_cliente").telas[0];
  const senha = cadastro.componentes.find((item) => item.nome === "senha");
  const valida = "café com pão de queijo!";
  assert.equal(senha.entrada, "senha");
  assert.equal(flows.erroDoCampo(senha, "curta1"), "Use 15 caracteres ou mais");
  assert.equal(flows.erroDoCampo(senha, "passwordpassword"), "Escolha uma senha menos comum");
  assert.equal(flows.erroDoCampo(senha, "123456789012345"), "Evite sequências previsíveis");
  assert.equal(flows.erroDoCampo(senha, " ".repeat(15)), "Evite sequências previsíveis");
  assert.equal(flows.erroDoCampo(senha, "!".repeat(15)), "Evite sequências previsíveis");
  assert.equal(flows.erroDoCampo(senha, "BrunoLima20262026", { nome: "Bruno Lima" }), "Não use dados da sua conta");
  assert.equal(flows.erroDoCampo(senha, valida), "");
  const erros = flows.validarTela(cadastro, { nome: "Bruno Lima", email: "bruno@exemplo.test", senha: valida, confirmacao: `${valida}?`, regiao: "4305108", termos: true }, {});
  assert.deepEqual(erros, { confirmacao: "As senhas não conferem" });
  const credencial = { versao: 1, iteracoes: 1, sal: "c2FsLWRlLXRlc3Rl", verificador: "dmVyaWZpY2Fkb3ItdGVzdGU=" };
  const definicao = definicoes.porId("cadastro_cliente");
  const base = { nome: "Bruno Lima", email: "bruno@exemplo.test", regiao: "4305108", termos: true };
  assert.equal(flows.validarResposta(definicao, { ...base, credencial }).ok, true);
  assert.equal(flows.validarResposta(definicao, { ...base, credencial, senha: valida }).ok, false, "senha em claro nunca passa");
  assert.equal(flows.validarResposta(definicao, base).campo, "senha", "sem credencial derivada não cria conta");
  const acesso = definicoes.porId("acesso");
  assert.equal(flows.validarResposta(acesso, { acao: "entrar", email: "bruno@exemplo.test", verificador: "abc" }).ok, true);
  assert.equal(flows.validarResposta(acesso, { acao: "entrar", email: "bruno@exemplo.test", senha: valida }).ok, false);
});

test("política de senha: aceita 15 e 128 caracteres, acentos e espaços, limita em codepoints e não exige categorias", () => {
  const senha = definicoes.porId("cadastro_cliente").telas[0].componentes.find((item) => item.nome === "senha");
  const maximo = Array.from({ length: 128 }, (_, indice) => String.fromCodePoint(0x4e00 + indice)).join("");
  const astral = Array.from({ length: 128 }, (_, indice) => String.fromCodePoint(0x1f300 + indice)).join("");
  const acimaDoMaximo = `${maximo}一`;
  assert.equal(flows.SENHA_MAX, 128);
  assert.equal(flows.erroDoCampo(senha, "frasecompridacomletras"), "");
  assert.equal(flows.erroDoCampo(senha, "  café com pão! "), "");
  assert.equal(flows.erroDoCampo(senha, maximo), "");
  assert.equal(astral.length, 256);
  assert.equal(flows.erroDoCampo(senha, astral), "");
  assert.equal(flows.erroDoCampo(senha, acimaDoMaximo), "Use até 128 caracteres");
  assert.equal(flows.erroDoCampo(senha, "banana verde no quintal!", { email: "ana@exemplo.test" }), "");
});

test("alteração de senha aparece apenas em contas com credencial e nunca envia campos em claro", () => {
  for (const id of ["conta_cliente", "conta_profissional"]) {
    const definicao = definicoes.porId(id);
    const menu = definicao.telas[0].componentes.find((item) => item.tipo === "NavigationList");
    const troca = definicao.telas.find((tela) => tela.id === "senha");
    assert.ok(flows.opcoesDe(menu, { senhaPropria: true }).some((item) => item.id === "senha"));
    assert.ok(!flows.opcoesDe(menu, { senhaPropria: false }).some((item) => item.id === "senha"));
    assert.equal(troca.componentes.find((item) => item.nome === "novaSenha").ajuda, "Use uma frase de 15 a 128 caracteres. Evite senhas comuns e dados da conta.");
    assert.equal(flows.validarResposta(definicao, { acao: "senha", verificadorAtual: "verificador", credencial: { versao: 1, iteracoes: 1, sal: "sal", verificador: "hash" } }).ok, true);
    assert.equal(flows.validarResposta(definicao, { acao: "senha", senha: "segredo em claro", verificadorAtual: "verificador", credencial: { versao: 1, iteracoes: 1, sal: "sal", verificador: "hash" } }).ok, false);
  }
});

test("validação dos campos digitáveis: nome, e-mail e ponto de referência", () => {
  const nome = { entrada: "text", formato: "nome", obrigatorio: true };
  assert.equal(flows.erroDoCampo(nome, ""), "Digite seu nome");
  assert.equal(flows.erroDoCampo(nome, "B"), "Digite seu nome");
  assert.equal(flows.erroDoCampo(nome, "Bruno 2"), "Digite seu nome");
  assert.equal(flows.erroDoCampo(nome, "x".repeat(61)), "Digite seu nome");
  assert.equal(flows.erroDoCampo(nome, "Ana-Lúcia D'Ávila"), "");
  const email = { entrada: "email", formato: "email" };
  assert.equal(flows.erroDoCampo(email, ""), "", "e-mail é opcional");
  assert.equal(flows.erroDoCampo(email, "bruno@"), "E-mail inválido");
  assert.equal(flows.erroDoCampo(email, "bruno lima@exemplo.com"), "E-mail inválido");
  assert.equal(flows.erroDoCampo(email, "bruno.ficticio@exemplo.com"), "");
  const referencia = { entrada: "text", formato: "livre", maximo: 60 };
  assert.equal(flows.erroDoCampo(referencia, "portão verde"), "");
  assert.equal(flows.erroDoCampo(referencia, "x".repeat(61)), "Até 60 caracteres");
});

// V5 (D5): sem PIN atribuído; o aviso de código de recuperação aparece antes de criar a conta.
test("pré-preenchimento: nome do perfil e região do pedido; senha nunca pré-preenchida", () => {
  const definicao = definicoes.porId("cadastro_cliente");
  const dados = flows.dadosCompletos({ nome: "Bruno Lima", regiao: "4305108", whatsapp: "(11) 9 0000-0001" });
  const tela = definicao.telas[0];
  const nome = tela.componentes.find((item) => item.nome === "nome");
  const regiao = tela.componentes.find((item) => item.nome === "regiao");
  assert.equal(flows.valorInicial(nome, dados), "Bruno Lima");
  assert.equal(flows.valorInicial(regiao, dados), "4305108");
  for (const campo of tela.componentes.filter((item) => item.entrada === "senha")) assert.equal(campo.inicial, undefined);
  assert.ok(tela.componentes.some((item) => /código de recuperação/.test(item.texto || "")));
  assert.ok(!JSON.stringify(definicoes.lista).includes("PIN"));
});

test("validação de campos com erro de até 30 caracteres", () => {
  const cadastro = definicoes.porId("cadastro_cliente").telas[0];
  // V5: e-mail, senha e confirmação passaram a ser obrigatórios no cadastro.
  const erros = flows.validarTela(cadastro, { nome: "", regiao: "4305108", termos: false }, {});
  assert.deepEqual(Object.keys(erros).sort(), ["confirmacao", "email", "nome", "senha", "termos"]);
  for (const texto of Object.values(erros)) assert.ok(texto.length <= 30);
  const acesso = definicoes.porId("acesso").telas[0];
  assert.deepEqual(Object.keys(flows.validarTela(acesso, { email: "" }, {})).sort(), ["email", "senha"]);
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
  // v4 (9.3): Seus dados, O que você faz, Onde e quando, Valor e termos.
  assert.deepEqual(ordem, ["dados", "servicos", "onde", "valor"]);
  assert.equal(definicao.telas.find((item) => item.id === "valor").rodape.acao.tipo, "complete");
});

test("especialidades dependem das áreas marcadas", () => {
  const nenhuma = flows.dadosCompletos({}, {}, { areas: [] }).especialidadesDasAreas;
  const eletrica = flows.dadosCompletos({}, {}, { areas: ["eletricidade"] }).especialidadesDasAreas.map((item) => item.id);
  assert.deepEqual(nenhuma, []);
  assert.ok(eletrica.includes("tomadas"));
  assert.ok(!eletrica.includes("torneiras"));
});

// v4: o nome é digitado; a revalidação confere o formato em vez de uma lista fixa.
// V5: o e-mail passou a ser obrigatório (é o login) e a credencial derivada acompanha a resposta.
test("revalidação da resposta recusa nome inválido, e-mail inválido e região inventada", () => {
  const definicao = definicoes.porId("cadastro_cliente");
  const credencial = { versao: 1, iteracoes: 1, sal: "c2FsLWRlLXRlc3Rl", verificador: "dmVyaWZpY2Fkb3ItdGVzdGU=" };
  const email = "bruno.ficticio@exemplo.com";
  assert.equal(flows.validarResposta(definicao, { nome: "Bruno Lima", email, credencial, regiao: "4305108", termos: true }).ok, true);
  assert.equal(flows.validarResposta(definicao, { nome: "Bruno Lima", email, credencial, referencia: "casa 2", regiao: "4305108", termos: true }).ok, true);
  assert.equal(flows.validarResposta(definicao, { nome: "Bruno Lima", credencial, regiao: "4305108", termos: true }).campo, "email");
  assert.equal(flows.validarResposta(definicao, { nome: "B", email, credencial, regiao: "4305108", termos: true }).campo, "nome");
  assert.equal(flows.validarResposta(definicao, { nome: "Bruno Lima", email: "bruno@", credencial, regiao: "4305108", termos: true }).campo, "email");
  assert.equal(flows.validarResposta(definicao, { nome: "Bruno Lima", email, credencial, referencia: "x".repeat(70), regiao: "4305108", termos: true }).campo, "referencia");
  assert.equal(flows.validarResposta(definicao, { nome: "Bruno Lima", email, credencial, regiao: "zona oeste", termos: true }).ok, false);
  assert.equal(flows.validarResposta(definicao, { nome: "Bruno Lima", email, credencial, regiao: "4305108", termos: false }).ok, false);
});
