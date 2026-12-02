const test = require("node:test");
const assert = require("node:assert/strict");
const eventos = require("../public/js/negocio/eventos");
const arm = require("../public/js/armazenamento");
const store = require("../public/js/store");
const relogio = { agoraMs: () => 1800000000000, estado: () => null };

test("Origem e participante desconhecidos permanecem desconhecidos após recarga", () => {
  const s = {};
  const e = eventos.registrar(s, { tipo: "cadastro_cliente", chave: "conta-001" });
  assert.equal(e.origem, "desconhecida");
  assert.equal(e.participante, "desconhecido");
  assert.equal(eventos.registrar(s, { tipo: e.tipo, chave: e.chave }), e);
  const dados = arm.limpar({ versao: arm.VERSAO, eventos: [e, { id: "E00002", tipo: "acesso" }] });
  assert.equal(dados.eventos.length, 2);
  assert.equal(dados.eventos[1].participante, "desconhecido");
  assert.equal(dados.eventos[1].versao, null);
});

test("V6-11: o build acompanha a ocorrência e o ambiente acompanha a rodada selecionada", () => {
  const build = "local-sha256-" + "a".repeat(64);
  const sessao = {
    rodada: { runId: "RB", scenarioId: "livre", participante: "script", ambiente: "SC" },
    eventos: [{ id: "E00001", tipo: "acesso", runId: "RA" }],
  };
  const criado = eventos.registrar(sessao, { tipo: "acesso", origem: "participante", build });
  criado.relogio = "kit";
  sessao.rodada.ambiente = "PR";
  eventos.registrar(sessao, { tipo: "cadastro_cliente", build: "=formula" });
  const dados = arm.limpar({ ...sessao, versao: arm.VERSAO });
  const recarregada = store.sessaoDeDados(dados);
  const [legado, marcado, rejeitado] = recarregada.eventos;
  assert.deepEqual([legado.build, legado.runId, legado.ambiente], [null, "RA", null]);
  assert.deepEqual([marcado.build, marcado.ambiente, marcado.participante, marcado.origem, marcado.relogio],
    [build, "SC", "script", "participante", "kit"]);
  assert.deepEqual([rejeitado.build, rejeitado.ambiente], [null, "PR"]);
  const [, antiga, nova, outra] = eventos.exportarCsv(recarregada).split("\r\n");
  assert.ok(antiga.startsWith("desconhecido,RA,"));
  assert.ok(nova.startsWith(build + ",RB,"));
  assert.match(nova, /,SC,tecnica_automatizada,script,kit,/);
  assert.ok(outra.startsWith("desconhecido,RB,"));
  assert.ok(!outra.includes("formula"));
});

test("Transação abortada sem revisão persistida descarta o evento e invalida escritas dependentes", async () => {
  const backend = { salvar: async () => ({ ok: false }), reler: async () => null };
  const st = store.criarStore({ relogio, armazenamento: backend });
  const resultado = st.entrada({ tipo: "observacao", acao: "abandono" });
  assert.equal((await resultado.gravado).ok, false);
  assert.equal(st.sessao().eventos.length, 0);
});

