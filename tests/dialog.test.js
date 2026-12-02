"use strict";

/*
 * Integração sem navegador (seção 13.4): diálogo, contas, pedidos e Flows.
 * Substitui os testes de diálogo da v2, cujas etapas (resumo, foto
 * obrigatória, Enviar pedido) deixaram de existir pelas decisões D1 a D3.
 */
const assert = require("node:assert/strict");
const test = require("node:test");
const config = require("../public/js/config.js");
const clock = require("../public/js/clock.js");
const dialog = require("../public/js/dialog.js");
const store = require("../public/js/store.js");
const armazenamento = require("../public/js/armazenamento.js");
const cenarios = require("../public/js/cenarios.js");
const contasDemo = require("../public/js/data/contas-demo.js");
const nlu = require("../public/js/nlu.js");

const QUARTA = "2026-12-02T10:00";
const REFERENCIA = cenarios.REFERENCIA;
const HORA = 3600 * 1000;
/*
 * V5 (D5): credenciais de teste com verificador conhecido. A derivação PBKDF2
 * real é testada em negocio.test.js e no navegador; aqui o diálogo só compara
 * verificadores, sem ver senha. Iterações 1 só nestes testes.
 */
const CRED_TESTE = Object.freeze({ versao: 1, iteracoes: 1, sal: "c2FsLWRlLXRlc3Rl", verificador: "dmVyaWZpY2Fkb3ItdGVzdGU=" });
const REC_TESTE = Object.freeze({ versao: 1, iteracoes: 1, sal: "c2FsLXJlY3VwZXJh", verificador: "cmVjdXBlcmFjYW8tdGVzdGU=" });

class Conversa {
  constructor(inicio = QUARTA, perfil = "bruno") {
    this.agora = clock.interpretarRelogio(inicio);
    this.sessao = dialog.criarSessao();
    this.todas = [];
    this.executar({ tipo: "sistema", acao: "iniciar" });
    if (perfil !== "bruno") this.perfil(perfil);
  }

  executar(entrada) {
    const resultado = dialog.responder(this.sessao, entrada, { agora: this.agora, config, aleatorio: () => 0.4721 });
    this.sessao = resultado.sessao;
    this.ultimas = resultado.saidas;
    this.fluxo = resultado.fluxo;
    this.todas.push(...resultado.saidas.map((mensagem) => ({ ...mensagem, contexto: this.ultimoTextoCliente })));
    this.agora += clock.MINUTO;
    return resultado.saidas;
  }

  perfil(id) {
    return this.executar({ tipo: "sistema", acao: "perfil", perfil: id });
  }

  texto(valor, conversa = this.sessao.aparelho.perspectiva) {
    if (conversa === "cliente") this.ultimoTextoCliente = valor;
    return this.executar({ tipo: "texto", texto: valor, conversa });
  }

  mensagemCom(titulo, conversa = this.sessao.aparelho.perspectiva) {
    const mensagem = [...this.sessao.mensagens].reverse().find((item) => item.conversa === conversa && !item.usada && item.acoes.some((acao) => acao.titulo === titulo));
    assert.ok(mensagem, `nenhuma mensagem com "${titulo}" em ${conversa}`);
    return mensagem;
  }

  tocar(titulo, conversa = this.sessao.aparelho.perspectiva, mensagem = this.mensagemCom(titulo, conversa)) {
    const acao = mensagem.acoes.find((item) => item.titulo === titulo);
    return this.executar({ tipo: "acao", mensagemId: mensagem.id, acaoId: acao.id });
  }

  pagarSinal() {
    const sinal = Object.values(this.sessao.financeiro.cobrancas).findLast((c) => c.finalidade === "sinal" && c.objetoId === this.pedido().id && c.estado === "pendente");
    assert.ok(sinal);
    this.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: sinal.id });
    this.executar({ tipo: "provedor", evento: { id: `PV-${sinal.id}`, tipo: "pagamento_confirmado", cobrancaId: sinal.id,
      valor: sinal.valor, moeda: "BRL", pagadorId: sinal.pagadorId, obrigacaoId: sinal.obrigacaoId, transacaoId: `TX-${sinal.id}` } });
  }

  ultimoFlow() {
    return [...this.sessao.mensagens].reverse().find((item) => item.tipo === "flow");
  }

  flow(resposta, mensagem = this.ultimoFlow()) {
    return this.executar({ tipo: "flow_concluir", flowToken: mensagem.flow.token, resposta });
  }

  cadastrar(extra = {}) {
    const flow = this.ultimoFlow();
    const perfil = this.sessao.aparelho.perspectiva === "profissional" ? this.sessao.aparelho.perfilProfissional : this.sessao.aparelho.perfilCliente;
    return this.flow({
      nome: flow.flow.dadosIniciais.nome, email: `${perfil}.teste@exemplo.test`, credencial: CRED_TESTE, recuperacao: REC_TESTE,
      regiao: flow.flow.dadosIniciais.regiao || "4305108", termos: true, lembrar: false, ...extra,
    });
  }

  contaAtiva() {
    const aparelho = this.sessao.aparelho;
    return this.sessao.contas[contasDemo.contaIdDe(aparelho.perspectiva === "profissional" ? aparelho.perfilProfissional : aparelho.perfilCliente)];
  }

  // Preparação local (D5): a conta de fábrica ganha senha de teste e a sessão vence.
  expirar() {
    const conta = this.contaAtiva();
    this.sessao.contas = { ...this.sessao.contas, [conta.id]: { ...conta, credencial: CRED_TESTE } };
    return this.demo("expirar_sessao");
  }

  entrar(extra = {}, mensagem = this.ultimoFlow()) {
    return this.flow({ acao: "entrar", email: this.contaAtiva().email, verificador: CRED_TESTE.verificador, ...extra }, mensagem);
  }

  demo(acao) {
    return this.executar({ tipo: "demo", acao });
  }

  pedido() {
    const id = contasDemo.contaIdDe(this.sessao.aparelho.perfilCliente);
    return this.sessao.pedidos.find((item) => item.id === this.sessao.atualId && item.clienteId === id)
      || [...this.sessao.pedidos].reverse().find((item) => item.clienteId === id);
  }

  textos(conversa = "cliente", saidas = this.ultimas) {
    return saidas.filter((item) => item.conversa === conversa && item.autor === "ze").map((item) => item.texto);
  }

  ze(conversa = "cliente") {
    return this.sessao.mensagens.filter((item) => item.conversa === conversa && item.autor === "ze" && (conversa !== "cliente" || item.perfil === this.sessao.aparelho.perfilCliente));
  }

  // Recarrega: só o que foi gravado volta; mensagens somem.
  recarregar() {
    const guardado = armazenamento.limpar({ ...store.projecao(this.sessao, null), versao: armazenamento.VERSAO, revisao: 1 });
    this.sessao = store.sessaoDeDados(guardado);
    this.executar({ tipo: "sistema", acao: "iniciar" });
    return this;
  }
}

function aoAceite(c, nome = "Lia") {
  c.texto(REFERENCIA);
  c.tocar(`Pedir à ${nome}`);
}

function revisaoDeBrunoComElias() {
  const c = new Conversa();
  c.texto("Preciso instalar uma prateleira na sala em Caxias do Sul, amanhã à tarde");
  c.tocar("Pedir ao Elias");
  c.cadastrar({ manterConectado: true });
  c.perfil("elias");
  c.tocar("Aceitar");
  c.perfil("bruno");
  c.tocar("Negociar valor");
  c.texto("Meu orçamento é de R$ 170.");
  c.tocar("Enviar proposta");
  c.perfil("elias");
  c.tocar("Aceitar R$ 170");
  c.perfil("bruno");
  c.tocar("Seguir com a reserva");
  c.pagarSinal();
  const [sinal] = Object.values(c.sessao.financeiro.cobrancas);
  c.executar({ tipo: "provedor", evento: { tipo: "liquidado", id: "L-sinal", cobrancaId: sinal.id } });
  const pedido = c.pedido();
  assert.equal(sinal.valor, 3400);
  c.agora = pedido.vaga.fim;
  c.perfil("elias");
  c.demo("avancar_servico");
  c.tocar("Concluí");
  c.tocar("Outro valor");
  c.texto("200");
  c.tocar("Teve material");
  c.texto("60");
  c.perfil("bruno");
  c.tocar("Confirmar realização");
  assert.equal(c.mensagemCom("Solicitar revisão").tipo, "flow");
  assert.match(c.textos("profissional").join(" "), /composição de R\$ 260 ficou fora do combinado e depende de revisão/);
  const painel = () => dialog.estadoOperacao(c.sessao, c.agora, config);
  assert.equal(painel().trilhas.find(t => t.pedidoId === pedido.id).aguardaRegularizacao, true);
  assert.deepEqual(c.sessao.financeiro.lancamentos.map(l => l.tipo), ["sinal_recebido"]);
  c.recarregar();
  c.perfil("elias");
  c.executar({ tipo: "retomar", conversa: "profissional" });
  assert.match(c.textos("profissional").join(" "), /R\$ 260 aguarda revisão/);
  c.perfil("bruno");
  c.executar({ tipo: "retomar", conversa: "cliente" });
  c.tocar("Solicitar revisão");
  c.flow({ motivo: "diferente" });
  assert.equal(c.fluxo.aplicado, true);
  c.perfil("elias");
  c.recarregar();
  c.executar({ tipo: "retomar", conversa: "profissional" });
  c.tocar("Justificar valor");
  c.flow({ justificativa: "escopo" });
  assert.equal(c.fluxo.aplicado, true);
  c.perfil("bruno");
  c.recarregar();
  c.executar({ tipo: "retomar", conversa: "cliente" });
  assert.match(c.mensagemCom("Aceitar condições").texto, /Total: R\$ 260[\s\S]*Sinal confirmado: R\$ 34[\s\S]*Saldo a pagar após o aceite: R\$ 226/);
  assert.deepEqual(Object.values(c.sessao.financeiro.obrigacoes).map(o => o.valor), [3400]);
  return { c, pedido, painel };
}

