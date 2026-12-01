"use strict";

/*
 * Persistência local transacional da V5 (D5). Substitui os testes da V4
 * sobre localStorage (chave seuze.v4, evento storage), que deixou de ser o
 * armazenamento: agora é IndexedDB com conferência de revisão. Os testes
 * rodam no backend em memória, que tem a mesma semântica de compare-and-set;
 * o backend IndexedDB é exercitado no navegador (tests/browser).
 */
const assert = require("node:assert/strict");
const test = require("node:test");
const armazenamento = require("../public/js/armazenamento.js");
const contas = require("../public/js/contas.js");
const clock = require("../public/js/clock.js");
const config = require("../public/js/config.js");
const store = require("../public/js/store.js");

const agora = clock.interpretarRelogio("2026-12-02T10:00");
const CRED = Object.freeze({ versao: 1, iteracoes: 1, sal: "c2FsLWRlLXRlc3Rl", verificador: "dmVyaWZpY2Fkb3ItdGVzdGU=" });

function dados() {
  return {
    aparelho: { perfilCliente: "bruno", perfilProfissional: "lia", perspectiva: "cliente", relogio: { modo: "url", origem: String(agora), agoraMs: agora, deslocamentoMs: 0 }, pendentes: {}, materializados: ["bruno"], seq: { pedido: 1 }, tema: "escuro", atendimentoId: null },
    contas: contas.cadastrarCliente({}, "bruno", { nome: "Bruno Teste", email: "bruno@exemplo.test", regiao: "centro", credencial: CRED }, agora).contas,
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

// Canal falso no lugar do BroadcastChannel: entrega a mensagem às outras abas.
function rede() {
  const canais = [];
  return () => {
    const canal = { onmessage: null, postMessage(mensagem) { for (const outro of canais) if (outro !== canal && outro.onmessage) outro.onmessage({ data: mensagem }); } };
    canais.push(canal);
    return canal;
  };
}

const semV4 = { lerV4: () => null, apagarV4: () => {} };

test("grava e lê a rodada ativa com revisão crescente; nenhuma chave fora do esquema", async () => {
  const backend = armazenamento.backendMemoria();
  const um = await armazenamento.criarArmazenamento({ backend, canal: null, abaId: "abaA", ...semV4 });
  assert.equal(um.disponivel, false, "backend em memória não conta como persistente");
  await um.carregar();
  assert.equal((await um.salvar(dados())).revisao, 1);
  assert.equal((await um.salvar(dados())).revisao, 2);
  const outro = await armazenamento.criarArmazenamento({ backend, canal: null, abaId: "abaB", ...semV4 });
  const { dados: lido } = await outro.carregar();
  assert.equal(lido.revisao, 2);
  assert.equal(lido.pedidos.P1.estado, "pending");
  assert.equal(lido.aparelho.tema, "escuro");
  assert.equal(lido.contas["conta-0001"].email, "bruno@exemplo.test");
  assert.deepEqual(Object.keys(lido).sort(), [...armazenamento.CHAVES_RAIZ].sort());
});

test("campos proibidos e texto livre são descartados: senha, código, mensagens, coordenadas, mídia, comentários", () => {
  const base = dados();
  const conta = base.contas["conta-0001"];
  const sujo = {
    ...base, versao: armazenamento.VERSAO,
    mensagens: [{ texto: "oi" }], senha: "teste2026x",
    contas: { "conta-0001": { ...conta, senha: "teste2026x", codigoRecuperacao: "K7QP-2M9X-4R", credencial: { ...CRED, senha: "teste2026x" } } },
    pedidos: { P1: { ...base.pedidos.P1, latitude: -29.16, longitude: -51.17, descricao: "texto livre", imagem: "blob:abc", audio: "blob:def" } },
    ocorrencias: { O0001: { id: "O0001", protocolo: "ZT-2612-0001", pedidoId: "P1", autorId: "conta-0001", motivo: "atraso", status: "aberta", descricao: "texto livre da pessoa", abertaEm: agora } },
    avaliacoes: { VP1: { id: "VP1", pedidoId: "P1", profissionalId: "h4", nota: 5, comentario: "texto livre", criadaEm: agora } },
  };
  const limpo = armazenamento.limpar(sujo);
  const texto = JSON.stringify(limpo);
  for (const proibido of ["teste2026x", "K7QP", "texto livre", "blob:", "-29.16", "latitude", "mensagens", "comentario", "descricao"]) {
    assert.ok(!texto.includes(proibido), proibido);
  }
  assert.deepEqual(limpo.contas["conta-0001"].credencial, CRED, "credencial só com versão, iterações, sal e verificador");
  assert.equal(limpo.ocorrencias.O0001.protocolo, "ZT-2612-0001");
  assert.equal(limpo.avaliacoes.VP1.nota, 5);
  const convidado = armazenamento.limpar({ ...base, versao: armazenamento.VERSAO, contas: { "conta-0001": { ...conta, convidado: true, credencial: null } } });
  assert.deepEqual(convidado.contas, {}, "conta de convidado nunca é gravada");
});

test("tema: só claro, escuro ou automático; sem preferência é automático", () => {
  for (const tema of ["claro", "escuro", "auto"]) assert.equal(armazenamento.limpar({ ...dados(), versao: armazenamento.VERSAO, aparelho: { ...dados().aparelho, tema } }).aparelho.tema, tema);
  assert.equal(armazenamento.limpar({ ...dados(), versao: armazenamento.VERSAO, aparelho: { ...dados().aparelho, tema: "roxo" } }).aparelho.tema, "auto");
});

test("dado corrompido ou de versão desconhecida é descartado com segurança", async () => {
  assert.equal(armazenamento.limpar(null), null);
  assert.equal(armazenamento.limpar([]), null);
  assert.equal(armazenamento.limpar({ ...dados(), versao: 99 }), null);
  const backend = armazenamento.backendMemoria();
  await backend.gravar("R0001", 0, { versao: 99, lixo: true });
  const arm = await armazenamento.criarArmazenamento({ backend, canal: null, ...semV4 });
  const lido = await arm.carregar();
  assert.equal(lido.dados, null);
  assert.equal(lido.descartado, true);
});

test("sem IndexedDB, cai para memória e avisa (disponivel = false), sem erro", async () => {
  const arm = await armazenamento.criarArmazenamento({ canal: null, abaId: "abaA", ...semV4 });
  assert.equal(arm.disponivel, false);
  assert.equal(arm.tipo, "memoria");
  await arm.carregar();
  assert.equal((await arm.salvar(dados())).ok, true);
});

test("duas abas: a gravação com revisão antiga é recusada e devolve o estado da outra; o aviso chega pelo canal", async () => {
  const backend = armazenamento.backendMemoria();
  const canal = rede();
  const a = await armazenamento.criarArmazenamento({ backend, canal: canal(), abaId: "abaA", ...semV4 });
  const b = await armazenamento.criarArmazenamento({ backend, canal: canal(), abaId: "abaB", ...semV4 });
  await a.carregar();
  await b.carregar();
  const avisos = [];
  b.aoOutraAba((mensagem) => avisos.push(mensagem.revisao));
  const deA = dados();
  deA.pedidos.P1.estado = "accepted";
  assert.equal((await a.salvar(deA)).ok, true);
  assert.deepEqual(avisos, [1], "a outra aba é avisada");
  const deB = dados();
  deB.pedidos.P1.estado = "cancelled";
  const conflito = await b.salvar(deB);
  assert.equal(conflito.conflito, true, "B não sobrescreve A em silêncio");
  assert.equal(conflito.atual.pedidos.P1.estado, "accepted");
  await b.reler();
  assert.equal((await b.salvar(deB)).ok, true, "depois de reler, B grava em cima da revisão atual");
});

test("store: a saída só aparece depois da gravação; conflito carrega o estado da outra aba", async () => {
  const backend = armazenamento.backendMemoria();
  const relogio = clock.criarRelogio(() => agora);
  const a = await armazenamento.criarArmazenamento({ backend, canal: null, abaId: "abaA", ...semV4 });
  const b = await armazenamento.criarArmazenamento({ backend, canal: null, abaId: "abaB", ...semV4 });
  const storeA = store.criarStore({ relogio, config, armazenamento: a, carregado: await a.carregar() });
  const storeB = store.criarStore({ relogio, config, armazenamento: b, carregado: await b.carregar() });
  await storeA.gravado();
  await storeB.gravado();
  let conflitos = 0;
  storeB.aoConflito(() => { conflitos += 1; });
  const resultado = storeA.entrada({ tipo: "sistema", acao: "tema", tema: "escuro" });
  assert.ok(resultado.gravado && typeof resultado.gravado.then === "function");
  assert.equal((await resultado.gravado).ok, true);
  storeB.entrada({ tipo: "sistema", acao: "tema", tema: "claro" });
  const obsoleta = storeB.entrada({ tipo: "sistema", acao: "tema", tema: "auto" });
  assert.equal((await obsoleta.gravado).conflito, true);
  assert.equal((await a.reler()).aparelho.tema, "escuro");
  assert.equal(conflitos, 1);
  assert.equal(storeB.sessao().aparelho.tema, "escuro", "B passa a ver o que A gravou");
});

test("migração da V4: só reservas e concluídos, marcados; sem PIN, contas, cobranças ou avaliações retroativas", async () => {
  const v4 = {
    versao: 1, revisao: 7,
    aparelho: { tema: "claro", seq: { pedido: 3 } },
    contas: { "conta-0002": { id: "conta-0002", tipo: "cliente", perfilDemo: "mariana", nome: "Mariana Alves", pinDemonstracao: "2580" } },
    pedidos: {
      P1: { ...dados().pedidos.P1, id: "P1", estado: "completed", valorFinal: 190, avaliacao: 5 },
      P2: { ...dados().pedidos.P1, id: "P2", estado: "reserved" },
      P3: { ...dados().pedidos.P1, id: "P3", estado: "pending" },
    },
  };
  let apagada = false;
  const backend = armazenamento.backendMemoria();
  const arm = await armazenamento.criarArmazenamento({ backend, canal: null, lerV4: () => v4, apagarV4: () => { apagada = true; } });
  const { dados: lido, migrado } = await arm.carregar();
  assert.equal(migrado, true);
  assert.equal(apagada, true, "a origem só é apagada depois de gravar e conferir");
  assert.deepEqual(Object.keys(lido.pedidos).sort(), ["P1", "P2"]);
  assert.equal(lido.pedidos.P1.historicoV4, true);
  assert.equal(lido.pedidos.P1.avaliacao, null, "nenhuma avaliação retroativa");
  assert.equal(lido.pedidos.P1.valorFinal, null);
  assert.deepEqual(lido.contas, {}, "contas e PIN da V4 não vêm junto");
  assert.doesNotMatch(JSON.stringify(lido), /2580/);
  assert.deepEqual(lido.financeiro.cobrancas, {});
  assert.deepEqual(lido.financeiro.lancamentos, []);
  assert.deepEqual(lido.assinaturas.lista, {});
  assert.equal(lido.aparelho.tema, "claro");
  assert.equal(lido.avisos.migracaoV4, true);
  // Migração interrompida (gravação falha): a origem fica intacta.
  let apagadaDeNovo = false;
  const quebrado = { ...armazenamento.backendMemoria(), async gravar() { return { ok: false }; }, async ler() { return null; } };
  const arm2 = await armazenamento.criarArmazenamento({ backend: quebrado, canal: null, lerV4: () => v4, apagarV4: () => { apagadaDeNovo = true; } });
  const parcial = await arm2.carregar();
  assert.equal(parcial.migrado, false);
  assert.equal(apagadaDeNovo, false, "sem conferência, a chave da V4 não é apagada");
});

test("rodadas por ambiente: restaurar apaga só a ativa; encerrar teste apaga todas e a chave da V4", async () => {
  const backend = armazenamento.backendMemoria();
  let v4Apagada = false;
  const arm = await armazenamento.criarArmazenamento({ backend, canal: null, lerV4: () => null, apagarV4: () => { v4Apagada = true; } });
  await arm.carregar();
  await arm.salvar(dados());
  await arm.usarRodada("RS-0001");
  await arm.carregar();
  await arm.salvar(dados());
  assert.deepEqual((await arm.rodadas()).sort(), ["R0001", "RS-0001"]);
  await arm.apagar();
  assert.deepEqual(await arm.rodadas(), ["R0001"], "só a rodada ativa saiu");
  await arm.apagarTudo();
  assert.deepEqual(await arm.rodadas(), []);
  assert.equal(arm.runId, armazenamento.RODADA_PADRAO);
  assert.equal(v4Apagada, true);
});

test("V6-04: rascunhos isolados por rodada e perfil, inclusive com armazenamento bloqueado", async (t) => {
  for (const bloqueado of [false, true]) {
    await t.test(bloqueado ? "somente memória" : "armazenamento disponível", async () => {
      const anterior = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
      const local = Object.create({
        getItem(chave) { return this[chave] ?? null; },
        setItem(chave, valor) { this[chave] = valor; },
        removeItem(chave) { delete this[chave]; },
      });
      Object.defineProperty(globalThis, "sessionStorage", { configurable: true, get() {
        if (bloqueado) throw new Error("armazenamento bloqueado");
        return local;
      } });
      try {
        const arm = await armazenamento.criarArmazenamento({ backend: armazenamento.backendMemoria(), canal: null });
        const relogio = { agoraMs: () => agora, estado: () => null, reiniciar() {} };
        const app = store.criarStore({ config, relogio, armazenamento: arm, carregado: await arm.carregar() });
        const rodada = app.sessao().rodada.runId;
        const livre = arm.rascunhoProfissional(rodada, "prestador");
        const carlos = arm.rascunhoProfissional(rodada, "carlos");
        const outra = arm.rascunhoProfissional("OUTRA", "prestador");
        const escolhas = { areas: ["eletricidade"], valorBase: "150" };
        livre.salvar({ ...escolhas, nome: "Nome Fictício", email: "exemplo@exemplo.test", senha: "teste", confirmacao: "teste", codigo: "teste" });
        assert.deepEqual(livre.ler(), { ...escolhas, nome: "Nome Fictício", email: "exemplo@exemplo.test" });
        assert.deepEqual(carlos.ler(), {});
        assert.deepEqual(outra.ler(), {});
        if (!bloqueado) assert.deepEqual(Object.values(local).filter(v => v.startsWith("{")).map(JSON.parse), [escolhas]);
        carlos.salvar({ valorBase: "123" });
        outra.salvar({ valorBase: "110" });
        livre.limpar();
        assert.deepEqual(livre.ler(), {});
        assert.equal(carlos.ler().valorBase, "123");
        await app.restaurar();
        assert.deepEqual(carlos.ler(), {});
        assert.equal(outra.ler().valorBase, "110");
        await app.encerrarTeste();
        assert.deepEqual(outra.ler(), {});
      } finally {
        if (anterior) Object.defineProperty(globalThis, "sessionStorage", anterior);
        else delete globalThis.sessionStorage;
      }
    });
  }
});

test("A11: repetir o cenário cria rodada persistente própria com o cenário nos eventos", async () => {
  const cenarios = require("../public/js/cenarios.js");
  const agora = clock.interpretarRelogio("2026-12-02T10:00");
  const backend = armazenamento.backendMemoria();
  const arm = await armazenamento.criarArmazenamento({ backend, canal: null });
  const relogio = { agoraMs: () => agora, estado: () => null };
  const sessao = store.criarStore({ relogio, config, armazenamento: arm, carregado: await arm.carregar() });
  const montar = () => cenarios.montar("profissional_recebido", { config, agoraReal: agora, rodada: { ambiente: "SC", participante: "ia", modo: "moderado" } }).sessao;
  const primeira = montar();
  const segunda = montar();
  assert.notEqual(primeira.rodada.runId, segunda.rodada.runId);
  assert.equal(segunda.rodada.ambiente, "SC");
  assert.equal(segunda.rodada.participante, "ia");
  assert.ok(segunda.eventos.length > 0 && segunda.eventos.every(e => e.runId === segunda.rodada.runId && e.scenarioId === "profissional_recebido"));
  await sessao.carregar(primeira);
  await sessao.carregar(segunda);
  assert.ok((await arm.rodadas()).includes(primeira.rodada.runId));
  assert.equal((await arm.reler()).rodada.runId, segunda.rodada.runId);
});

test("nomes antigos de fábrica são atualizados sem substituir contas, sessões ou personalizações", () => {
  for (const [id, antigo] of [["helena", "Helena Krause"], ["otavio", "Otávio Lemos"], ["ana", "Ana Ribeiro"], ["rita", "Rita Souto"]]) {
    const atual = contas.contaDeFabrica(id, agora);
    const base = armazenamento.limparConta(atual);
    const legado = { ...atual, nome: antigo };
    assert.deepEqual(armazenamento.limparConta(legado), base);
    assert.deepEqual(armazenamento.limparConta(base), base);
    assert.equal(armazenamento.limparConta({ ...legado, dadosDigitados: true }).nome, antigo);
    assert.equal(armazenamento.limparConta({ ...legado, fabrica: false }).nome, antigo);
    assert.equal(armazenamento.limparConta({ ...legado, nome: "Helena Souza" }).nome, "Helena Souza");
  }
});

test("primeiro acesso preserva participante desconhecido e preserva o identificador ao recarregar", async () => {
  const relogio = { agoraMs: () => agora, realMs: () => agora, estado: () => null };
  const arm = await armazenamento.criarArmazenamento({ backend: armazenamento.backendMemoria(), canal: null, lerV4: () => null });
  const primeira = store.criarStore({ relogio, armazenamento: arm, carregado: await arm.carregar() });
  const rodada = primeira.sessao().rodada;
  assert.equal(rodada.participante, "desconhecido");
  assert.equal(rodada.scenarioId, "livre");
  assert.match(rodada.runId, /^R-/);
  assert.notEqual(store.criarStore({ relogio }).sessao().rodada.runId, rodada.runId);
  await primeira.gravado();
  const recarga = store.criarStore({ relogio, armazenamento: arm, carregado: await arm.carregar() });
  assert.equal(recarga.sessao().rodada.runId, rodada.runId);
});
