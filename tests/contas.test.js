"use strict";

/*
 * Contas, sessão, acesso e guarda único. V5 (D5): o PIN da V4 deu lugar a
 * e-mail fictício e senha própria; estes testes substituem os de PIN (PIN
 * certo/errado, PIN atribuído não trivial), que deixaram de ter objeto. Os
 * testes de guarda e de habilitação continuam com as mesmas expectativas.
 */
const assert = require("node:assert/strict");
const test = require("node:test");
const config = require("../public/js/config.js");
const clock = require("../public/js/clock.js");
const contas = require("../public/js/contas.js");
const acesso = require("../public/js/negocio/acesso.js");
const segredos = require("../public/js/segredos.js");
const contasDemo = require("../public/js/data/contas-demo.js");

const agora = clock.interpretarRelogio("2026-12-02T10:00");
const HORA = 3600 * 1000;
const DIA = 24 * HORA;
const BRUNO = contasDemo.contaIdDe("bruno");
const LIA = contasDemo.contaIdDe("lia");
const CRED = Object.freeze({ versao: 1, iteracoes: 1, sal: "c2FsLWRlLXRlc3Rl", verificador: "dmVyaWZpY2Fkb3ItdGVzdGU=" });
const SENHA = "café com pão de queijo!";
const SENHA_NOVA = "Fogueira azul na praia! 2027";
const OUTRA_SENHA = "Nuvens roxas sobre pinheiros! 2028";

function cliente(criadaEm = agora, extra = {}, opcoes = {}) {
  const resultado = contas.cadastrarCliente({}, "bruno", { nome: "Bruno Teste", email: "Bruno@Exemplo.test", regiao: "centro", credencial: CRED, ...extra }, criadaEm, { config, ...opcoes });
  assert.equal(resultado.ok, true, resultado.erro);
  return resultado.contas;
}

test("cadastro guarda nome e e-mail digitados, nunca senha; repetido atualiza a mesma conta", () => {
  const um = cliente();
  assert.deepEqual(Object.keys(um), [BRUNO]);
  assert.equal(um[BRUNO].nome, "Bruno Teste");
  assert.equal(um[BRUNO].email, "bruno@exemplo.test", "e-mail normalizado");
  assert.equal(um[BRUNO].consentimento.versao, contas.VERSAO_TERMOS);
  assert.doesNotMatch(JSON.stringify(um), /senha/i);
  assert.equal(contas.estadoSessao(um[BRUNO], agora, config), "ativa");
  const dois = contas.cadastrarCliente(um, "bruno", { nome: "Bruno Lima", email: "bruno@exemplo.test", regiao: "sul" }, agora + HORA, { config });
  assert.equal(dois.ok, true, "mesma conta reaproveita a credencial");
  assert.deepEqual(Object.keys(dois.contas), [BRUNO]);
  assert.equal(dois.contas[BRUNO].nome, "Bruno Lima");
});

test("cadastro recusa nome inválido, e-mail inválido, e-mail de outra conta e falta de senha", () => {
  const base = { nome: "Bruno Teste", email: "bruno@exemplo.test", regiao: "centro", credencial: CRED };
  assert.equal(contas.cadastrarCliente({}, "bruno", { ...base, nome: "B" }, agora).campo, "nome");
  assert.equal(contas.cadastrarCliente({}, "bruno", { ...base, email: "bruno@" }, agora).campo, "email");
  assert.equal(contas.cadastrarCliente({}, "bruno", { ...base, credencial: null }, agora).campo, "senha");
  const comLia = { [LIA]: { ...contas.contaDeFabrica("lia", agora), email: "bruno@exemplo.test" } };
  const duplicado = contas.cadastrarCliente(comLia, "bruno", base, agora);
  assert.equal(duplicado.motivo, "email_em_uso");
  assert.equal(duplicado.contas, comLia, "nada muda");
  const convidado = contas.cadastrarCliente({}, "bruno", { ...base, credencial: null, convidado: true }, agora);
  assert.equal(convidado.ok, true, "sem Web Crypto: convidado só na memória");
  assert.equal(convidado.contas[BRUNO].convidado, true);
});