test("V6-12: Bruno aceita a revisão de Elias, quita R$ 226 e avalia após recarga", () => {
  const { c, pedido, painel } = revisaoDeBrunoComElias();
  const oferta = c.mensagemCom("Aceitar condições");
  c.tocar("Aceitar condições");
  c.tocar("Aceitar condições", "cliente", oferta);
  c.recarregar();
  c.executar({ tipo: "retomar", conversa: "cliente" });
  const [inicial, revisao] = Object.values(c.sessao.financeiro.fechamentos);
  assert.equal(revisao.anteriorId, inicial.id);
  assert.equal(revisao.conclusaoEm, inicial.conclusaoEm);
  assert.equal(revisao.aceitouNovasCondicoes, true);
  assert.equal(revisao.aprovadoPor, pedido.clienteId);
  assert.equal(revisao.autorId, contasDemo.contaIdDe("elias"));
  assert.equal(c.sessao.propostas[pedido.acordoId].composicao.total, 17000);
  assert.deepEqual(revisao.composicaoAcordada, inicial.composicaoAcordada);
  assert.equal(revisao.composicaoAcordada.total, 17000);
  const [sinal, saldo] = Object.values(c.sessao.financeiro.cobrancas);
  assert.deepEqual([sinal.valor, saldo.valor, saldo.fechamentoId], [3400, 22600, revisao.id]);
  assert.equal(c.mensagemCom("Ver pagamento").cobrancaId, saldo.id);
  assert.equal(painel().casos[0].status, "resolvida");
  c.perfil("elias");
  c.executar({ tipo: "retomar", conversa: "profissional" });
  assert.match(c.textos("profissional").join(" "), /saldo: R\$ 226.*Repasse previsto: R\$ 230/);
  c.perfil("bruno");
  c.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: saldo.id });
  const confirmar = { tipo: "pagamento_confirmado", id: "P-saldo", cobrancaId: saldo.id, valor: 22600, moeda: "BRL",
    obrigacaoId: saldo.obrigacaoId, pagadorId: pedido.clienteId, transacaoId: "TX-saldo" };
  c.executar({ tipo: "provedor", evento: confirmar });
  c.executar({ tipo: "provedor", evento: { ...confirmar, id: "P-saldo-repetido" } });
  assert.deepEqual(c.sessao.financeiro.repasses, {});
  c.executar({ tipo: "provedor", evento: { tipo: "liquidado", id: "L-saldo", cobrancaId: saldo.id } });
  const [repasse] = Object.values(c.sessao.financeiro.repasses);
  assert.equal(repasse.valor, 23000);
  c.executar({ tipo: "provedor", evento: { tipo: "repasse_confirmado", id: "R-saldo", repasseId: repasse.id, valor: 23000 } });
  c.recarregar();
  c.executar({ tipo: "retomar", conversa: "cliente" });
  c.tocar("5 Excelente");
  assert.equal(c.pedido().avaliacao, 5);
  const fin = c.sessao.financeiro;
  assert.deepEqual(Object.values(fin.obrigacoes).map(o => [o.finalidade, o.valor]), [["sinal", 3400], ["saldo", 22600]]);
  for (const [tipo, valor] of Object.entries({ sinal_recebido: 3400, pagamento_recebido: 22600, comissao_reconhecida: 3000,
    comissao_recebida: 3000, obrigacao_profissional: 23000, repasse: 23000 })) {
    assert.deepEqual(fin.lancamentos.filter(l => l.tipo === tipo).map(l => l.valor), [valor], tipo);
  }
  for (const tipo of ["conclusao_fisica", "realizacao_confirmada", "sinal_confirmado", "quitacao"]) {
    assert.equal(c.sessao.eventos.filter(e => e.tipo === tipo && e.pedidoId === pedido.id).length, 1, tipo);
  }
  const trilha = painel().trilhas.find(t => t.pedidoId === pedido.id);
  assert.equal(trilha.obrigacao, "R$ 230");
  assert.equal(trilha.repasse.estado, "confirmado");
});

test("V6-12: recusa da composição de R$ 260 mantém só o sinal e permite mediação", () => {
  const { c, pedido, painel } = revisaoDeBrunoComElias();
  const oferta = c.mensagemCom("Aceitar condições");
  c.tocar("Continuo sem concordar");
  c.tocar("Aceitar condições", "cliente", oferta);
  c.recarregar();
  const caso = painel().casos[0];
  assert.equal(caso.fase, "operacao");
  c.executar({ tipo: "sistema", acao: "perspectiva", perspectiva: "operacao" });
  c.executar({ tipo: "operacao", acao: "propor_mediacao", ocorrenciaId: caso.id, versaoCaso: caso.versaoCaso, fechamentoId: caso.fechamentoId,
    maoDeObra: "200", materiais: "60", deslocamento: "0", adicionais: "0", desconto: "0", justificativa: "conciliacao" });
  assert.equal(c.fluxo.ok, true);
  c.perfil("elias");
  c.tocar("Aceitar proposta da ZeTech");
  c.perfil("bruno");
  c.tocar("Continuo sem concordar");
  c.recarregar();
  c.executar({ tipo: "retomar", conversa: "cliente" });
  assert.match(c.textos().join(" "), new RegExp(caso.protocolo));
  assert.equal(painel().casos[0].fase, "operacao");
  assert.equal(painel().trilhas.find(t => t.pedidoId === pedido.id).obrigacao, null);
  const fin = c.sessao.financeiro;
  assert.deepEqual(Object.values(fin.obrigacoes).map(o => o.valor), [3400]);
  assert.deepEqual(Object.values(fin.cobrancas).map(c => [c.finalidade, c.estado]), [["sinal", "liquidada"]]);
  assert.deepEqual(fin.lancamentos.map(l => l.tipo), ["sinal_recebido"]);
  assert.deepEqual(fin.repasses, {});
  assert.equal(fin.bloqueiosPedido[pedido.id], true);
  assert.equal(Object.values(fin.fechamentos).some(f => f.aceitouNovasCondicoes), false);
  assert.equal(c.pedido().avaliacao, null);
});

/*
 * V6-12, corretiva da revisão do valor final. Caso de referência: descarga em
 * Caxias do Sul, R$ 150 acordados com a Joana e sinal de R$ 30. A preparação
 * percorre a conversa (pedido, cadastro, negociação, sinal e conclusão); o
 * trecho corrigido usa as mesmas entradas da interface: toques nos botões e
 * conclusão ou fechamento do formulário pelo token do cartão.
 */
function descargaDeBrunoComJoana(fechamento) {
  const c = new Conversa();
  c.texto("Minha descarga está com defeito, em Caxias do Sul, amanhã à tarde");
  c.tocar("Pedir à Joana");
  c.cadastrar({ manterConectado: true });
  c.perfil("joana");
  c.tocar("Aceitar");
  c.perfil("bruno");
  c.tocar("Negociar valor");
  c.texto("Meu orçamento é de R$ 150.");
  c.tocar("Enviar proposta");
  c.perfil("joana");
  c.tocar("Aceitar R$ 150");
  c.perfil("bruno");
  c.tocar("Seguir com a reserva");
  c.pagarSinal();
  const [sinal] = Object.values(c.sessao.financeiro.cobrancas);
  c.executar({ tipo: "provedor", evento: { tipo: "liquidado", id: `L-${sinal.id}`, cobrancaId: sinal.id } });
  assert.equal(sinal.valor, 3000);
  const pedido = c.pedido();
  c.agora = pedido.vaga.fim;
  c.perfil("joana");
  c.demo("avancar_servico");
  c.tocar("Concluí");
  fechamento(c);
  c.perfil("bruno");
  return { c, pedido, sinal };
}

const foraDoAcordo = (c) => {
  c.tocar("Outro valor");
  c.texto("300");
  c.tocar("Teve material");
  c.texto("150");
};

const cartaoRevisao = (c) => c.sessao.mensagens.filter((m) => m.conversa === "cliente" && m.tipo === "flow" && m.flow.id === "contestacao_valor").at(-1);
const proMensagens = (c) => c.sessao.mensagens.filter((m) => m.conversa === "profissional").length;

test("V6-12 revisão: fechamento igual aos R$ 150 acordados mantém o caminho simples", () => {
  const { c, sinal } = descargaDeBrunoComJoana((c) => {
    c.tocar("Manter R$ 150");
    c.tocar("Só mão de obra");
  });
  const fechamento = c.mensagemCom("Está certo");
  assert.match(fechamento.texto, /Total: R\$ 150\.\nSinal confirmado: R\$ 30\. Está certo\? Ao aprovar, você também confirma que o serviço foi realizado\./);
  assert.deepEqual(fechamento.acoes.map((a) => a.titulo), ["Está certo", "Tem algo errado", "Serviço incompleto"]);
  c.tocar("Está certo");
  const fin = c.sessao.financeiro;
  assert.deepEqual(Object.values(fin.cobrancas).map((x) => [x.finalidade, x.valor]), [["sinal", 3000], ["servico", 12000]]);
  assert.equal(Object.values(fin.cobrancas)[0].id, sinal.id);
  assert.deepEqual(Object.values(c.sessao.ocorrencias || {}), []);
  assert.equal(c.sessao.mensagens.some((m) => m.tipo === "flow" && m.flow?.id === "contestacao_valor"), false);
});

