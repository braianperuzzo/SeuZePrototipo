"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const config = require("../public/js/config.js");
const clock = require("../public/js/clock.js");
const dialog = require("../public/js/dialog.js");
const cenarios = require("../public/js/cenarios.js");
const model = require("../public/js/model.js");

const QUARTA = "2026-12-02T10:00";

class Conversa {
  constructor(inicio = QUARTA) {
    this.agora = clock.interpretarRelogio(inicio);
    this.sessao = dialog.criarSessao();
    this.todas = [];
  }

  executar(entrada) {
    const resultado = dialog.responder(this.sessao, entrada, { agora: this.agora, config });
    this.sessao = resultado.sessao;
    this.ultimas = resultado.saidas;
    this.todas.push(...resultado.saidas);
    this.agora += clock.MINUTO;
    return resultado.saidas;
  }

  texto(valor, conversa = "cliente") {
    return this.executar({ tipo: "texto", texto: valor, conversa });
  }

  mensagemCom(titulo, conversa = "cliente") {
    const mensagem = [...this.sessao.mensagens].reverse().find((item) => item.conversa === conversa && item.acoes.some((acao) => acao.titulo === titulo));
    assert.ok(mensagem, `nenhuma mensagem com "${titulo}" em ${conversa}`);
    return mensagem;
  }

  tocar(titulo, conversa = "cliente", mensagem = this.mensagemCom(titulo, conversa)) {
    const acao = mensagem.acoes.find((item) => item.titulo === titulo);
    return this.executar({ tipo: "acao", mensagemId: mensagem.id, acaoId: acao.id });
  }

  pedido() {
    return this.sessao.pedidos.find((item) => item.id === this.sessao.atualId);
  }

  textos(conversa, saidas = this.ultimas) {
    return saidas.filter((item) => item.conversa === conversa && item.autor === "ze").map((item) => item.texto);
  }
}

function ateOpcoes(conversa, { problema = "Minha torneira está pingando", quando = "amanhã à tarde", regiao = "Zona Sul" } = {}) {
  conversa.texto(problema);
  conversa.texto(quando);
  conversa.texto(regiao);
  conversa.tocar("Seguir sem foto");
  conversa.tocar("Buscar profissionais");
}

function ateEnviado(conversa, nome = "Ana", opcoes) {
  ateOpcoes(conversa, opcoes);
  conversa.texto(`quero ${nome}`);
  conversa.tocar("Enviar pedido");
}

function ateReservado(conversa, nome = "Ana", opcoes) {
  ateEnviado(conversa, nome, opcoes);
  conversa.tocar("Aceitar", "profissional");
  conversa.tocar("Confirmar");
}

test("jornada completa só por texto, da saudação à avaliação", () => {
  const c = new Conversa();
  c.texto("Oi");
  assert.match(c.textos("cliente")[0], /Oi! Eu sou o Seu Zé/);
  c.texto("minha torneira está pingando");
  c.texto("amanhã à tarde");
  c.texto("zona sul");
  c.texto("sem foto");
  assert.match(c.textos("cliente").at(-1), /Confere se está tudo certo/);
  c.texto("pode buscar");
  assert.match(c.textos("cliente")[0], /^Encontrei 3 profissionais para amanhã à tarde na região Zona Sul:/);
  c.texto("a primeira");
  assert.equal(c.pedido().estado, "selected");
  c.texto("sim");
  assert.equal(c.pedido().estado, "pending");
  c.texto("aceito", "profissional");
  assert.equal(c.pedido().estado, "accepted");
  c.texto("sim");
  assert.equal(c.pedido().estado, "reserved");
  c.agora = c.pedido().vaga.inicio + 2 * 60 * clock.MINUTO;
  c.texto("concluí", "profissional");
  c.tocar("Manter R$ 180", "profissional");
  assert.equal(c.pedido().estado, "completed");
  c.texto("deu certo");
  c.texto("5");
  assert.equal(c.pedido().avaliacao, 5);
  assert.match(c.textos("cliente").at(-1), /Obrigado! Quando precisar/);
});