test("sessão segue o relógio real: só na aba sem manter conectado; 7 dias com a opção", () => {
  const aba = cliente(agora, {}, { abaId: "abaA" })[BRUNO];
  assert.equal(contas.estadoSessao(aba, agora + HORA, config, "abaA"), "ativa");
  assert.equal(contas.estadoSessao(aba, agora + HORA, config, "abaB"), "outra_aba");
  assert.equal(contas.estadoSessao(aba, agora + config.SESSAO_ABA_HORAS * HORA, config, "abaA"), "expirada");
  const lembrada = cliente(agora, { manterConectado: true }, { abaId: "abaA" })[BRUNO];
  assert.equal(contas.estadoSessao(lembrada, agora + 6 * DIA, config, "abaB"), "ativa");
  assert.equal(contas.estadoSessao(lembrada, agora + 7 * DIA, config, "abaB"), "expirada");
  assert.equal(contas.estadoSessao(lembrada, agora - HORA, config), "expirada", "relógio voltando não renova");
});

test("encerrar, expirar e restaurar acesso pelos controles", () => {
  const um = cliente();
  assert.equal(contas.estadoSessao(contas.encerrarSessao(um, BRUNO)[BRUNO], agora, config), "encerrada");
  const expirada = contas.expirarSessao(um, BRUNO, agora);
  assert.equal(contas.estadoSessao(expirada[BRUNO], agora, config), "expirada");
  assert.equal(contas.estadoSessao(contas.restaurarAcesso(expirada, BRUNO, agora, { config })[BRUNO], agora, config), "ativa");
});

test("entrar: certo, errado com erro genérico, bloqueio depois de 5 erros e fim do bloqueio", () => {
  let mapa = contas.expirarSessao(cliente(), BRUNO, agora);
  const errado = contas.conferirSenha(mapa, BRUNO, { email: "bruno@exemplo.test", verificador: "outro" }, agora, { config });
  assert.equal(errado.motivo, "incorreto");
  const outroEmail = contas.conferirSenha(mapa, BRUNO, { email: "lia@exemplo.test", verificador: CRED.verificador }, agora, { config });
  assert.equal(outroEmail.motivo, "incorreto", "verificador certo com e-mail de outra conta não entra");
  for (let i = 0; i < config.TENTATIVAS_ACESSO; i += 1) mapa = contas.conferirSenha(mapa, BRUNO, { email: "bruno@exemplo.test", verificador: "x" }, agora, { config }).contas;
  const bloqueada = contas.conferirSenha(mapa, BRUNO, { email: "bruno@exemplo.test", verificador: CRED.verificador }, agora + 60 * 1000, { config });
  assert.equal(bloqueada.motivo, "bloqueada", "nem a senha certa entra durante o bloqueio");
  const depois = contas.conferirSenha(mapa, BRUNO, { email: "BRUNO@exemplo.test", verificador: CRED.verificador, manterConectado: true }, agora + config.BLOQUEIO_MIN * 60 * 1000, { config });
  assert.equal(depois.ok, true);
  assert.equal(depois.contas[BRUNO].sessao.lembrar, true);
  const fabrica = { [LIA]: contas.expirarSessao({ [LIA]: contas.contaDeFabrica("lia", agora) }, LIA, agora)[LIA] };
  assert.equal(contas.conferirSenha(fabrica, LIA, { email: fabrica[LIA].email, verificador: "x" }, agora, { config }).motivo, "sem_senha");
});

test("login continua aceitando uma credencial legada abaixo do novo mínimo", async () => {
  const credencialLegada = await acesso.criarCredencial("Teste1234", { iteracoes: 1000 });
  const mapa = cliente(agora, { credencial: credencialLegada });
  const login = await segredos.preparar("acesso", { acao: "entrar", email: "bruno@exemplo.test", senha: "Teste1234" }, mapa[BRUNO]);
  assert.equal(login.ok, true);
  assert.equal(contas.conferirSenha(mapa, BRUNO, login.resposta, agora, { config }).ok, true);
});