test("V6-12 revisão: confirmar realização não aceita os novos valores e Solicitar revisão já é o formulário", () => {
  const { c, pedido } = descargaDeBrunoComJoana(foraDoAcordo);
  const inicial = c.mensagemCom("Confirmar realização");
  assert.deepEqual(inicial.acoes.map((a) => a.titulo), ["Confirmar realização", "Tem algo errado", "Serviço incompleto"]);
  assert.match(inicial.texto, /^A Joana informou que terminou o serviço ✅\nCombinado: R\$ 150 \(Mão de obra: R\$ 150\)\nDiferença do combinado: R\$ 300\nMão de obra: R\$ 300\nMateriais: R\$ 150\nTotal: R\$ 450\.\nSinal confirmado: R\$ 30\./);
  assert.match(inicial.texto, /precisa de revisão antes do pagamento\. Confirmar a realização registra que o serviço foi feito\. O aceite dos novos valores acontece depois da revisão\.$/);
  assert.doesNotMatch(inicial.texto, /Está certo\?|Ao aprovar/);

  c.tocar("Confirmar realização");
  assert.equal(c.pedido().estado, "completed");
  const fin = c.sessao.financeiro;
  assert.deepEqual(Object.values(fin.cobrancas).map((x) => x.finalidade), ["sinal"], "nenhuma cobrança de saldo antes da revisão aceita");
  assert.deepEqual(fin.lancamentos.map((l) => l.tipo), ["sinal_recebido"]);
  assert.equal(Object.values(fin.fechamentos)[0].aceitouNovasCondicoes, undefined);
  assert.deepEqual(Object.values(c.sessao.ocorrencias || {}), []);
  assert.match(c.textos("profissional").join(" "), /Bruno confirmou a realização do serviço\. A composição de R\$ 450 ficou fora do combinado.*Bruno ainda precisa enviar a solicitação de revisão/);

  // O cartão é o próprio formulário: um toque abre a tela de revisão, sem cartão intermediário.
  const cartao = c.mensagemCom("Solicitar revisão");
  assert.equal(cartao.tipo, "flow");
  assert.deepEqual(cartao.acoes.map((a) => a.comando.tipo), ["abrir_flow"]);
  assert.equal(cartao.flow.telaInicial, "revisao");
  assert.equal(cartao.flow.semVolta, true);
  assert.match(cartao.texto, /^Realização confirmada ✅\nO valor de R\$ 450 ficou fora do combinado \(combinado: R\$ 150\)/);
  assert.match(cartao.texto, /O sinal de R\$ 30 continua registrado no recibo RC-.+\.\nToque em Solicitar revisão para pedir à Joana que corrija ou justifique os valores\. Nada é enviado antes de Enviar solicitação\.$/);
  assert.match(cartao.flow.dadosIniciais.destino, /^A Joana vai receber esta solicitação/);
  assert.match(cartao.flow.dadosIniciais.resumo, /combinado: R\$ 150 · valor apresentado: R\$ 450/);
  assert.equal(c.sessao.mensagens.some((m) => m.conversa === "cliente" && m.acoes?.some((a) => a.titulo === "Contestar valor")), false);
  const tela = require("../public/js/data/flows.js").porId("contestacao_valor").telas.find((t) => t.id === "revisao");
  assert.equal(tela.titulo, "Solicitar revisão do valor");
  assert.equal(tela.rodape.rotulo, "Enviar solicitação");

  // Abrir e fechar sem enviar: nada é registrado nem avisado à profissional; o cartão continua disponível.
  const eventos = c.sessao.eventos.length;
  const avisos = proMensagens(c);
  c.tocar("Solicitar revisão");
  c.executar({ tipo: "flow_fechar", flowToken: cartao.flow.token });
  assert.deepEqual(c.textos(), ["A solicitação não foi enviada e a Joana não foi avisada. Quando quiser, toque em Solicitar revisão."]);
  c.executar({ tipo: "flow_fechar", flowToken: cartao.flow.token });
  assert.deepEqual(c.textos(), [], "o aviso não se repete");
  assert.deepEqual(Object.values(c.sessao.ocorrencias || {}), []);
  assert.equal(c.sessao.eventos.length, eventos);
  assert.equal(proMensagens(c), avisos);
  assert.notEqual(cartaoRevisao(c).usada, true);
  assert.equal(dialog.consultarAcoes(c.sessao, { agora: c.agora })(cartaoRevisao(c), cartaoRevisao(c).acoes[0]), true);

  // Sem motivo, o formulário aponta o campo e o estado não avança.
  c.flow({}, cartao);
  assert.deepEqual([c.fluxo.ok, c.fluxo.campo], [false, "motivo"]);
  assert.deepEqual(Object.values(c.sessao.ocorrencias || {}), []);

  // Recarga antes do envio: a retomada oferece o cartão de novo, sem abrir o formulário.
  c.recarregar();
  c.executar({ tipo: "retomar", conversa: "cliente" });
  const retomado = cartaoRevisao(c);
  assert.notEqual(retomado.flow.token, cartao.flow.token);
  assert.equal(c.fluxo ?? null, null, "a retomada não abre o formulário");
  c.perfil("joana");
  c.executar({ tipo: "retomar", conversa: "profissional" });
  assert.match(c.textos("profissional").join(" "), /R\$ 450 aguarda revisão antes da cobrança do saldo\. Bruno ainda precisa enviar a solicitação/);
  assert.equal(c.sessao.mensagens.some((m) => m.conversa === "profissional" && !m.usada && m.acoes?.some((a) => a.titulo === "Justificar valor")), false);
  c.perfil("bruno");
  c.executar({ tipo: "retomar", conversa: "cliente" });

  // Envio válido: uma ocorrência, confirmação ao cliente e ações para a profissional.
  const formulario = cartaoRevisao(c);
  c.flow({ motivo: "diferente", descricao: "Conferir mão de obra e materiais" }, formulario);
  assert.equal(c.fluxo.aplicado, true);
  const casos = Object.values(c.sessao.ocorrencias);
  assert.equal(casos.length, 1);
  assert.deepEqual([casos[0].motivo, casos[0].motivoValor, casos[0].proximoPasso], ["divergencia_valor", "diferente", "prestador"]);
  assert.equal(c.sessao.eventos.filter((e) => e.tipo === "valor_contestado" && e.pedidoId === pedido.id).length, 1);
  const eco = c.ultimas.find((m) => m.tipo === "resposta_flow");
  assert.deepEqual([eco.texto, eco.detalhe], ["Solicitação de revisão enviada ✓", "Valor diferente do combinado"]);
  assert.match(c.textos().join("\n"), /^Solicitação de revisão enviada à Joana ✅\nAgora a Joana precisa corrigir ou justificar os valores\. Depois você poderá conferir a resposta e decidir\./);
  assert.match(c.textos().join("\n"), new RegExp(`Protocolo ${casos[0].protocolo} · pedido ${pedido.id}\\.$`));
  assert.equal(c.sessao.mensagens.find((m) => m.id === formulario.id).usada, true);
  const resposta = c.sessao.mensagens.filter((m) => m.conversa === "profissional").at(-1);
  assert.deepEqual(resposta.acoes.map((a) => a.titulo), ["Corrigir valor", "Justificar valor", "Pedir ajuda à ZeTech"]);
  assert.match(resposta.texto, /^Bruno confirmou a realização e solicitou a revisão do valor\./);
  assert.match(resposta.texto, /Apresentado: R\$ 450 · Mão de obra: R\$ 300 · Materiais: R\$ 150\nDiferença: R\$ 300\nMotivo: Valor diferente do combinado\nCorrigir valor: você ajusta os itens\. Justificar valor: você mantém R\$ 450/);

  // Reenvio pelo mesmo cartão não duplica a solicitação.
  c.flow({ motivo: "diferente" }, formulario);
  assert.equal(c.fluxo.aplicado, false);
  assert.equal(Object.values(c.sessao.ocorrencias).length, 1);
  assert.equal(c.sessao.eventos.filter((e) => e.tipo === "ocorrencia_aberta").length, 1);
  c.recarregar();
  c.executar({ tipo: "retomar", conversa: "cliente" });
  assert.match(c.textos().join("\n"), /Solicitação de revisão enviada à Joana/);
  assert.equal(c.sessao.mensagens.some((m) => m.tipo === "flow" && !m.usada && m.flow.id === "contestacao_valor"), false);
});

test("V6-12 revisão: Joana justifica R$ 450, Bruno aceita, paga R$ 420 e a Joana recebe R$ 405", () => {
  const { c, pedido, sinal } = descargaDeBrunoComJoana(foraDoAcordo);
  c.tocar("Confirmar realização");
  c.flow({ motivo: "diferente" }, cartaoRevisao(c));
  const [caso] = Object.values(c.sessao.ocorrencias);

  // A profissional retoma pelo pedido depois de recarregar e trocar de perfil.
  c.perfil("joana");
  c.recarregar();
  c.executar({ tipo: "retomar", conversa: "profissional" });
  c.tocar("Justificar valor");
  const abrir = c.ultimoFlow();
  assert.equal(abrir.flow.id, "revisao_valor");
  assert.match(abrir.texto, new RegExp(`^Justificar valor · Pedido ${pedido.id} · ${caso.protocolo}\\. Valor atual: R\\$ 450\\. Você mantém R\\$ 450 e escolhe a justificativa\\. Bruno só recebe a revisão depois de Enviar revisão\\.$`));
  const previa = c.executar({ tipo: "flow_dados", flowToken: abrir.flow.token, acao: "previa_revisao", dados: { justificativa: "escopo" } });
  assert.ok(previa);
  assert.equal(c.sessao.ocorrencias[caso.id].proximoPasso, "prestador", "conferir a prévia não envia a revisão");
  c.flow({ justificativa: "escopo" }, abrir);
  assert.equal(c.fluxo.aplicado, true);
  assert.match(c.textos("profissional").join(" "), new RegExp(`Revisão enviada para Bruno ✅ Agora Bruno confere a composição de R\\$ 450 e decide\\..*protocolo ${caso.protocolo}`));

  // O cliente confere a revisão vigente, com combinado, rubricas, diferença, justificativa, sinal e saldo.
  c.perfil("bruno");
  c.recarregar();
  c.executar({ tipo: "retomar", conversa: "cliente" });
  const oferta = c.mensagemCom("Aceitar condições");
  assert.deepEqual(oferta.acoes.map((a) => a.titulo), ["Aceitar condições", "Continuo sem concordar", "Pedir ajuda"]);
  assert.equal(oferta.texto, [
    "A Joana respondeu à sua solicitação de revisão",
    "Combinado original: R$ 150 (Mão de obra: R$ 150)",
    "A Joana manteve os mesmos itens e valores.",
    "Justificativa: Valor dos itens e do serviço informados",
    "Composição revisada:",
    "Mão de obra: R$ 300",
    "Materiais: R$ 150",
    "Total: R$ 450.",
    "Diferença do combinado: R$ 300.",
    "Sinal confirmado: R$ 30.",
    "Saldo a pagar após o aceite: R$ 420.",
    "Ao tocar em Aceitar condições, você aceita esta revisão pelo total de R$ 450 e o saldo fica disponível para pagamento. Se não concordar, toque em Continuo sem concordar.",
    `Revisão 2 · protocolo ${caso.protocolo}`,
  ].join("\n"));
  assert.deepEqual(Object.values(c.sessao.financeiro.cobrancas).map((x) => x.finalidade), ["sinal"], "justificar não libera cobrança");

  c.tocar("Aceitar condições");
  assert.match(c.textos().join("\n"), /Condições da revisão aceitas ✅ O total de R\$ 450 passa a valer para este serviço\./);
  assert.match(c.textos("profissional").join(" "), /Bruno aceitou as condições da revisão de R\$ 450\. Total final: R\$ 450 · recebido líquido: R\$ 30 · saldo: R\$ 420\. Repasse previsto: R\$ 405\./);
  c.tocar("Aceitar condições", "cliente", oferta);
  const fin = c.sessao.financeiro;
  const [inicial, revisao] = Object.values(fin.fechamentos);
  assert.deepEqual([revisao.anteriorId, revisao.aceitouNovasCondicoes, revisao.aprovadoPor], [inicial.id, true, pedido.clienteId]);
  assert.equal(c.sessao.propostas[pedido.acordoId].composicao.total, 15000, "o acordo original não é reescrito");
  assert.equal(revisao.composicaoAcordada.total, 15000);
  const [mesmoSinal, saldo] = Object.values(fin.cobrancas);
  assert.equal(mesmoSinal.id, sinal.id);
  assert.deepEqual([mesmoSinal.valor, saldo.valor, saldo.fechamentoId], [3000, 42000, revisao.id]);
  assert.deepEqual(Object.values(fin.obrigacoes).map((o) => [o.finalidade, o.valor]), [["sinal", 3000], ["saldo", 42000]]);
  assert.equal(c.mensagemCom("Ver pagamento").cobrancaId, saldo.id);

  c.perfil("joana");
  c.executar({ tipo: "retomar", conversa: "profissional" });
  const retomada = c.textos("profissional").join(" ");
  assert.match(retomada, /Novas condições aceitas\. Total final: R\$ 450 · recebido líquido: R\$ 30 · saldo: R\$ 420\. Repasse previsto: R\$ 405\./);
  assert.doesNotMatch(retomada, /aguarda revisão|ainda precisa enviar/);

  c.perfil("bruno");
  c.recarregar();
  c.executar({ tipo: "retomar", conversa: "cliente" });
  assert.equal(c.mensagemCom("Ver pagamento").cobrancaId, saldo.id, "a recarga reapresenta a mesma cobrança");
  c.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: saldo.id });
  const confirmar = { tipo: "pagamento_confirmado", id: `P-${saldo.id}`, cobrancaId: saldo.id, valor: saldo.valor, moeda: "BRL",
    obrigacaoId: saldo.obrigacaoId, pagadorId: pedido.clienteId, transacaoId: `TX-${saldo.id}` };
  c.executar({ tipo: "provedor", evento: confirmar });
  c.executar({ tipo: "provedor", evento: { ...confirmar, id: `${confirmar.id}-repetido` } });
  c.executar({ tipo: "provedor", evento: { tipo: "liquidado", id: `L-${saldo.id}`, cobrancaId: saldo.id } });
  const [repasse] = Object.values(c.sessao.financeiro.repasses);
  assert.equal(repasse.valor, 40500);
  c.executar({ tipo: "provedor", evento: { tipo: "repasse_confirmado", id: `R-${repasse.id}`, repasseId: repasse.id, valor: repasse.valor } });
  c.recarregar();
  c.executar({ tipo: "retomar", conversa: "cliente" });
  c.tocar("5 Excelente");
  assert.equal(c.pedido().avaliacao, 5);
  const final = c.sessao.financeiro;
  assert.equal(Object.values(final.cobrancas).length, 2);
  for (const [tipo, valor] of Object.entries({ sinal_recebido: 3000, pagamento_recebido: 42000, comissao_reconhecida: 4500,
    comissao_recebida: 4500, obrigacao_profissional: 40500, repasse: 40500 })) {
    assert.deepEqual(final.lancamentos.filter((l) => l.tipo === tipo).map((l) => l.valor), [valor], tipo);
  }
  for (const tipo of ["conclusao_fisica", "realizacao_confirmada", "valor_contestado", "valor_justificado", "quitacao"]) {
    assert.equal(c.sessao.eventos.filter((e) => e.tipo === tipo && e.pedidoId === pedido.id).length, 1, tipo);
  }
});