test("primeira mensagem com vários dados: pergunta só o que falta", () => {
  const c = new Conversa();
  c.texto("Estou no Centro e quero instalar uma luminária amanhã");
  const textos = c.textos("cliente");
  assert.equal(textos[0], "Oi! Sou o Seu Zé. Entendi: instalar luminária, serviço de eletricidade.");
  assert.equal(c.ultimas.at(-1).texto, "É só nesse ponto ou em mais lugares da casa?");
  c.tocar("Só nesse ponto");
  assert.equal(c.ultimas.at(-1).texto, "Qual período fica melhor?", "região e dia já vieram na primeira mensagem");
  c.tocar(c.ultimas.at(-1).acoes[0].titulo);
  assert.match(c.ultimas.at(-1).texto, /foto/);
  assert.equal(c.pedido().regiao, "centro");
  assert.equal(c.pedido().preferencia.dia, "2026-12-03");
  assert.equal(c.pedido().tipo, "instalacao");
});

test("como funciona e quanto custa na etapa de descrição não viram problema", () => {
  const c = new Conversa();
  c.texto("Preciso de um encanador");
  c.texto("Como funciona?");
  assert.deepEqual(c.textos("cliente").slice(0, 3), [
    "Você me conta o que precisa.",
    "Eu indico até 3 profissionais disponíveis na sua região e horário.",
    "Você escolhe, o profissional aceita e você confirma. Fazer o pedido não tem custo.",
  ]);
  assert.equal(c.pedido().problema, "");
  c.texto("Quanto custa?");
  assert.match(c.textos("cliente")[0], /O valor é combinado com o profissional/);
  assert.equal(c.pedido().problema, "");
  c.texto("cancela tudo");
  assert.equal(c.textos("cliente")[0], "Tudo bem, cancelei. Se precisar, é só chamar.");
});

test("alteração em draft com opções atualiza e refaz a busca", () => {
  const c = new Conversa();
  ateOpcoes(c);
  const versao = c.pedido().versao;
  c.texto("muda pra zona norte");
  assert.equal(c.textos("cliente")[0], "Certo, mudei para a Zona Norte.");
  assert.match(c.textos("cliente")[1], /^Encontrei .* na região Zona Norte:/);
  assert.equal(c.pedido().versao, versao + 1);
});

test("alteração em selected desfaz a escolha e refaz a busca, sem avisar profissional", () => {
  const c = new Conversa();
  ateOpcoes(c);
  c.texto("quero a Ana");
  c.texto("na verdade é sexta");
  assert.equal(c.pedido().estado, "draft");
  assert.match(c.textos("cliente")[0], /mudei para sexta.*Vou buscar de novo/);
  assert.equal(c.textos("profissional").length, 0);
});

for (const estado of ["pending", "accepted", "countered"]) {
  test(`alteração em ${estado} invalida, avisa as duas conversas e mantém o mesmo profissional primeiro`, () => {
    const c = new Conversa();
    ateEnviado(c, estado === "countered" ? "Bento" : "Ana");
    if (estado === "accepted") c.tocar("Aceitar", "profissional");
    if (estado === "countered") c.executar({ tipo: "demo", acao: "simular_resposta" });
    assert.equal(c.pedido().estado, estado);
    const versao = c.pedido().versao;
    c.texto("na verdade prefiro sexta de manhã");
    const nome = estado === "countered" ? "o Bento" : "a Ana";
    assert.equal(c.textos("cliente")[0], `Como você mudou o dia e o período, o pedido anterior para ${nome} foi cancelado. Vou buscar de novo.`);
    assert.deepEqual(c.textos("profissional"), ["O cliente alterou o pedido e esta solicitação foi cancelada."]);
    assert.equal(c.pedido().estado, "draft");
    assert.equal(c.pedido().versao, versao + 1);
    const primeiro = c.ultimas.find((item) => item.profissionalCartao);
    assert.match(primeiro.texto, /Mesmo profissional, novo horário/);
  });
}