test("CSV conserva o sal da rodada original, sinais numéricos, privacidade e perda", () => {
  const s = { rodada: { runId: "RA", scenarioId: "livre" } };
  const dados = { tipo: "reversao_comissao", pedidoId: "P1", valor: -600, email: "pessoa@example.com", contaId: "conta-1" };
  eventos.registrar(s, dados);
  const antes = eventos.exportarCsv(s);
  s.rodada.runId = "RB";
  eventos.registrar(s, dados);
  const depois = eventos.exportarCsv(s);
  assert.equal(depois.split("\r\n")[1], antes.split("\r\n")[1]);
  assert.notEqual(eventos.pseudonimo("P1", "RA"), eventos.pseudonimo("P1", "RB"));
  assert.match(depois, /,-600,/);
  assert.doesNotMatch(depois, /example.com|conta-1/);
  assert.equal(eventos.exportarCsv(s, { contaId: "outra" }).trim().split("\r\n").length, 1);
  assert.equal(eventos.celula('a,"b"\nc'), '"a,""b""\nc"');
  assert.match(eventos.celula("  =1"), /^'/);
  for (let i = 0; i < eventos.LIMITE; i++) eventos.registrar(s, { tipo: "assistencia" });
  assert.equal(s.eventosPerdidos, 2);
  assert.equal(s.eventos.length, eventos.LIMITE);
  assert.equal(arm.limpar({ versao: arm.VERSAO, ...s }).eventosPerdidos, 2);
});

test("Coorte madura e pedidos distintos no funil de simulação", () => {
  const s = { rodada: { runId: "R1", participante: "script" } };
  for (let i = 0; i < 101; i++) {
    const add = (tipo, origem = "participante") => eventos.registrar(s, { tipo, origem, pedidoId: "P"+i, emDemo: i === 100 ? 9 : 0 });
    add("pedido_criado"); add("oferta_exibida"); add("oferta_exibida");
    if (i < 60) add("pre_reserva_criada");
    if (i < 48) { add("reserva","provedor"); add("sinal_confirmado","provedor"); add("valor_aprovado"); }
  }
  const f = eventos.funil(s, { participante: "script", inicio: 0, fim: 10, observadoAte: 10, maturacaoMs: 5 });
  assert.equal(f.incompletos, 1);
  assert.deepEqual(f.reserva, { numerador: 48, denominador: 100, valor: 0.48 });
  assert.equal(f.conclusao.numerador, 0);
  assert.equal(f.etapas.acordos, 60);
  assert.equal(eventos.funil(s).oferta.valor, null);
});

test("Pro usa pessoas elegíveis, inclusive quem não viu a oferta, e vigência efetiva", () => {
  const pro = require("../public/js/negocio/assinaturas");
  const em = new Date(2026, 11, 2).getTime(), estado = { lista: {
    A: { profissionalId: "p1", ciclo: 1, pagaEm: em-2, inicio: em-2, fim: em+10, valor: 3990 },
    B: { profissionalId: "p1", ciclo: 2, pagaEm: em-1, inicio: em+10, fim: em+20, valor: 3990 }
  } };
  const r = pro.indicadores(estado, em, { elegiveis: ["p1","p2"], expostos: ["p1"] });
  assert.equal(r.conversao.valor, 0.5);
  assert.equal(r.conversaoExpostos.valor, 1);
  assert.equal(r.mrrIndicativo, 3990);
  assert.equal(r.futuros, 1);
  assert.equal(r.antecipadas, 1);
  assert.equal(r.mensalidades, 7980);
  assert.equal(pro.indicadores(estado, em).conversao.valor, null);
  const rodada = { runId: "R1", participante: "script" };
  const chave = pro.chaveCoorte(rodada, em);
  pro.observarCoorte(estado, chave, em-3, ["p1", "p2"], [{ tipo: "pro_oferta", profissionalId: "p1" }]);
  pro.observarCoorte(estado, chave, em, ["p2"], [{ tipo: "pro_ativacao", profissionalId: "p1", motivo: "primeira" }]);
  const coorte = estado.coortes[chave];
  assert.deepEqual(pro.indicadores(estado, em, coorte).conversao, r.conversao);
  assert.deepEqual(pro.indicadores(estado, em, coorte).conversaoExpostos, r.conversaoExpostos);
  assert.notEqual(pro.chaveCoorte({ ...rodada, runId: "R2" }, em), chave);
});

test("Saldo de 30, 38 ou zero após sinal de 38 concilia uma única tentativa", () => {
  const f = require("../public/js/negocio/financeiro");
  for (const [total, devolucao, repasse] of [[3000,800,2550],[3800,0,3230],[0,3800,0]]) {
    const fin = f.vazio(), em = 1800000000000;
    const partes = { pedidoId: "P1", profissionalId: "h4", clienteId: "cliente" };
    const { preReserva: h } = f.preReservar(fin, { ...partes, pagadorId: "cliente", versaoPedido: 1, em, venceEm: em+60000,
      vaga: { profissionalId: "h4", inicio: em+120000, fim: em+240000 }, composicao: f.compor({ maoDeObra: 19000 }) });
    const { cobranca: c } = f.criarCobranca(fin, { finalidade: "sinal", objetoId: "P1", pagadorId: "cliente", recebedorId: "h4",
      valor: 3800, em, venceEm: h.venceEm });
    f.solicitarPagamento(fin, { cobrancaId: c.id, pagadorId: "cliente", meio: "pix", em });
    f.eventoProvedor(fin, { id:"PV1", tipo:"pagamento_confirmado", cobrancaId:c.id, obrigacaoId:c.obrigacaoId,
      pagadorId:"cliente", valor:3800, moeda:"BRL", transacaoId:"TX1", em }, { confirmarPreReserva: () => true });
    f.eventoProvedor(fin, { id:"PV2", tipo:"liquidado", cobrancaId:c.id, em });
    const { fechamento } = f.declararFechamento(fin, { ...partes, itens: { maoDeObra:total }, em });
    assert.ok(f.aprovarFechamento(fin, { fechamentoId:fechamento.id, clienteId:"cliente", em }).ok);
    const estornos = f.devolverExcesso(fin, { pedidoId:"P1", fechamentoId:fechamento.id, autor:"cliente", em });
    assert.equal(estornos.reduce((s,e) => s+e.valor, 0), devolucao);
    for (const e of estornos) f.eventoProvedor(fin, { id:"PV3", tipo:"estorno_confirmado", estornoId:e.id, transacaoId:"TX1", valor:e.valor, em });
    f.liberarAcerto(fin,"P1",em);
    assert.equal(Object.keys(fin.cobrancas).length,1);
    assert.equal(f.repasseDoPedido(fin,"P1")?.valor || 0, repasse);
    assert.equal(f.indicadores(fin).quitadosAtuais, total ? 1 : 0);
    assert.equal(f.indicadores(fin).pagoLiquido,total);
  }
});

test("Exportação por conta nunca associa pedido reutilizado em outra rodada", () => {
  const s = { rodada: { runId: "RA" }, pedidos: [{ id: "P1", clienteId: "clienteB", profissionalId: "pB" }],
    contas: { proB: { profissional: { id: "pB" } } } };
  const evento = { tipo: "pagamento_confirmado", pedidoId: "P1" };
  eventos.registrar(s, { ...evento, valor: 15000 });
  s.rodada.runId = "RB";
  eventos.registrar(s, { ...evento, valor: 2300 });
  for (const contaId of ["clienteB","proB"]) {
    const csv = eventos.exportarCsv(s, { contaId });
    assert.match(csv, /,2300,/);
    assert.doesNotMatch(csv, /,15000,/);
  }
  assert.match(eventos.exportarCsv(s), /,15000,/);
});