test("V6-12 revisão: Tem algo errado continua sendo contestação antes da confirmação", () => {
  const { c } = descargaDeBrunoComJoana(foraDoAcordo);
  c.tocar("Tem algo errado");
  const cartao = c.mensagemCom("Contestar valor");
  assert.equal(cartao.flow.telaInicial, null);
  c.flow({ motivo: "nao_autorizado" }, cartao);
  assert.equal(c.fluxo.aplicado, true);
  assert.equal(c.pedido().estado, "reserved", "contestar não confirma a realização");
  assert.doesNotMatch(c.textos().join("\n"), /Solicitação de revisão enviada/);
  assert.match(c.textos().join("\n"), /Aguardando o prestador revisar/);
  assert.equal(c.ultimas.some((m) => m.tipo === "resposta_flow"), false);
  c.perfil("joana");
  c.executar({ tipo: "retomar", conversa: "profissional" });
  assert.match(c.textos("profissional").join(" "), /Contestado: R\$ 450[\s\S]*Motivo: Item não autorizado/);
  assert.doesNotMatch(c.textos("profissional").join(" "), /solicitou a revisão/);
});

// ---------- Jornadas de referência (5.10) ----------

test("cliente novo: mensagem de referência até a reserva confirmada pelo sinal", () => {
  const c = new Conversa();
  c.texto(REFERENCIA);
  assert.equal(c.textos()[0], "Oi! Eu sou o Seu Zé 👋");
  const opcoes = c.ultimas.find((item) => item.opcoes);
  // v4 (7.2 e 10.6): sem "(simulado)" no texto; o rodapé cobre; mensagem mais curta, no formato da especificação.
  assert.equal(opcoes.texto, [
    // V5 (D6): a cidade real aparece junto do bairro dito.
    "Achei 3 encanadores para a torneira, no Centro de Caxias do Sul, amanhã à tarde. Cadastro habilitado:",
    "",
    "*Joana Prado* ⭐ 4,7 (64) · 11 anos",
    "14:00 · R$ 175",
    "",
    "*Rui Avelar* ⭐ 4,6 (38) · 7 anos",
    "14:30 · R$ 205",
    "",
    "*Lia Nunes* ⭐ 4,9 (87) · 13 anos",
    "15:00 · R$ 190",
    "",
    "Valores: estimativa de mão de obra, sem materiais. Tocar no nome envia o pedido. O sinal confirma a reserva após o aceite.",
  ].join("\n"));
  assert.deepEqual(opcoes.acoes.map((item) => item.titulo), ["Pedir à Joana", "Pedir ao Rui", "Pedir à Lia"]);
  assert.equal(opcoes.rodape, undefined);
  assert.doesNotMatch(opcoes.texto, /simulad|fict[ií]ci/i);
  assert.doesNotMatch(opcoes.texto, /a partir de/i);
  c.tocar("Pedir à Lia");
  const flow = c.ultimoFlow();
  assert.equal(flow.texto, "Para pedir para a Lia, preciso criar sua conta. É uma tela só e já vem preenchida.");
  assert.equal(flow.acoes[0].titulo, "Fazer cadastro");
  c.cadastrar();
  assert.match(c.textos()[0], /^Pronto, Bruno\. Pedi para a Lia: amanhã às 15:00\. Vou te avisar quando ela responder\./);
  assert.equal(c.pedido().estado, "pending");
  c.demo("simular_resposta");
  assert.match(c.textos()[0], /A Lia pode te atender/);
  assert.match(c.textos()[0], /Estimativa de mão de obra: R\$ 190,00\..*sinal é de R\$ 38,00, descontado do valor final/);
  c.tocar("Seguir com a reserva");
  assert.equal(c.pedido().estado, "accepted");
  c.pagarSinal();
  assert.match(c.textos()[0], /✅ Lia Nunes, amanhã às 15:00/);
  assert.equal(c.pedido().estado, "reserved");
  assert.ok(c.ze().length <= 8, `mensagens do Seu Zé: ${c.ze().length}`);
});

test("boas-vindas e direcionamento distinguem os canais sem trocar a perspectiva", () => {
  const boasVindasCliente = new Conversa();
  boasVindasCliente.texto("Oi");
  assert.match(boasVindasCliente.textos().join(" "), /contratar um serviço para sua casa/);

  const cliente = new Conversa();
  cliente.texto("quero trabalhar como profissional");
  assert.match(cliente.textos().join(" "), /Quer oferecer os seus/);
  assert.equal(cliente.sessao.aparelho.perspectiva, "cliente");

  const contratante = new Conversa();
  contratante.texto("Preciso de um eletricista");
  assert.doesNotMatch(contratante.textos().join(" "), /Quer oferecer os seus/);
  assert.ok(contratante.textos().length > 0);

  const profissional = new Conversa();
  profissional.executar({ tipo: "sistema", acao: "perspectiva", perspectiva: "profissional" });
  profissional.texto("Oi", "profissional");
  assert.match(profissional.textos("profissional").join(" "), /Quer ver sua agenda ou seus ganhos/);
  profissional.texto("preciso arrumar uma torneira", "profissional");
  assert.match(profissional.textos("profissional").join(" "), /Quer contratar alguém para sua casa/);
  assert.equal(profissional.sessao.aparelho.perspectiva, "profissional");
});

test("V6-03: perguntas naturais distinguem ambiente, contratação, cadastro e acesso", () => {
  const cliente = new Conversa();
  for (const [pergunta, resposta] of [
    ["Preciso usar o WhatsApp?", /página.*navegador/],
    ["Preciso falar com outro número?", /página.*navegador/],
    ["Estou no canal errado?", /pedir seu serviço.*oferecer serviços/],
    ["É por aqui que eu peço um serviço?", /pedir por aqui/],
    ["Como funciona esse atendimento?", /indico.*profissionais/],
    ["Onde eu me cadastro?", /primeiro pedido.*oferecer serviços/],
    ["Qual é o canal dos prestadores?", /Seu Zé \| Prestadores/],
    ["Sou eletricista, estou no lugar certo?", /Seu Zé \| Prestadores/],
    ["Quero oferecer meus serviços.", /Seu Zé \| Prestadores/],
    ["Já sou prestador, como acesso minha conta?", /Já tenho conta/],
    ["Os profissionais de vocês são de confiança?", /avaliações.*analisa o cadastro.*não verifica identidade nem antecedentes/],
  ]) {
    cliente.texto(pergunta);
    assert.match(cliente.textos().join(" "), resposta, pergunta);
    assert.equal(cliente.sessao.aparelho.perspectiva, "cliente");
  }
  const prestador = new Conversa(QUARTA, "carlos");
  prestador.texto("Como volto para o atendimento dos clientes?");
  assert.equal(prestador.mensagemCom("Abrir Cliente").acoes[0].comando.canal, "cliente");
  prestador.texto("Já sou prestador, como acesso minha conta?");
  assert.equal(prestador.ultimoFlow().flow.id, "acesso");
  prestador.texto("Onde eu me cadastro?");
  assert.equal(prestador.ultimoFlow().flow.id, "cadastro_profissional");
});

test("recorrente com sessão válida: saudação na oferta e pré-reserva até o sinal", () => {
  const c = new Conversa(QUARTA, "mariana");
  c.texto(REFERENCIA);
  assert.equal(c.ultimas.filter((item) => item.autor === "ze" && item.conversa === "cliente").length, 1);
  assert.match(c.textos()[0], /^Oi, Mariana! Achei 3 encanadores/);
  c.tocar("Pedir à Lia");
  assert.equal(c.pedido().estado, "pending");
  c.demo("simular_resposta");
  c.tocar("Seguir com a reserva");
  assert.equal(c.pedido().estado, "accepted");
  c.pagarSinal();
  assert.equal(c.pedido().estado, "reserved");
  assert.ok(c.ze().length <= 6, `mensagens: ${c.ze().length}`);
});

test("recorrente com sessão expirada: o acesso aparece antes do envio e a conversa volta ao ponto", () => {
  const c = new Conversa(QUARTA, "mariana");
  c.expirar();
  c.texto(REFERENCIA);
  c.tocar("Pedir à Lia");
  assert.equal(c.pedido().estado, "selected", "nada é enviado sem acesso");
  assert.equal(c.ultimoFlow().texto, "Pra eu mandar o pedido para a Lia, confirme que é você. Leva poucos segundos.");
  c.entrar({ verificador: "b3V0cmEtc2VuaGE=" });
  // V5: erro genérico, sem dizer quantas tentativas restam nem se o e-mail existe.
  assert.deepEqual(c.fluxo, { ok: false, erro: "E-mail ou senha incorretos", campo: "senha" });
  c.entrar();
  assert.equal(c.fluxo.ok, true);
  assert.equal(c.pedido().estado, "pending", "comando pendente executado ao concluir");
  assert.ok(c.ultimas.some((item) => item.tipo === "resposta_flow" && item.texto === "Acesso confirmado ✓" && !/dmVyaWZpY2Fkb3I/.test(JSON.stringify(item))));
  c.demo("simular_resposta");
  c.tocar("Seguir com a reserva");
  assert.ok(c.ze().length <= 5);
});

// ---------- Exemplos da seção 7.7 ----------

test("7.7: pia entupida, chuveiro que desarma, Joana de novo, quinta não dá, faísca, olha isso, antes das 9", () => {
  let c = new Conversa();
  c.texto("minha pia tá entupida desde ontem, em curitiba, sexta qualquer hora");
  assert.match(c.ultimas.find((item) => item.opcoes).texto, /sexta/);
  c = new Conversa();
  c.texto("o chuveiro desarma o disjuntor toda vez");
  assert.equal(c.pedido().categoria, "eletricidade");
  assert.ok(!c.ultimas.some((item) => /casa toda|Sai fria/.test(JSON.stringify(item.acoes))), "sem pergunta de contexto");
  c = new Conversa(QUARTA, "mariana");
  c.texto("queria a Joana de novo, mas agora na pia do banheiro");
  c.tocar(c.ultimas.find((item) => item.tipo === "botoes").acoes[0].titulo);
  const proposta = c.ultimas.find((item) => item.opcoes);
  assert.ok(proposta, "termina numa proposta com botão");
  assert.equal(proposta.acoes[0].titulo, "Pedir à Joana");
  c = new Conversa();
  c.texto("torneira pingando no centro de caxias do sul quinta à tarde");
  c.texto("quinta não dá, pode ser sexta?");
  assert.match(c.ultimas.find((item) => item.opcoes).texto, /sexta/);
  c = new Conversa();
  c.texto("minha torneira está pingando");
  c.texto("esquece, é a tomada da sala que tá soltando faísca");
  assert.match(c.textos()[0], /Bombeiros \(193\)/);
  c = new Conversa();
  c.texto("olha isso aqui");
  assert.match(c.textos()[0], /Se puder, manda uma foto\. Se preferir, me conta o que está acontecendo\./);
  c = new Conversa();
  c.texto("torneira pingando no centro de caxias do sul amanhã");
  c.texto("tem como ser antes das 9?");
  const texto = c.textos().join(" ");
  assert.match(texto, /08:|8h/);
});