test("reservado: pede confirmação; remarcação exige novo aceite e nova confirmação", () => {
  const c = new Conversa();
  ateReservado(c, "Lia", { regiao: "Centro" });
  c.texto("Na verdade prefiro sexta de manhã");
  assert.equal(c.textos("cliente")[0], "Mudar isso cancela a confirmação atual com a Lia e preciso pedir de novo. Quer continuar?");
  assert.equal(c.pedido().estado, "reserved");
  c.tocar("Sim, mudar");
  assert.equal(c.pedido().estado, "pending");
  assert.equal(c.pedido().remarcacao, true);
  assert.equal(c.pedido().vaga.dia, "2026-12-04");
  const template = c.ultimas.find((item) => item.tipo === "template");
  assert.equal(template.titulo, "Remarcação 🔧");
  c.tocar("Aceitar", "profissional");
  assert.equal(c.pedido().estado, "accepted");
  c.tocar("Confirmar");
  assert.equal(c.pedido().estado, "reserved");
});

test("reservado: mudar a região vira nova busca e avisa o profissional", () => {
  const c = new Conversa();
  ateReservado(c);
  c.texto("muda pra zona norte");
  c.tocar("Sim, mudar");
  assert.equal(c.pedido().estado, "draft");
  assert.deepEqual(c.textos("profissional"), ["O cliente alterou o pedido e o atendimento confirmado foi cancelado."]);
});

test("reservado: Manter como está não muda nada", () => {
  const c = new Conversa();
  ateReservado(c);
  const antes = c.pedido();
  c.texto("Na verdade prefiro sexta de manhã");
  c.tocar("Manter como está");
  assert.deepEqual(c.pedido(), antes);
});

test("ação vencida não muda o pedido, fica marcada e responde o estado", () => {
  const c = new Conversa();
  ateEnviado(c);
  c.tocar("Aceitar", "profissional");
  const confirmarAntigo = c.mensagemCom("Confirmar");
  c.texto("na verdade é sexta");
  const antes = c.pedido();
  c.tocar("Confirmar", "cliente", confirmarAntigo);
  assert.deepEqual(c.pedido(), antes);
  assert.match(c.textos("cliente")[0], /^Essa opção era de uma mensagem anterior e não vale mais\. /);
  const marcada = c.sessao.mensagens.find((item) => item.id === confirmarAntigo.id);
  assert.equal(marcada.usada, true);
  assert.equal(marcada.vencida, true);
});

test("resposta do profissional a uma versão vencida não muda nada", () => {
  const c = new Conversa();
  ateEnviado(c);
  const template = c.sessao.mensagens.find((item) => item.tipo === "template");
  c.texto("na verdade é sexta");
  const antes = c.pedido();
  c.tocar("Aceitar", "profissional", template);
  assert.deepEqual(c.textos("profissional"), ["Esse pedido foi alterado ou cancelado pelo cliente."]);
  assert.deepEqual(c.pedido(), antes);
});

test("toque duplo não duplica nada", () => {
  const c = new Conversa();
  ateOpcoes(c);
  c.texto("quero a Ana");
  const mensagem = c.mensagemCom("Enviar pedido");
  c.tocar("Enviar pedido", "cliente", mensagem);
  const total = c.sessao.mensagens.length;
  const saidas = c.tocar("Enviar pedido", "cliente", mensagem);
  assert.equal(saidas.length, 0);
  assert.equal(c.sessao.mensagens.length, total);
  assert.equal(c.sessao.mensagens.filter((item) => item.tipo === "template").length, 1);
});