test("recuperação: código descartável troca a senha, gera outro código e não serve duas vezes", async () => {
  const preparado = await segredos.preparar("cadastro_cliente", { nome: "Bruno Teste", email: "bruno@exemplo.test", senha: SENHA, confirmacao: SENHA }, null, { iteracoes: 1000 });
  assert.equal(preparado.ok, true);
  assert.match(preparado.codigo, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{2}$/);
  assert.equal(preparado.resposta.senha, undefined, "senha em claro some antes do diálogo");
  assert.ok(!JSON.stringify(preparado.resposta).includes(SENHA));
  assert.doesNotMatch(JSON.stringify(preparado.resposta), /K7QP/);
  let mapa = contas.cadastrarCliente({}, "bruno", { ...preparado.resposta, regiao: "centro" }, agora, { config }).contas;
  // Entrar com a senha derivada de verdade (PBKDF2).
  const login = await segredos.preparar("acesso", { acao: "entrar", email: "bruno@exemplo.test", senha: SENHA }, mapa[BRUNO]);
  assert.equal(contas.conferirSenha(mapa, BRUNO, login.resposta, agora, { config }).ok, true);
  const erradaLogin = await segredos.preparar("acesso", { acao: "entrar", email: "bruno@exemplo.test", senha: "outra2026x" }, mapa[BRUNO]);
  assert.equal(contas.conferirSenha(mapa, BRUNO, erradaLogin.resposta, agora, { config }).ok, false);
  // Recuperar com o código.
  const fraca = await segredos.preparar("acesso", { acao: "recuperar", email: "bruno@exemplo.test", codigo: preparado.codigo, novaSenha: "curta1", novaConfirmacao: "curta1" }, mapa[BRUNO], { iteracoes: 1000 });
  assert.equal(fraca.ok, false);
  assert.equal(fraca.erro, "Use 15 caracteres ou mais");
  const rec = await segredos.preparar("acesso", { acao: "recuperar", email: "bruno@exemplo.test", codigo: preparado.codigo.toLowerCase(), novaSenha: SENHA_NOVA, novaConfirmacao: SENHA_NOVA }, mapa[BRUNO], { iteracoes: 1000 });
  const recuperado = contas.recuperar(mapa, BRUNO, rec.resposta, agora, { config });
  assert.equal(recuperado.ok, true);
  assert.notEqual(recuperado.contas[BRUNO].recuperacao.verificador, mapa[BRUNO].recuperacao.verificador, "código novo");
  mapa = recuperado.contas;
  const deNovo = await segredos.preparar("acesso", { acao: "recuperar", email: "bruno@exemplo.test", codigo: preparado.codigo, novaSenha: OUTRA_SENHA, novaConfirmacao: OUTRA_SENHA }, mapa[BRUNO], { iteracoes: 1000 });
  assert.equal(contas.recuperar(mapa, BRUNO, deNovo.resposta, agora, { config }).ok, false, "o código antigo não serve mais");
  const novaSenha = await segredos.preparar("acesso", { acao: "entrar", email: "bruno@exemplo.test", senha: SENHA_NOVA }, mapa[BRUNO]);
  assert.equal(contas.conferirSenha(mapa, BRUNO, novaSenha.resposta, agora, { config }).ok, true);
  assert.ok(acesso.iguais("abc", "abc") && !acesso.iguais("abc", "abd"));
});

test("alteração: valida a nova senha, confirma a senha atual e mantém login apenas com a credencial nova", async () => {
  const preparado = await segredos.preparar("cadastro_cliente", { nome: "Bruno Teste", email: "bruno@exemplo.test", senha: SENHA, confirmacao: SENHA }, null, { iteracoes: 1000 });
  let mapa = contas.cadastrarCliente({}, "bruno", { ...preparado.resposta, regiao: "centro" }, agora, { config }).contas;
  const conta = mapa[BRUNO];
  const fraca = await segredos.preparar("conta_cliente", { acao: "senha", senha: SENHA, novaSenha: "passwordpassword", novaConfirmacao: "passwordpassword" }, conta, { iteracoes: 1000 });
  assert.equal(fraca.ok, false);
  assert.equal(fraca.erro, "Escolha uma senha menos comum");
  const alterada = await segredos.preparar("conta_cliente", { acao: "senha", senha: SENHA, novaSenha: SENHA_NOVA, novaConfirmacao: SENHA_NOVA }, conta, { iteracoes: 1000 });
  assert.equal(alterada.ok, true);
  assert.equal(alterada.resposta.senha, undefined);
  assert.equal(alterada.resposta.novaSenha, undefined);
  const incorreta = await segredos.preparar("conta_cliente", { acao: "senha", senha: OUTRA_SENHA, novaSenha: SENHA_NOVA, novaConfirmacao: SENHA_NOVA }, conta, { iteracoes: 1000 });
  const rejeitada = contas.conferirSenha(mapa, BRUNO, { email: conta.email, verificador: incorreta.resposta.verificadorAtual }, agora, { config });
  assert.equal(rejeitada.ok, false);
  const autenticada = contas.conferirSenha(mapa, BRUNO, { email: conta.email, verificador: alterada.resposta.verificadorAtual }, agora, { config });
  assert.equal(autenticada.ok, true);
  mapa = contas.trocarSenha(autenticada.contas, BRUNO, alterada.resposta.credencial, agora, { config });
  const loginAntigo = await segredos.preparar("acesso", { acao: "entrar", email: conta.email, senha: SENHA }, mapa[BRUNO]);
  assert.equal(contas.conferirSenha(mapa, BRUNO, loginAntigo.resposta, agora, { config }).ok, false);
  const loginNovo = await segredos.preparar("acesso", { acao: "entrar", email: conta.email, senha: SENHA_NOVA }, mapa[BRUNO]);
  assert.equal(contas.conferirSenha(mapa, BRUNO, loginNovo.resposta, agora, { config }).ok, true);
  assert.ok(!JSON.stringify(mapa).includes(SENHA_NOVA));
});