// ---------- Comando pendente e revalidação (6.2, 6.5) ----------

test("comando pendente: descartado depois do prazo e substituído pela última ação", () => {
  const c = new Conversa(QUARTA, "mariana");
  c.expirar();
  c.texto(REFERENCIA);
  c.tocar("Pedir à Joana");
  c.texto("quero a Lia");
  c.entrar();
  assert.equal(c.pedido().profissionalId, "h4", "vale só a última ação");
  const d = new Conversa(QUARTA, "mariana");
  d.expirar();
  d.texto(REFERENCIA);
  d.tocar("Pedir à Lia");
  d.agora += 31 * 60 * 1000;
  d.entrar();
  assert.equal(d.pedido().estado, "selected", "comando vencido não é executado");
  assert.match(d.textos().join(" "), /acesso confirmado/i);
});

test("revalidação: horário ocupado durante o Flow oferece o próximo horário; Flow antigo não aplica nada", () => {
  const c = new Conversa();
  c.texto(REFERENCIA);
  c.tocar("Pedir à Lia");
  const antigo = c.ultimoFlow();
  c.demo("ocupar_horario");
  const antesDoCadastro = structuredClone(c.pedido());
  assert.equal(dialog.consultarAcoes(c.sessao, { agora: c.agora })(antigo, antigo.acoes[0]), true, "a ocupação não impede a abertura do cadastro");
  c.cadastrar();
  assert.ok(c.sessao.contas[contasDemo.contaIdDe("bruno")], "cadastro válido continua criado");
  assert.match(c.textos()[0], /Enquanto você entrava, o horário das 15:00 da Lia foi ocupado\. Ela tem \d{2}:\d{2}/);
  assert.equal(c.ultimas.find((item) => item.tipo === "botoes").acoes[1].titulo, "Ver outras opções");
  assert.equal(dialog.consultarAcoes(c.sessao, { agora: c.agora })(antigo, antigo.acoes[0]), false, "o token foi consumido");
  assert.notEqual(c.pedido().estado, "pending");
  assert.deepEqual(c.pedido(), antesDoCadastro, "a vaga ocupada não muda a escolha, o estado nem a versão do pedido");
  c.tocar(c.ultimas.find((item) => item.tipo === "botoes").acoes[0].titulo);
  assert.equal(c.pedido().estado, "pending", "a nova vaga pode ser pedida após o cadastro");
  assert.notEqual(c.pedido().vaga.inicio, antesDoCadastro.vaga.inicio);
  const d = new Conversa(QUARTA, "mariana");
  d.expirar();
  d.texto(REFERENCIA);
  d.tocar("Pedir à Lia");
  const velho = d.ultimoFlow();
  d.texto("quero a Lia");
  assert.notEqual(d.ultimoFlow().flow.token, velho.flow.token);
  d.entrar({}, velho);
  assert.equal(d.textos()[0], dialog.FLOW_ANTIGO);
  assert.equal(d.pedido().estado, "selected");
});

test("V6-07: acesso legítimo após mudança do pedido descarta somente a contratação pendente", () => {
  const c = new Conversa(QUARTA, "mariana");
  c.expirar();
  c.texto(REFERENCIA);
  c.tocar("Pedir à Lia");
  const acesso = c.ultimoFlow();
  c.texto("Na verdade, o conserto é em Curitiba, amanhã à tarde.");
  const antes = negocioDaConversa(c);
  assert.ok(c.pedido().versao > antes.pendentes[c.contaAtiva().id].versaoPedido);
  assert.ok(dialog.consultarAcoes(c.sessao, { agora: c.agora })(acesso, acesso.acoes[0]));
  c.entrar({}, acesso);
  assert.equal(c.fluxo.aplicado, true);
  assert.match(c.textos().join(" "), /o pedido mudou/i);
  assert.deepEqual(negocioDaConversa(c), { ...antes, pendentes: {} });
});

test("V6-07: cadastro com estimativa divergente não envia a oferta antiga", () => {
  const c = new Conversa();
  c.texto(REFERENCIA);
  c.tocar("Pedir à Lia");
  // Mesmos ID, versão, prestador e horário. Só o valor da seleção diverge.
  const pedido = c.pedido();
  c.sessao.pedidos = c.sessao.pedidos.map(item => item.id === pedido.id ? { ...item, estimativa: item.estimativa + 100 } : item);
  const antes = negocioDaConversa(c);
  c.cadastrar();
  assert.equal(c.fluxo.aplicado, true);
  assert.ok(c.contaAtiva());
  assert.match(c.textos().join(" "), /oferta mudou.*novas opções/i);
  assert.deepEqual(negocioDaConversa(c), { ...antes, pendentes: {} });
});

test("profissional com sessão expirada aceita depois do acesso", () => {
  const c = new Conversa(QUARTA, "mariana");
  aoAceite(c);
  c.perfil("lia");
  c.expirar();
  c.tocar("Aceitar", "profissional");
  assert.equal(c.pedido.call({ sessao: c.sessao }) && c.sessao.pedidos.find((item) => item.profissionalId === "h4" && item.estado === "pending").estado, "pending");
  assert.equal(c.ultimoFlow().conversa, "profissional");
  c.entrar();
  assert.ok(c.sessao.pedidos.some((item) => item.profissionalId === "h4" && item.estado === "accepted"));
});

// ---------- Duas necessidades, agenda, retomada, isolamento ----------

test("duas necessidades geram dois pedidos em sequência, com a mesma região e o mesmo quando", () => {
  const c = new Conversa(QUARTA, "mariana");
  c.texto("preciso trocar uma tomada e consertar a descarga, em caxias do sul, sábado de manhã");
  assert.match(c.textos().join(" "), /São dois serviços: a tomada é com eletricista e a descarga com encanador\. Começo por qual\?/);
  c.tocar("Tomada");
  c.tocar("Só nesse ponto");
  const opcoes = c.ultimas.find((item) => item.opcoes);
  c.tocar(opcoes.acoes[0].titulo);
  assert.match(c.textos().join(" "), /também alguém para a descarga em Caxias do Sul, sábado/);
  c.tocar("Procurar agora");
  const segunda = c.ultimas.find((item) => item.opcoes);
  assert.ok(segunda);
  c.tocar(segunda.acoes[0].titulo);
  const enviados = c.sessao.pedidos.filter((item) => item.estado === "pending");
  assert.deepEqual(enviados.map((item) => item.problemaId).sort(), ["descarga", "tomada"]);
  assert.ok(enviados.every((item) => item.regiao === "4305108" && item.vaga.dia === "2026-12-05"));
});

test("agenda: horário com reserva não sai; pedido pendente em horário removido volta ao cliente", () => {
  const c = new Conversa(QUARTA, "mariana");
  aoAceite(c);
  c.tocar("Aceitar", "profissional");
  c.tocar("Seguir com a reserva", "cliente");
  c.pagarSinal();
  const reservado = c.pedido();
  c.texto("Minha descarga não para, sexta à tarde, no Centro", "cliente");
  const outra = c.ultimas.find((item) => item.opcoes);
  const lia = outra.acoes.find((acao) => acao.titulo === "Pedir à Lia");
  assert.ok(lia, "Lia aparece nas opções de sexta");
  c.tocar("Pedir à Lia", "cliente", outra);
  c.perfil("lia");
  c.executar({ tipo: "sistema", acao: "perspectiva", perspectiva: "profissional" });
  c.texto("minha agenda", "profissional");
  c.flow({ acao: "agenda", dias: ["1", "2", "3"], periodos: ["manha", "tarde"] });
  const aviso = c.textos("profissional").join(" ");
  assert.match(aviso, /Você tem serviço com Mariana amanhã às 15:00\. Para tirar esse horário, remarque ou cancele esse serviço antes/);
  assert.equal(c.sessao.pedidos.find((item) => item.id === reservado.id).estado, "reserved");
  const devolvido = c.sessao.pedidos.find((item) => item.problemaId === "descarga" && item.clienteId === "conta-0002");
  assert.equal(devolvido.estado, "draft");
  assert.ok(c.sessao.mensagens.some((item) => item.conversa === "cliente" && /A Lia mudou a agenda e esse horário saiu\./.test(item.texto)));
});

test("retomada depois de recarregar, para cada estado, com sessão ativa e expirada", () => {
  const casos = [
    ["selected", (c) => { c.expirar(); c.texto(REFERENCIA); c.tocar("Pedir à Lia"); c.entrar({}, c.ultimoFlow()); }, /Você estava pedindo para a Lia, amanhã às 15:00\./],
    ["pending", (c) => aoAceite(c), /está esperando a resposta dela/],
    ["countered", (c) => {
      aoAceite(c);
      c.tocar("Outro horário", "profissional");
      const lista = c.sessao.mensagens.filter((item) => item.tipo === "lista" && item.conversa === "profissional").pop();
      c.executar({ tipo: "acao", mensagemId: lista.id, acaoId: lista.acoes[0].id });
    }, /não consegue/],
    ["accepted", (c) => { aoAceite(c); c.tocar("Aceitar", "profissional"); }, /Estimativa de mão de obra: R\$ 190,00/],
    ["reserved", (c) => { aoAceite(c); c.tocar("Aceitar", "profissional"); c.tocar("Seguir com a reserva", "cliente"); c.pagarSinal(); }, /Você tem serviço confirmado com a Lia/],
  ];
  for (const [estado, preparar, padrao] of casos) {
    const c = new Conversa(QUARTA, "mariana");
    preparar(c);
    if (estado === "selected") {
      c.sessao.pedidos = c.sessao.pedidos.map((item) => (item.estado === "pending" ? { ...item } : item));
    }
    c.recarregar();
    assert.equal(c.sessao.mensagens.length, 0, "mensagens não voltam");
    c.executar({ tipo: "retomar", conversa: "cliente" });
    if (estado === "selected") continue;
    assert.equal(c.ultimas[0].texto, "As mensagens não ficam guardadas neste navegador. Retomei seus pedidos.", estado);
    assert.match(c.textos().join(" "), padrao, estado);
    const expirada = new Conversa(QUARTA, "mariana");
    preparar(expirada);
    expirada.recarregar();
    expirada.expirar();
    expirada.executar({ tipo: "retomar", conversa: "cliente" });
    assert.match(expirada.ultimoFlow().texto, /Você tem 1 pedido em andamento\. Confirme que é você para ver\./, estado);
    expirada.entrar();
    assert.match(expirada.textos().join(" "), padrao, `${estado} depois do acesso`);
  }
  const pro = new Conversa(QUARTA, "mariana");
  aoAceite(pro);
  pro.perfil("lia");
  pro.recarregar();
  pro.executar({ tipo: "retomar", conversa: "profissional" });
  assert.ok(pro.ultimas.some((item) => item.tipo === "template"), "profissional recebe o pedido de novo");
  const eventos = pro.sessao.pedidos.find((item) => item.estado === "pending").eventos.length;
  pro.executar({ tipo: "retomar", conversa: "profissional" });
  assert.equal(pro.sessao.pedidos.find((item) => item.estado === "pending").eventos.length, eventos, "retomada não cria eventos");
});