test("recusa exclui o profissional e mostra as opções restantes", () => {
  const c = new Conversa();
  ateEnviado(c, "Rui");
  c.tocar("Recusar", "profissional");
  assert.equal(c.pedido().estado, "declined");
  assert.equal(c.textos("cliente")[0], "O Rui não vai conseguir atender. Separei outras opções para você:");
  const lista = c.ultimas.find((item) => item.tipo === "lista" && item.conversa === "cliente");
  assert.ok(!lista.acoes.some((item) => item.titulo === "Rui Avelar"));
  assert.ok(c.ultimas.some((item) => item.conversa === "profissional" && item.tipo === "lista"), "lista opcional de motivo");
  c.tocar(lista.acoes[0].titulo, "cliente", lista);
  assert.equal(c.pedido().estado, "selected");
});

test("outro horário: o profissional escolhe na lista e o cliente aceita direto para reserved", () => {
  const c = new Conversa();
  ateEnviado(c, "Bento");
  c.tocar("Outro horário", "profissional");
  const lista = c.ultimas.find((item) => item.tipo === "lista");
  assert.ok(lista.acoes.length >= 1 && lista.acoes.length <= 10);
  c.tocar(lista.acoes[1].titulo, "profissional", lista);
  assert.equal(c.pedido().estado, "countered");
  assert.match(c.textos("cliente")[0], /^O Bento não consegue .*, mas pode .*\. Serve\?$/);
  c.tocar("Serve, confirmar");
  assert.equal(c.pedido().estado, "reserved");
});

test("trocar profissional depois do aceite avisa o anterior e o exclui", () => {
  const c = new Conversa();
  ateEnviado(c);
  c.tocar("Aceitar", "profissional");
  c.tocar("Trocar profissional");
  assert.deepEqual(c.textos("profissional"), ["O cliente escolheu outro profissional e esta solicitação foi cancelada."]);
  const lista = c.ultimas.find((item) => item.tipo === "lista");
  assert.ok(!lista.acoes.some((item) => item.titulo === "Ana Ribeiro"));
});

test("pergunta do profissional chega ao cliente e a resposta volta", () => {
  const c = new Conversa();
  ateEnviado(c);
  c.texto("Tem estacionamento perto?", "profissional");
  assert.deepEqual(c.textos("profissional"), ["Vou perguntar ao cliente."]);
  assert.deepEqual(c.textos("cliente"), ["A Ana perguntou: Tem estacionamento perto?"]);
  c.texto("Tem vaga na rua");
  assert.deepEqual(c.textos("profissional"), ["O cliente respondeu: Tem vaga na rua"]);
  c.texto("qual o endereço?", "profissional");
  assert.equal(c.textos("profissional")[0], "O endereço vai para você depois que o cliente confirmar. Por enquanto: região Zona Sul.");
  c.texto("quanto paga?", "profissional");
  assert.match(c.textos("profissional").join(" "), /15% sobre o serviço concluído/);
});

test("mesmos valores em todas as mensagens e comissão sobre o valor final", () => {
  const c = new Conversa();
  ateReservado(c);
  const textos = c.todas.map((item) => `${item.texto} ${item.acoes.map((acao) => acao.descricao || "").join(" ")}`).join("\n");
  const cartao = c.todas.find((item) => item.profissionalCartao === "h1");
  assert.match(cartao.texto, /Estimativa de mão de obra: R\$ 180 \(ilustrativa\)/);
  assert.match(textos, /Amanhã 13:30 · R\$ 180 · ⭐ 4,8/);
  assert.match(textos, /estimativa de R\$ 180 \(ilustrativa\)/);
  assert.match(textos, /Sua estimativa cadastrada: R\$ 180/);
  assert.match(textos, /a Ana aceitou\..*Estimativa de mão de obra: R\$ 180 \(ilustrativa\)/);
  c.agora = c.pedido().vaga.inicio + 60 * clock.MINUTO;
  c.texto("terminei", "profissional");
  c.tocar("Outro valor", "profissional");
  c.texto("200", "profissional");
  assert.match(c.textos("profissional")[0], /Valor final: R\$ 200,00\. Comissão do Seu Zé \(15%\): R\$ 30,00\. Você recebe: R\$ 170,00\./);
  assert.match(c.textos("cliente").join(" "), /informado pela Ana: R\$ 200 \(simulado\)/);
  assert.doesNotMatch(c.textos("cliente").join(" "), /Comissão/);
  assert.equal(model.calcularValores(c.pedido(), config).comissao, 30);
});