test("cadastro profissional fica em análise; operação habilita pedidos sem verificar identidade", () => {
  const resultado = contas.cadastrarProfissional({}, "carlos", { nome: "Carlos Mendes", email: "carlos@exemplo.test", credencial: CRED, areas: ["eletricidade"], regioes: ["centro"], dias: [1, 2], periodos: ["manha"], valorBase: 180 }, agora);
  let mapa = resultado.contas;
  const id = contasDemo.contaIdDe("carlos");
  assert.equal(mapa[id].profissional.situacao, "em_analise");
  assert.equal(mapa[id].profissional.identidadeVerificada, false);
  assert.equal(contas.mudarSituacao(mapa, id, "suspenso"), mapa, "transição inválida não muda nada");
  mapa = contas.aprovarProfissional(mapa, id, { autor: "operador", em: agora });
  assert.equal(mapa[id].profissional.situacao, "aprovado");
  assert.equal(mapa[id].profissional.identidadeVerificada, false);
  const repetido = contas.cadastrarProfissional(mapa, "carlos", { nome: "Conta substituta", email: "outro@exemplo.test" }, agora);
  assert.equal(repetido.motivo, "ja_cadastrado");
  assert.equal(repetido.contas, mapa);
  mapa = contas.mudarSituacao(mapa, id, "suspenso", { autor: "operador", motivo: "revisao", em: agora + HORA });
  assert.deepEqual(mapa[id].profissional.historicoSituacao.map((item) => item.situacao), ["em_analise", "aprovado", "suspenso"]);
});

// Matriz operação x estado (13.1).
function estados(tipo) {
  const perfil = tipo === "cliente" ? "bruno" : "lia";
  const id = contasDemo.contaIdDe(perfil);
  const ativa = tipo === "cliente" ? cliente() : { [id]: contas.contaDeFabrica("lia", agora) };
  return {
    sem_conta: {},
    ativa,
    expirada: contas.expirarSessao(ativa, id, agora),
    encerrada: contas.encerrarSessao(ativa, id),
    bloqueada: { [id]: { ...contas.expirarSessao(ativa, id, agora)[id], bloqueadaAte: agora + 10 * 60 * 1000 } },
  };
}

test("guarda: operações livres nunca pedem autenticação, em qualquer estado", () => {
  for (const tipo of ["cliente", "profissional"]) {
    const id = tipo === "cliente" ? BRUNO : LIA;
    for (const [nomeEstado, mapa] of Object.entries(estados(tipo))) {
      for (const operacao of contas.OPERACOES.livres) {
        assert.deepEqual(contas.exigirSessao({ contas: mapa }, id, operacao, agora, { config }), { ok: true }, `${tipo} ${nomeEstado} ${operacao}`);
      }
    }
  }
});

test("guarda: operações protegidas exigem sessão ativa, para cliente e profissional", () => {
  for (const tipo of ["cliente", "profissional"]) {
    const id = tipo === "cliente" ? BRUNO : LIA;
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
  const deBruno = { id: "P1", clienteId: BRUNO, profissionalId: "h4" };
  const deOutro = { id: "P2", clienteId: "conta-0002", profissionalId: "h2" };
  assert.equal(contas.exigirSessao({ contas: mapa }, BRUNO, "confirmar", agora, { pedido: deBruno }).ok, true);
  assert.deepEqual(contas.exigirSessao({ contas: mapa }, BRUNO, "confirmar", agora, { pedido: deOutro }), { ok: false, motivo: "sem_permissao" });
  assert.equal(contas.exigirSessao({ contas: mapa }, LIA, "aceitar", agora, { pedido: deBruno }).ok, true);
  assert.deepEqual(contas.exigirSessao({ contas: mapa }, LIA, "aceitar", agora, { pedido: deOutro }), { ok: false, motivo: "sem_permissao" });
  assert.deepEqual(contas.exigirSessao({ contas: mapa }, BRUNO, "aceitar", agora, {}), { ok: false, motivo: "sem_permissao" }, "cliente não faz operação de profissional");
  assert.deepEqual(contas.exigirSessao({ contas: mapa }, BRUNO, "inventada", agora, {}), { ok: false, motivo: "operacao_desconhecida" });
});