test("isolamento entre dois clientes e dois profissionais; mesmo registro nas duas perspectivas", () => {
  const c = new Conversa(QUARTA, "mariana");
  aoAceite(c, "Lia");
  const deMariana = c.pedido();
  c.perfil("bruno");
  c.texto("Minha tomada da sala está sem energia, só nesse ponto, sexta de manhã, no Centro de Caxias do Sul");
  assert.doesNotMatch(c.textos().join(" "), /Lia|torneira/);
  c.texto("como está meu pedido?");
  assert.doesNotMatch(c.textos().join(" "), /Lia/);
  const retomada = require("../public/js/retomada.js");
  const contaAna = { id: contasDemo.contaIdDe("bruno"), tipo: "cliente" };
  assert.equal(require("../public/js/pedidos.js").daConta(c.sessao.pedidos, contaAna).some((item) => item.id === deMariana.id), false);
  c.perfil("carlos");
  c.executar({ tipo: "sistema", acao: "perspectiva", perspectiva: "profissional" });
  assert.deepEqual(retomada.planejar(c.sessao, "carlos", { agora: c.agora, config }).itens, []);
  const daLia = retomada.planejar(c.sessao, "lia", { agora: c.agora, config }).itens;
  assert.deepEqual(daLia.map((item) => item.pedidoId), [deMariana.id]);
  c.perfil("lia");
  c.tocar("Aceitar", "profissional");
  c.perfil("mariana");
  assert.equal(c.sessao.pedidos.find((item) => item.id === deMariana.id).estado, "accepted", "cliente vê o mesmo estado");
});

// ---------- Fluxos da v2 que continuam ----------

test("recusa e outro horário (simulados) continuam distintos e visíveis", () => {
  const c = new Conversa(QUARTA, "mariana");
  c.texto("Minha torneira está pingando, em Garibaldi, amanhã à tarde");
  c.tocar("Pedir ao Rui");
  c.demo("simular_resposta");
  assert.match(c.textos()[0], /O Rui não vai conseguir nesse horário\. Isso acontece; olha quem tem vaga:|não pode dessa vez|não consegue/);
  const b = new Conversa(QUARTA, "mariana");
  b.texto("O cano embaixo da pia está vazando, só pingando, em Blumenau, amanhã à tarde");
  b.tocar("Pedir ao Bento");
  b.demo("simular_resposta");
  b.tocar("Aceitar horário");
  b.pagarSinal();
  assert.equal(b.pedido().estado, "reserved");
});

test("cancelamento e remarcação com confirmação; botão antigo não muda o pedido", () => {
  const c = new Conversa(QUARTA, "mariana");
  aoAceite(c);
  c.tocar("Aceitar", "profissional");
  const aceite = c.mensagemCom("Seguir com a reserva", "cliente");
  c.tocar("Seguir com a reserva", "cliente", aceite);
  c.pagarSinal();
  c.texto("Na verdade prefiro sexta de manhã", "cliente");
  c.tocar("Sim, mudar", "cliente");
  assert.equal(c.pedido().estado, "pending");
  assert.equal(c.pedido().remarcacao, true);
  const versao = c.pedido().versao;
  c.executar({ tipo: "acao", mensagemId: aceite.id, acaoId: aceite.acoes[0].id });
  assert.equal(c.pedido().versao, versao);
  c.texto("Quero cancelar", "cliente");
  c.tocar("Sim, cancelar", "cliente");
  assert.equal(c.pedido().estado, "cancelled");
  const cancelado = negocioDaConversa(c);
  c.tocar("Seguir com a reserva", "cliente", aceite);
  assert.deepEqual(negocioDaConversa(c), cancelado);
});

test("conclusão entra no histórico das duas partes uma vez; avaliação opcional acrescenta ao mesmo registro", () => {
  const c = new Conversa("2026-12-02T09:00", "mariana");
  c.texto("Minha torneira da cozinha está pingando, hoje à tarde, no Centro de Caxias do Sul");
  c.tocar("Pedir à Lia");
  c.tocar("Aceitar", "profissional");
  c.tocar("Seguir com a reserva", "cliente");
  c.pagarSinal();
  c.agora = clock.interpretarRelogio("2026-12-02T16:00");
  c.demo("simular_resposta");
  // V5 (D2): o profissional informa o valor; o pedido só conclui quando o cliente aprova.
  assert.equal(c.pedido().estado, "reserved");
  c.tocar("Está certo", "cliente");
  const concluido = c.pedido();
  assert.equal(concluido.estado, "completed");
  const pedidos = require("../public/js/pedidos.js");
  const mariana = c.sessao.contas[contasDemo.contaIdDe("mariana")];
  const lia = c.sessao.contas[contasDemo.contaIdDe("lia")];
  assert.equal(pedidos.historico(c.sessao.pedidos, mariana).filter((item) => item.id === concluido.id).length, 1);
  assert.equal(pedidos.historico(c.sessao.pedidos, lia).filter((item) => item.id === concluido.id).length, 1);
  // Pagamento de teste: a confirmação vem do evento do provedor, não do toque.
  const cobranca = Object.values(c.sessao.financeiro.cobrancas).find((item) => item.objetoId === concluido.id && item.finalidade === "servico");
  c.executar({ tipo: "pagamento", acao: "pagar", cobrancaId: cobranca.id });
  assert.equal(c.sessao.financeiro.cobrancas[cobranca.id].estado, "pendente", "pagar não confirma sozinho");
  const evento = { id: "PV1", tipo: "pagamento_confirmado", cobrancaId: cobranca.id, valor: cobranca.valor, moeda: "BRL",
    pagadorId: cobranca.pagadorId, obrigacaoId: cobranca.obrigacaoId, transacaoId: `TX-${cobranca.id}` };
  c.executar({ tipo: "provedor", evento });
  c.executar({ tipo: "provedor", evento });
  assert.equal(c.sessao.financeiro.lancamentos.filter((item) => item.tipo === "pagamento_recebido").length, 1, "evento repetido não duplica");
  c.tocar("5 Excelente", "cliente");
  assert.equal(c.pedido().avaliacao, 5);
  assert.equal(pedidos.historico(c.sessao.pedidos, mariana).filter((item) => item.id === concluido.id).length, 1);
  const ganhos = pedidos.ganhosDoMes(c.sessao.pedidos, "h4", c.agora, config);
  assert.equal(ganhos.itens.length, 4, "3 serviços de fábrica mais o concluído");
});

test("emergência: bloqueia antes da interpretação e, depois de seguro, retoma os dados dados durante o bloqueio (B10)", () => {
  const c = new Conversa();
  c.texto("Estou sentindo cheiro de gás na cozinha");
  assert.match(c.textos()[0], /193/);
  c.texto("preciso de um encanador");
  assert.match(c.textos()[0], /Por segurança/);
  assert.ok(!c.sessao.pedidos.some((item) => item.clienteId === "conta-0001" && item.categoria), "nada é buscado durante o bloqueio");
  c.texto("Já está seguro");
  assert.equal(c.pedido().categoria, "hidraulica");
  assert.match(c.textos()[0], /Que bom que está tudo seguro/);
});

test("fotos: em qualquer etapa, sem análise do conteúdo; pedem descrição quando falta o problema (D3)", () => {
  const imagem = { src: "assets/exemplos/torneira.webp", alt: "Imagem ilustrativa: torneira" };
  const c = new Conversa();
  c.executar({ tipo: "imagem", conversa: "cliente", imagem });
  assert.match(c.textos()[0], /Recebi a foto\. Para eu achar o profissional certo, me conta em uma frase o que está acontecendo\./);
  assert.doesNotMatch(c.textos()[0], /vejo|parece|identifiquei|na foto/i);
  const d = new Conversa(QUARTA, "mariana");
  aoAceite(d);
  d.executar({ tipo: "imagem", conversa: "cliente", imagem });
  assert.equal(d.pedido().fotos, 1);
  assert.match(d.textos()[0], /Recebi a foto e mostrei para a Lia/);
  d.recarregar();
  d.executar({ tipo: "retomar", conversa: "cliente" });
  assert.match(d.textos().join(" "), /1 foto enviada, não guardada no navegador/);
});

test("excluir meus dados cancela antes, avisa a outra parte e marca cliente removido", () => {
  const c = new Conversa(QUARTA, "mariana");
  aoAceite(c);
  c.texto("minha conta");
  c.flow({ acao: "excluir", entendi: true });
  const id = contasDemo.contaIdDe("mariana");
  assert.equal(c.sessao.contas[id], undefined);
  const pedido = c.sessao.pedidos.find((item) => item.profissionalId === "h4" && item.clienteRemovido);
  assert.equal(pedido.estado, "cancelled");
  assert.ok(c.sessao.mensagens.some((item) => item.conversa === "profissional" && /excluiu os dados/.test(item.texto)));
});

test("perguntas do profissional respondidas pelo próprio pedido; endereço só depois da confirmação", () => {
  const c = new Conversa(QUARTA, "mariana");
  aoAceite(c);
  c.perfil("lia");
  c.texto("é urgente?", "profissional");
  assert.match(c.textos("profissional")[0], /Urgência: não/);
  c.texto("qual o bairro?", "profissional");
  assert.match(c.textos("profissional")[0], /É no Centro de Caxias do Sul/);
  c.texto("qual o endereço?", "profissional");
  assert.match(c.textos("profissional")[0], /depois que a reserva estiver confirmada/);
  const template = c.sessao.mensagens.find((item) => item.tipo === "template");
  assert.match(template.texto, /^Torneira pingando, reparo\nCidade: Caxias do Sul\/RS · bairro Centro\nQuando: amanhã às 15:00\nUrgência: não\nFotos: nenhuma/);
  assert.match(template.texto, /Pode ser bom confirmar: tipo de torneira \(parede ou bancada\)\./);
  assert.doesNotMatch(template.texto, /preciso de um encanador/i, "B6: nunca a mensagem bruta");
});

test("profissional novo: cadastro em análise, aprovação simulada e pedido para ele", () => {
  const c = new Conversa(QUARTA, "carlos");
  c.texto("quero trabalhar com vocês", "profissional");
  assert.equal(c.ultimoFlow().texto, "Que bom! São 4 telas rápidas: seus dados, o que você faz, onde e quando, e valor.");
  c.flow({ nome: "Carlos Mendes", areas: ["eletricidade"], especialidades: ["tomadas"], regioes: ["4305108"], dias: ["1", "2", "3", "4", "5", "6"], periodos: ["manha", "tarde"], valorBase: 150, termos: true, email: "carlos.teste@exemplo.test", credencial: CRED_TESTE, recuperacao: REC_TESTE });
  assert.match(c.textos("profissional")[0], /Cadastro recebido, Carlos\. A equipe da ZeTech vai revisar seus dados antes de liberar pedidos\. Para acompanhar, pergunte como está seu cadastro\./);
  c.perfil("bruno");
  c.texto("Minha tomada da sala está sem energia, só nesse ponto, sexta de manhã, no Centro de Caxias do Sul");
  assert.doesNotMatch(JSON.stringify(c.ultimas), /Carlos/, "em análise não aparece");
  c.perfil("carlos");
  c.demo("aprovar_cadastro");
  // v4 (N4 com o ajuste do responsável): a aprovação vem assinada pela equipe da ZeTech.
  assert.match(c.textos("profissional")[0], /^\*Equipe ZeTech\*\nOi, Carlos! Conferimos seus dados e seu cadastro foi aprovado/);
  c.perfil("mariana");
  c.texto("Minha tomada da cozinha não funciona, só nesse ponto, sexta de manhã, no Centro de Caxias do Sul");
  const opcoes = c.ultimas.find((item) => item.opcoes);
  assert.ok(opcoes.acoes.some((acao) => acao.titulo === "Pedir ao Carlos"), "aprovado aparece nas buscas");
  c.tocar("Pedir ao Carlos");
  assert.ok(c.sessao.mensagens.some((item) => item.tipo === "template" && item.profissionalId === "p0003"));
});