test("plano Pro aparece só uma vez, depois da primeira conclusão", () => {
  const c = new Conversa();
  ateReservado(c);
  c.agora = c.pedido().vaga.inicio + clock.MINUTO;
  c.executar({ tipo: "demo", acao: "simular_resposta" });
  assert.equal(c.sessao.mensagens.filter((item) => /plano opcional/.test(item.texto)).length, 1);
  c.texto("Preciso trocar uma tomada");
  assert.equal(c.sessao.mensagens.filter((item) => /plano opcional/.test(item.texto)).length, 1);
});

test("segundo pedido com o primeiro reservado e cancelar com dois pedidos pergunta qual", () => {
  const c = new Conversa();
  ateReservado(c);
  c.texto("Quero pedir outro serviço");
  assert.match(c.textos("cliente")[0], /O atendimento com a Ana continua confirmado/);
  c.texto("preciso instalar uma prateleira");
  assert.equal(c.sessao.pedidos.length, 2);
  assert.equal(c.sessao.pedidos[0].estado, "reserved");
  c.texto("Quero cancelar");
  const lista = c.ultimas.find((item) => item.tipo === "lista");
  assert.ok(lista, "lista para escolher qual cancelar");
  assert.equal(lista.acoes.length, 2);
  c.tocar(lista.acoes[0].titulo, "cliente", lista);
  c.tocar("Sim, cancelar");
  assert.equal(c.sessao.pedidos[0].estado, "cancelled");
  assert.deepEqual(c.textos("profissional"), ["O cliente cancelou o atendimento de amanhã às 13:30."]);
  assert.equal(c.sessao.pedidos[1].estado, "draft");
});

test("emergência bloqueia busca e agendamento até a pessoa confirmar que está seguro", () => {
  const c = new Conversa();
  ateOpcoes(c);
  c.texto("está saindo fumaça da tomada");
  assert.deepEqual(c.textos("cliente"), [dialog.TEXTOS_EMERGENCIA.fogo, dialog.SEGUNDA_EMERGENCIA]);
  c.texto("quero a Ana");
  assert.equal(c.pedido().estado, "draft");
  c.tocar(c.mensagemCom("Ana Ribeiro").acoes[0].titulo, "cliente", c.mensagemCom("Ana Ribeiro"));
  assert.equal(c.pedido().estado, "draft");
  c.tocar("Já está seguro");
  c.texto("quero a Ana");
  assert.equal(c.pedido().estado, "selected");
});

test("emergência na perspectiva do profissional segue a mesma regra", () => {
  const c = new Conversa();
  ateEnviado(c);
  c.texto("cheguei e tem cheiro de gás", "profissional");
  assert.deepEqual(c.textos("profissional"), [dialog.TEXTOS_EMERGENCIA.gas, dialog.SEGUNDA_EMERGENCIA]);
  c.tocar("Aceitar", "profissional");
  assert.equal(c.pedido().estado, "pending");
});

test("serviço não atendido, atendente humano e texto com HTML", () => {
  const c = new Conversa();
  c.texto("preciso de um pintor");
  assert.equal(c.textos("cliente")[0], "Por enquanto eu atendo só hidráulica, eletricidade e pequenos reparos. Quer pedir algum desses?");
  c.texto("quero falar com um atendente");
  assert.equal(c.textos("cliente")[0], "Nesta demonstração não tenho atendente. Posso continuar te ajudando por aqui.");
  c.texto("<img src=x onerror=alert(1)>");
  const eco = c.ultimas.find((item) => item.autor === "cliente");
  assert.equal(eco.texto, "<img src=x onerror=alert(1)>");
});