// ---------- Limites e qualidade das mensagens ----------

const PROIBIDAS = /solicita[cç][aã]o registrada|\bprotocolo\b|\bstatus\b|\bticket\b|\bcategoria\b|\bespecialidade\b|requisi[cç][aã]o|cadastro efetuado com sucesso|a partir de|^(Entendi|Perfeito|Ótimo)!/i;

function todasAsMensagens() {
  const conversas = [];
  const roteiros = [
    (c) => { c.texto(REFERENCIA); c.tocar("Pedir à Lia"); c.cadastrar(); c.demo("simular_resposta"); c.tocar("Seguir com a reserva"); },
    (c) => { c.perfil("mariana"); c.texto("Oi"); c.texto("preciso de um encanador"); c.texto("torneira"); c.texto("em Caxias do Sul, sexta de manhã"); c.texto("me fala mais da Joana"); c.texto("o mais barato"); },
    (c) => { c.texto("o chuveiro está com problema"); c.texto("sai fria"); c.texto("centro de caxias do sul, sábado"); c.texto("vocês fazem pintura?"); c.texto("quanto custa?"); c.texto("como funciona?"); },
    (c) => { c.texto("o cano estourou, está escorrendo sem parar, no centro de caxias do sul"); c.tocar("Sem parar"); },
    (c) => { c.texto("preciso trocar uma tomada e consertar a descarga, em caxias do sul, sábado de manhã"); c.tocar("Descarga"); },
    (c) => { c.perfil("mariana"); c.texto("qual foi o último serviço que pedi?"); c.texto("minha conta"); },
    (c) => { c.perfil("carlos"); c.texto("oi", "profissional"); c.texto("qual a comissão?", "profissional"); },
  ];
  for (const roteiro of roteiros) {
    const c = new Conversa();
    try {
      roteiro(c);
    } catch {
      // Um roteiro que muda por variação de texto ainda contribui com as mensagens já emitidas.
    }
    conversas.push(c);
  }
  return conversas;
}

test("toda mensagem interativa e todo botão de Flow respeitam o nível A", () => {
  for (const c of todasAsMensagens()) {
    for (const mensagem of c.sessao.mensagens) assert.deepEqual(dialog.violacoesNivelA(mensagem), [], mensagem.texto);
  }
  for (const id of cenarios.lista.map((item) => item.id)) {
    for (const mensagem of cenarios.montar(id, { agoraReal: clock.interpretarRelogio(QUARTA) }).sessao.mensagens) {
      assert.deepEqual(dialog.violacoesNivelA(mensagem), [], `${id}: ${mensagem.texto}`);
    }
  }
});

test("qualidade das mensagens: tamanho, expressões proibidas, travessão e eco do cliente", () => {
  // V5 (D6): nome de cidade repetido é confirmação do lugar, não eco; fica fora da comparação.
  const catalogo = require("../public/js/data/catalogo.js");
  const cidades = new Set(catalogo.ordemRegioes.flatMap((id) => catalogo.regioes[id].sinonimos.join(" ").split(" ")));
  const normal = (texto) => nlu.normalizar(texto).split(" ").filter((palavra) => palavra && !cidades.has(palavra));
  for (const c of todasAsMensagens()) {
    for (const mensagem of c.todas.filter((item) => item.autor === "ze")) {
      const texto = mensagem.texto || "";
      assert.doesNotMatch(texto, /—/, texto);
      assert.doesNotMatch(texto, PROIBIDAS, texto);
      if (!mensagem.longa && mensagem.tipo !== "template") {
        assert.ok(texto.length <= 320, `mais de 320 caracteres: ${texto}`);
        assert.ok(texto.split("\n").length <= 3, `mais de 3 linhas: ${texto}`);
      }
      if (mensagem.contexto && mensagem.conversa === "cliente") {
        const cliente = normal(mensagem.contexto);
        const seu = ` ${normal(texto).join(" ")} `;
        for (let i = 0; i + 6 <= cliente.length; i += 1) {
          const trecho = cliente.slice(i, i + 6).join(" ");
          assert.ok(!seu.includes(` ${trecho} `), `eco de 6 palavras: "${trecho}" em "${texto}"`);
        }
      }
      // A mensagem de opções segue o formato da seção 5.4, com uma estrela por profissional.
      if (!mensagem.opcoes && (texto.match(/\p{Extended_Pictographic}/gu) || []).length > 1) assert.fail(`mais de um emoji: ${texto}`);
    }
  }
});

test("tabela de reescrita da seção 5.1 vira regressão", () => {
  let c = new Conversa();
  c.texto("Preciso trocar um chuveiro que queimou. Moro em Bento Gonçalves, pode ser sábado de manhã?");
  assert.ok(c.ultimas.some((item) => item.opcoes), "chuveiro queimado segue direto às opções");
  assert.ok(!c.textos().some((texto) => /me conta um pouco mais/i.test(texto)));
  c = new Conversa();
  c.texto("preciso de um eletricista");
  assert.match(c.textos().join(" "), /É uma tomada, um interruptor ou falta luz em algum lugar\?/);
  assert.doesNotMatch(c.textos().join(" "), /Pode descrever melhor/);
  c = new Conversa();
  c.texto("Preciso de um encanador para consertar uma torneira que está pingando no Centro de Caxias do Sul amanhã à tarde.");
  assert.match(c.textos().join(" "), /Achei 3 encanadores para a torneira, no Centro de Caxias do Sul, amanhã à tarde/);
  c.tocar("Pedir à Lia");
  c.cadastrar();
  assert.doesNotMatch(c.textos().join(" "), /Sua solicitação foi enviada/);
  assert.match(c.textos().join(" "), /Pedi para a Lia|pedi para a Lia/);
  const r = new Conversa(QUARTA, "mariana");
  r.texto("Minha torneira está pingando, em Garibaldi, amanhã à tarde");
  r.tocar("Pedir ao Rui");
  r.demo("simular_resposta");
  assert.doesNotMatch(r.textos().join(" "), /recusou a solicitação/);
});

test("cenários montam o estado previsto", () => {
  const agoraReal = clock.interpretarRelogio(QUARTA);
  const estado = (id) => cenarios.montar(id, { agoraReal });
  assert.equal(estado("recusa").sessao.pedidos.find((item) => item.profissionalId === "h3").estado, "pending");
  assert.equal(estado("outro_horario").sessao.pedidos.find((item) => item.profissionalId === "h5").estado, "pending");
  assert.equal(estado("cancelamento").sessao.pedidos.find((item) => item.profissionalId === "h4" && item.estado === "reserved").vaga.dia, "2026-12-03");
  // V5 (D7): sessão vencida no relógio real (prazo no passado), não mais "criada há 25 h" no relógio da demonstração.
  assert.equal(require("../public/js/contas.js").estadoSessao(estado("sessao_expirada").sessao.contas["conta-0002"], clock.interpretarRelogio(QUARTA), config), "expirada");
  assert.equal(estado("lia_expirada").perspectiva, "profissional");
  assert.equal(estado("profissional_novo").sessao.aparelho.perfilProfissional, "carlos");
  // v4 (seção 12): o pós-serviço principal já vem concluído, com avaliação e "Tive um problema"; o estado da v3 virou "conclusao".
  assert.equal(estado("conclusao").sessao.pedidos.find((item) => item.estado === "reserved").vaga.hora, "13:30");
  const posServico = estado("pos_servico").sessao;
  // V5 (D2): no pós-serviço, a Lia já informou o valor; falta a Mariana conferir (ou contestar).
  assert.equal(posServico.pedidos.find((item) => item.profissionalId === "h4" && item.vaga && item.vaga.hora === "13:30").estado, "reserved");
  assert.ok(posServico.mensagens.some((mensagem) => mensagem.acoes.some((acao) => acao.titulo === "Tem algo errado")));
  assert.match(estado("retomada").sessao.mensagens.at(-1).texto, /recarregue a página/);
  for (const cenario of cenarios.lista) assert.ok(estado(cenario.id), cenario.id);
});

function negocioDaConversa(c) {
  const { pedidos, agenda, financeiro, propostas, aparelho } = c.sessao;
  return structuredClone({ pedidos, agenda, financeiro, propostas, pendentes: aparelho.pendentes });
}

test("V6-07: agenda e opções substituídas invalidam somente o botão afetado", () => {
  const c = new Conversa(QUARTA, "mariana");
  c.texto(REFERENCIA);
  const oferta = c.mensagemCom("Pedir à Lia");
  const lia = oferta.acoes.find(a => a.titulo === "Pedir à Lia");
  const joana = oferta.acoes.find(a => a.titulo === "Pedir à Joana");
  function disponivel(acao) {
    return dialog.consultarAcoes(c.sessao, { agora: c.agora, config })(oferta, acao);
  }
  c.perfil("otavio");
  const outroPerfil = negocioDaConversa(c);
  c.tocar(lia.titulo, "cliente", oferta);
  assert.deepEqual(negocioDaConversa(c), outroPerfil);
  c.perfil("mariana");
  assert.ok(disponivel(lia) && disponivel(joana));
  c.sessao.agenda.ocupadas.push(lia.comando.vaga);
  assert.equal(disponivel(lia), false);
  assert.equal(disponivel(joana), true);
  const antes = negocioDaConversa(c);
  c.tocar(lia.titulo, "cliente", oferta);
  assert.deepEqual(negocioDaConversa(c), antes);
  assert.match(c.textos().join(" "), /não está mais disponível/);
  c.sessao.agenda.ocupadas.pop();
  // Mesmo pedido e versão, mas essa vaga saiu das opções apresentadas.
  const fluxo = c.sessao.fluxo[oferta.vinculo.pedidoId];
  fluxo.opcoes = fluxo.opcoes.filter(o => o.profissionalId !== lia.comando.profissionalId);
  const substituida = negocioDaConversa(c);
  assert.equal(disponivel(lia), false);
  c.tocar(lia.titulo, "cliente", oferta);
  assert.deepEqual(negocioDaConversa(c), substituida);
  c.tocar(joana.titulo, "cliente", oferta);
  assert.equal(c.pedido().estado, "pending");
  assert.equal(c.pedido().profissionalId, joana.comando.profissionalId);
});

test("V6-07: vaga de remarcação ocupada durante o acesso preserva o pedido e sua reserva anterior", () => {
  const c = new Conversa(QUARTA, "mariana");
  aoAceite(c);
  c.tocar("Aceitar", "profissional");
  c.tocar("Seguir com a reserva", "cliente");
  c.pagarSinal();
  const original = c.pedido().vaga.inicio;
  c.texto("Na verdade prefiro sexta de manhã", "cliente");
  c.tocar("Sim, mudar", "cliente");
  c.tocar("Aceitar", "profissional");
  c.expirar();
  c.tocar("Seguir com a reserva", "cliente");
  assert.equal(c.ultimoFlow().conversa, "cliente");
  const pedido = structuredClone(c.pedido());
  assert.equal(pedido.reservaAnterior.vaga.inicio, original);
  c.sessao.agenda.ocupadas.push({ profissionalId: pedido.profissionalId, inicio: pedido.vaga.inicio });
  const antes = negocioDaConversa(c);
  c.entrar();
  assert.deepEqual(c.pedido(), pedido);
  assert.deepEqual(c.sessao.agenda, antes.agenda);
  assert.deepEqual(c.sessao.financeiro, antes.financeiro);
  assert.deepEqual(c.sessao.propostas, antes.propostas);
  assert.match(c.textos().join(" "), /reserva anterior continua confirmada/i);
});

test("V6-07: município, histórico sanitizado, recarga e continuação do SIM-C04", () => {
  const c = new Conversa(QUARTA, "otavio");
  c.texto("Minha torneira está pingando no Centro de Curitiba, amanhã à tarde.");
  const oferta = c.mensagemCom("Pedir ao Paulo");
  const id = c.pedido().id;
  c.texto("Na verdade, o conserto é em São José dos Pinhais, amanhã à tarde.");
  assert.equal(c.pedido().regiao, "4125506");
  assert.ok(c.pedido().versao > oferta.vinculo.versao);
  const antes = negocioDaConversa(c);
  c.tocar("Pedir ao Paulo", "cliente", oferta);
  assert.deepEqual(negocioDaConversa(c), antes);
  c.recarregar();
  c.executar({ tipo: "retomar", conversa: "cliente" });
  const historica = c.mensagemCom("Pedir ao Paulo");
  assert.equal(historica.historica, true);
  assert.notEqual(historica.id, oferta.id);
  assert.equal(c.pedido().id, id);
  assert.equal(c.pedido().regiao, "4125506");
  const recarregado = negocioDaConversa(c);
  for (const antiga of [oferta, historica]) c.tocar("Pedir ao Paulo", "cliente", antiga);
  assert.deepEqual(negocioDaConversa(c), recarregado);
  c.texto("Na verdade, em Curitiba amanhã à tarde");
  c.tocar("Pedir ao Paulo");
  assert.equal(c.pedido().estado, "pending");
  assert.equal(c.pedido().id, id);
});

test("V6-07: formulário de um pedido não confirma outro nem uma versão superada", () => {
  const c = new Conversa(QUARTA, "mariana");
  aoAceite(c);
  c.tocar("Aceitar", "profissional");
  const pedido = c.pedido();
  c.texto("Minha conta");
  const formulario = c.ultimoFlow();
  const vinculo = { pedidoId: pedido.id, estado: pedido.estado, versao: pedido.versao };
  const antes = negocioDaConversa(c);
  for (const alteracao of [{ versao: pedido.versao - 1 }, { pedidoId: "inexistente" }, { estado: "reserved" }]) {
    c.flow({ acao: "texto", texto: "confirmar", vinculoPedido: { ...vinculo, ...alteracao } }, formulario);
    assert.equal(c.fluxo.aplicado, false);
    assert.deepEqual(negocioDaConversa(c), antes);
  }
  c.flow({ acao: "texto", texto: "confirmar", vinculoPedido: vinculo }, formulario);
  assert.equal(c.pedido().estado, "accepted");
  c.pagarSinal();
  assert.equal(c.pedido().estado, "reserved");
  const reservado = negocioDaConversa(c);
  c.flow({ acao: "texto", texto: "confirmar", vinculoPedido: vinculo }, formulario);
  assert.deepEqual(negocioDaConversa(c), reservado);
});

test("V6-07: bairro informado sem município pede cidade quando o serviço já é conhecido", () => {
  const c = new Conversa();
  c.texto("Minha torneira da cozinha está pingando, amanhã à tarde");
  c.texto("estou no bairro Velha");
  assert.equal(c.pedido().regiao, null);
  assert.equal(c.pedido().bairro, "Velha");
  assert.match(c.textos().join(" "), /qual cidade/i);
});

test("V6-07: o acesso aberto não executa uma escolha substituída em outra aba", () => {
  const c = new Conversa(QUARTA, "mariana");
  c.expirar();
  c.texto(REFERENCIA);
  c.tocar("Pedir à Lia");
  const acesso = c.ultimoFlow();
  const outra = dialog.responder(c.sessao, { tipo: "texto", texto: "quero a Joana", conversa: "cliente" }, { agora: c.agora });
  // A atualização recebida conserva os formulários locais e substitui a decisão compartilhada.
  c.sessao.aparelho.pendentes = outra.sessao.aparelho.pendentes;
  c.sessao.pedidos = outra.sessao.pedidos;
  const antes = negocioDaConversa(c);
  assert.equal(dialog.consultarAcoes(c.sessao, { agora: c.agora })(acesso, acesso.acoes[0]), false);
  c.entrar({}, acesso);
  assert.equal(c.fluxo.aplicado, false);
  assert.deepEqual(negocioDaConversa(c), antes);
});

// D12c (OBS-E06-01, SIM-C10): continuação depois de uma busca sem oferta.
const RIO_DOS_CEDROS = "4214706";
const TIMBO = "4218202";

function semOfertaEmRioDosCedros() {
  const c = new Conversa(QUARTA, "helena");
  c.texto("Minha torneira está pingando em Rio dos Cedros, amanhã à tarde.");
  const pedido = c.pedido();
  assert.equal(pedido.estado, "draft");
  assert.equal(pedido.categoria, "hidraulica");
  assert.equal(pedido.problemaId, "torneira");
  assert.equal(pedido.regiao, RIO_DOS_CEDROS);
  assert.ok(!c.ultimas.some((m) => m.acoes.some((a) => /^Pedir (à|ao) /.test(a.titulo))), "sem encanador elegível");
  return { c, pedido };
}

function botoesDePedir(c) {
  return c.ultimas.flatMap((m) => m.acoes.map((a) => a.titulo)).filter((titulo) => /^Pedir (à|ao) /.test(titulo));
}

test("D12c: continuar depois da busca sem oferta mantém torneira, hidráulica e Rio dos Cedros", () => {
  const { c, pedido } = semOfertaEmRioDosCedros();
  const antes = negocioDaConversa(c);
  const eventos = c.sessao.eventos.length;
  for (const frase of ["O conserto continua em Rio dos Cedros. O que posso fazer?", "Ainda preciso do conserto da torneira.", "O que eu faço agora?"]) {
    c.texto(frase);
    const texto = c.textos().join(" ");
    assert.doesNotMatch(texto, /cortina|Marta/i, frase);
    assert.match(texto, /Seu pedido continua para a torneira em Rio dos Cedros, amanhã à tarde\./, frase);
    assert.match(texto, /Ainda não enviei a ninguém e nada foi cobrado\./, frase);
    assert.match(texto, /não tenho profissional de hidráulica cadastrado em Rio dos Cedros/, frase);
    assert.match(texto, /Timbó/, "a cobertura vizinha vem do cadastro");
    assert.deepEqual(botoesDePedir(c), [], frase);
    assert.equal(c.pedido().id, pedido.id, frase);
    assert.deepEqual(negocioDaConversa(c), antes, `${frase}: pedido, agenda, financeiro e propostas sem mudança`);
    assert.equal(c.sessao.eventos.length, eventos, `${frase}: nenhum evento novo, nem outro sem_oferta`);
  }
  assert.ok(!c.sessao.eventos.some((e) => e.tipo === "oferta_exibida"));
});

test("D12c: mudar só o horário ou a cidade preserva o serviço", () => {
  const { c, pedido } = semOfertaEmRioDosCedros();
  c.texto("Pode ser sexta de manhã?");
  assert.equal(c.pedido().id, pedido.id);
  assert.equal(c.pedido().problemaId, "torneira");
  assert.equal(c.pedido().regiao, RIO_DOS_CEDROS);
  assert.deepEqual([c.pedido().preferencia.dia, c.pedido().preferencia.periodo], ["2026-12-04", "manha"]);
  assert.deepEqual(botoesDePedir(c), []);
  c.texto("E em Timbó?");
  assert.equal(c.pedido().id, pedido.id);
  assert.equal(c.pedido().categoria, "hidraulica");
  assert.equal(c.pedido().problemaId, "torneira");
  assert.equal(c.pedido().regiao, TIMBO);
  assert.equal(c.pedido().estado, "draft", "mostrar opções não envia o pedido");
  assert.ok(botoesDePedir(c).length > 0, "Timbó tem encanador cadastrado");
  assert.deepEqual(Object.keys(c.sessao.financeiro.cobrancas), []);
});

test("D12c: outro serviço sem marca de troca pede confirmação; manter preserva e trocar segue o caminho existente", () => {
  const { c, pedido } = semOfertaEmRioDosCedros();
  const antes = negocioDaConversa(c);
  c.texto("E a cortina?");
  assert.match(c.textos().join(" "), /Seu pedido atual é para a torneira em Rio dos Cedros\. Você quer trocar para a cortina ou manter o pedido atual\?/);
  assert.deepEqual(c.ultimas.flatMap((m) => m.acoes.map((a) => a.titulo)), ["Trocar o serviço", "Manter o atual"]);
  assert.deepEqual(negocioDaConversa(c), antes, "a pergunta não troca nem cria pedido");
  c.tocar("Manter o atual");
  assert.match(c.textos().join(" "), /Tudo bem, mantive o pedido para a torneira em Rio dos Cedros\./);
  assert.deepEqual(negocioDaConversa(c), antes);
  assert.deepEqual(botoesDePedir(c), []);

  c.texto("Quero instalar uma cortina.");
  assert.deepEqual(negocioDaConversa(c), antes);
  c.tocar("Trocar o serviço");
  assert.match(c.textos().join(" "), /deixei a torneira de lado; agora é a cortina/);
  const novo = c.pedido();
  assert.notEqual(novo.id, pedido.id);
  assert.equal(novo.categoria, "reparos");
  assert.equal(novo.problemaId, "cortina");
  assert.equal(novo.regiao, RIO_DOS_CEDROS, "a cidade é herdada");
  assert.deepEqual([novo.preferencia.dia, novo.preferencia.periodo], ["2026-12-03", "tarde"], "o horário é herdado");
  assert.equal(novo.estado, "draft", "a troca só mostra opções");
  assert.equal(c.sessao.pedidos.find((p) => p.id === pedido.id).estado, "cancelled", "o rascunho anterior sai");
  assert.deepEqual(Object.keys(c.sessao.financeiro.cobrancas), []);
});

test("D12c: troca explícita continua direta e a resposta por texto também confirma", () => {
  const direta = semOfertaEmRioDosCedros();
  direta.c.texto("Esquece a torneira, quero instalar uma cortina.");
  assert.match(direta.c.textos().join(" "), /deixei a torneira de lado; agora é a cortina/);
  assert.equal(direta.c.pedido().problemaId, "cortina");
  assert.ok(!direta.c.ultimas.some((m) => m.acoes.some((a) => a.titulo === "Trocar o serviço")));

  const texto = semOfertaEmRioDosCedros();
  texto.c.texto("E a cortina?");
  texto.c.texto("não");
  assert.equal(texto.c.pedido().id, texto.pedido.id);
  assert.equal(texto.c.pedido().problemaId, "torneira");
  texto.c.texto("E a cortina?");
  texto.c.texto("sim");
  assert.equal(texto.c.pedido().problemaId, "cortina");
});

test("D12c: com pedido já enviado, outro serviço continua abrindo pedido separado", () => {
  const c = new Conversa(QUARTA, "mariana");
  c.texto(REFERENCIA);
  c.tocar("Pedir à Lia");
  const enviado = c.pedido();
  assert.equal(enviado.estado, "pending");
  c.texto("quero instalar uma cortina");
  assert.ok(!c.ultimas.some((m) => m.acoes.some((a) => a.titulo === "Trocar o serviço")), "a confirmação vale só para rascunho");
  const original = c.sessao.pedidos.find((p) => p.id === enviado.id);
  assert.equal(original.estado, "pending");
  assert.equal(original.problemaId, enviado.problemaId);
});