test("não entendido: reformula e depois reenvia os botões, sem repetir a mesma frase", () => {
  const c = new Conversa();
  c.texto("Minha torneira está pingando");
  c.texto("blablabla");
  const primeira = c.textos("cliente")[0];
  c.texto("xyzxyz");
  const segunda = c.ultimas.find((item) => item.autor === "ze");
  assert.notEqual(segunda.texto, primeira);
  assert.equal(segunda.tipo, "botoes");
});

test("sem profissionais: alternativas reais e recuperação", () => {
  const c = new Conversa("2026-12-06T10:00");
  c.texto("a tomada da sala está sem energia");
  c.tocar("Só nesse ponto");
  c.texto("hoje à tarde");
  c.texto("Centro");
  c.tocar("Seguir sem foto");
  c.tocar("Buscar profissionais");
  assert.equal(c.textos("cliente")[0], "Não encontrei ninguém livre hoje à tarde.");
  const botoes = c.ultimas.find((item) => item.tipo === "botoes");
  assert.ok(botoes.acoes.length >= 2);
  c.tocar(botoes.acoes[0].titulo, "cliente", botoes);
  assert.match(c.textos("cliente")[0], /^Encontrei 3 profissionais/);
});

test("urgente à noite busca o horário mais cedo em qualquer período", () => {
  const c = new Conversa("2026-12-01T21:30");
  c.texto("É urgente, o cano da pia estourou e está escorrendo");
  assert.deepEqual(c.textos("cliente").slice(0, 2), ["Oi! Sou o Seu Zé. Entendi: cano vazando, serviço de hidráulica.", "Vou procurar o horário mais cedo possível."]);
  c.texto("zona leste");
  c.tocar("Seguir sem foto");
  c.tocar("Buscar profissionais");
  assert.equal(c.textos("cliente")[0], "Encontrei 3 profissionais para o horário mais cedo na região Zona Leste:");
});

test("chuveiro ambíguo pergunta antes de classificar", () => {
  const c = new Conversa();
  c.texto("chuveiro");
  assert.equal(c.ultimas.at(-1).texto, "O chuveiro não esquenta ou está vazando?");
  c.tocar("Não esquenta");
  assert.equal(c.pedido().categoria, "eletricidade");
});

test("localização: atual não deduz região; região de demonstração preenche", () => {
  const c = new Conversa();
  c.texto("Minha torneira está pingando");
  c.texto("amanhã à tarde");
  c.executar({ tipo: "localizacao", conversa: "cliente", modo: "atual", precisao: 35.4 });
  assert.equal(c.ultimas[0].local.subtitulo, "Precisão de cerca de 35 m");
  assert.equal(c.pedido().regiao, null);
  assert.equal(c.pedido().localizacaoCompartilhada, true);
  assert.match(c.textos("cliente")[0], /Recebi sua localização/);
  c.executar({ tipo: "localizacao", conversa: "cliente", modo: "regiao", regiao: "leste" });
  assert.equal(c.pedido().regiao, "leste");
  c.executar({ tipo: "localizacao_falhou" });
  assert.equal(c.textos("cliente")[0], "Não consegui pegar sua localização. Pode digitar a região ou escolher uma região de demonstração.");
});

test("foto: até 3 por pedido; depois da solicitação avisa o profissional", () => {
  const c = new Conversa();
  ateEnviado(c);
  c.executar({ tipo: "imagem", conversa: "cliente", imagem: { src: "assets/torneira.webp", alt: "Imagem ilustrativa: torneira", legenda: "Cozinha" } });
  assert.deepEqual(c.textos("profissional"), ["O cliente enviou uma foto.", "Cozinha"]);
  assert.equal(c.pedido().estado, "pending", "foto não é alteração material");
  c.executar({ tipo: "imagem", conversa: "cliente", imagem: { src: "a.svg", alt: "x" } });
  c.executar({ tipo: "imagem", conversa: "cliente", imagem: { src: "b.svg", alt: "x" } });
  c.executar({ tipo: "imagem", conversa: "cliente", imagem: { src: "c.svg", alt: "x" } });
  assert.equal(c.pedido().fotos.length, 3);
  assert.match(c.textos("cliente")[0], /máximo/);
});

test("perspectiva do profissional sem pedido", () => {
  const c = new Conversa();
  c.texto("oi", "profissional");
  assert.deepEqual(c.textos("profissional"), ["Por aqui eu te aviso quando chegar um pedido na sua região."]);
});

test("cenários montam o estado previsto", () => {
  const esperado = {
    livre: [null, null], pronto: ["draft", null], recusa: ["pending", "h3"], outro_horario: ["pending", "h5"],
    sem_profissionais: ["draft", null], cancelamento: ["reserved", "h4"], remarcacao: ["reserved", "h4"],
    urgente_noite: [null, null], emergencia: [null, null], nao_atendido: [null, null], profissional: ["pending", "h4"], pos_servico: ["reserved", "h4"],
  };
  assert.equal(cenarios.lista.length, 12);
  for (const item of cenarios.lista) {
    const montado = cenarios.montar(item.id);
    const pedido = montado.sessao.pedidos.at(-1);
    assert.deepEqual([pedido ? pedido.estado : null, pedido ? pedido.profissionalId : null], esperado[item.id], item.id);
    const horarios = montado.sessao.mensagens.map((mensagem) => mensagem.em);
    assert.deepEqual(horarios, [...horarios].sort((a, b) => a - b), `${item.id}: horários em ordem`);
    if (montado.relogio !== null) assert.ok(horarios.every((valor) => valor <= montado.relogio), `${item.id}: histórico antes do relógio`);
  }
  assert.equal(cenarios.montar("pronto").sessao.fluxo.P1.etapa, "resumo");
  assert.equal(cenarios.montar("sem_profissionais").sessao.fluxo.P1.etapa, "sem_opcoes");
  assert.equal(cenarios.montar("profissional").perspectiva, "profissional");
  assert.equal(cenarios.montar("cancelamento").rascunho, "Quero cancelar");
  const pos = cenarios.montar("pos_servico");
  assert.equal(clock.hora(pos.sessao.pedidos[0].vaga.inicio), "13:30");
  assert.ok(dialog.estadoDemo(pos.sessao, pos.relogio).simular);
});

test("cenários de recusa e outro horário respondem como previsto ao simular", () => {
  for (const [id, estado] of [["recusa", "declined"], ["outro_horario", "countered"], ["profissional", "accepted"]]) {
    const montado = cenarios.montar(id);
    const resultado = dialog.responder(montado.sessao, { tipo: "demo", acao: "simular_resposta" }, { agora: montado.relogio, config });
    assert.equal(resultado.sessao.pedidos.at(-1).estado, estado, id);
  }
});

test("todas as mensagens interativas respeitam os limites do nível A", () => {
  const sessoes = cenarios.lista.map((item) => cenarios.montar(item.id).sessao);
  const jornadas = [];
  const c = new Conversa();
  ateReservado(c);
  c.texto("Quero cancelar");
  c.texto("Quero pedir outro serviço");
  c.texto("Oi");
  jornadas.push(c.sessao);
  const d = new Conversa();
  ateEnviado(d, "Bento");
  d.tocar("Outro horário", "profissional");
  d.tocar("Recusar", "profissional", d.sessao.mensagens.find((item) => item.tipo === "template"));
  d.texto("Corrigir");
  jornadas.push(d.sessao);
  const erros = [];
  for (const sessao of [...sessoes, ...jornadas]) {
    for (const mensagem of sessao.mensagens) erros.push(...dialog.violacoesNivelA(mensagem));
    for (const mensagem of sessao.mensagens) {
      const interativos = ["botoes", "lista", "pedido_localizacao", "template"].filter((tipo) => mensagem.tipo === tipo).length;
      assert.ok(interativos <= 1);
    }
  }
  assert.deepEqual(erros, []);
});
