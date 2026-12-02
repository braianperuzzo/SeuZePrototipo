"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const config = require("../public/js/config.js");
const clock = require("../public/js/clock.js");
const catalogo = require("../public/js/data/catalogo.js");
const profissionais = require("../public/js/data/profissionais.js");
const agenda = require("../public/js/agenda.js");
const model = require("../public/js/model.js");

const em = (texto) => clock.interpretarRelogio(texto);
const lista = profissionais.lista;
const contexto = (agora, extra = {}) => ({ agora, config, profissionais: lista, catalogo, ...extra });
const pedido = (dados) => model.criarPedido("p1", dados);
const categorias = catalogo.ordemCategorias;
const regioes = catalogo.ordemRegioes;
// V5 (D6): regiões são municípios reais; os testes de seleção usam as cidades principais dos recortes.
const CAXIAS = "4305108";
const TIMBO = "4218202";
const CURITIBA = "4106902";
const RIO_DOS_CEDROS = "4214706";
const PRINCIPAIS = [CAXIAS, TIMBO, CURITIBA];

test("Capacidade conta uma vez o mesmo horário oferecido em duas cidades", () => {
  const agora = em("2026-12-05T07:00");
  const profissional = { ...lista[0], ativo: true, regioes: [TIMBO, CAXIAS], agenda: { 6: ["12:00"] } };
  const ctx = contexto(agora, { profissionais: [profissional] });
  const local = agenda.capacidade(ctx, { municipioId: TIMBO });
  assert.ok(local.vagasUnicas > 0);
  assert.deepEqual(agenda.capacidade(ctx), local);
  assert.equal(local.ativosComVaga, 1);
  assert.equal(agenda.capacidade(ctx, { municipioId: CURITIBA }).vagasUnicas, 0);
});

test("V6-09: M08 usa a cidade da vaga e dá precedência ao feriado fictício sem contornar bloqueios", () => {
  const sabado = "2026-12-05";
  const regras = { sabado: { modo: "acrescimo", valor: 2000 }, domingo: { modo: "indisponivel" }, feriado: { modo: "acrescimo", valor: 3000 } };
  assert.deepEqual(agenda.condicaoDaData(sabado, TIMBO, regras), { disponivel: true, classeData: "feriado", sabado: true, domingo: false, feriado: "ficticio", acrescimoData: 3000 });
  assert.equal(agenda.condicaoDaData(sabado, CAXIAS, regras).acrescimoData, 2000);
  assert.equal(agenda.condicaoDaData(sabado, CAXIAS, regras).feriado, "desconhecido");
  assert.equal(agenda.condicaoDaData("2026-12-06", TIMBO, regras).disponivel, false);
  assert.equal(agenda.condicaoDaData(sabado, TIMBO, { ...regras, sabado: { modo: "indisponivel" } }).disponivel, false);
  const pessoa = { id: "h1", agenda: { 6: ["09:00"], 0: ["09:00"] }, datasEspeciais: regras };
  const agora = em("2026-12-05T07:00");
  const [vaga] = agenda.gerarVagas(pessoa, agora, config, [], TIMBO);
  assert.equal(vaga.acrescimoData, 3000);
  const disponiveis = agenda.gerarVagas(pessoa, agora, config, [vaga], TIMBO);
  assert.ok(!disponiveis.some((v) => [sabado, "2026-12-06"].includes(v.dia)));
  const financeiro = require("../public/js/negocio/financeiro.js");
  const c = financeiro.comporOrcamento(19000, { materiais: 6000 }, vaga);
  assert.deepEqual([c.base, c.total, financeiro.valorSinal(c), c.comissao, c.liquido], [22000, 28000, 4400, 3300, 24700]);
});

function nomes(opcoes) {
  return opcoes.map((opcao) => profissionais.porId(opcao.profissionalId).nome);
}

test("M08: feriado normal substitui o adicional semanal e domingo pode ter adicional próprio", () => {
  const regras = { sabado: { modo: "acrescimo", valor: 2000 }, domingo: { modo: "acrescimo", valor: 1800 }, feriado: { modo: "normal" } };
  const profissional = { id: "h1", agenda: { 6: ["09:00"], 0: ["09:00"] }, datasEspeciais: regras };
  const vagas = agenda.gerarVagas(profissional, em("2026-12-05T07:00"), config, [], TIMBO);
  const sabado = vagas.find(v => v.dia === "2026-12-05");
  const domingo = vagas.find(v => v.dia === "2026-12-06");
  assert.deepEqual([sabado.classeData, sabado.acrescimoData], ["feriado", 0]);
  assert.deepEqual([domingo.classeData, domingo.acrescimoData], ["domingo", 1800]);
  regras.feriado = { modo: "indisponivel" };
  assert.ok(!agenda.gerarVagas(profissional, em("2026-12-05T07:00"), config, [], TIMBO).some(v => v.dia === sabado.dia));
});

/*
 * V5 (D6): a V4 tinha 3 profissionais por zona fictícia e categoria. Com
 * cidades reais, a cobertura é desigual de propósito (percursos 1 a 10):
 * cada cidade principal tem ao menos um por categoria, Caxias do Sul tem
 * três encanadores e Rio dos Cedros nenhum. Ninguém atende fora das 15 cidades.
 */
test("dados: 18 ativos e 1 inativo, 6 por categoria, cobertura por cidade real", () => {
  assert.equal(lista.filter((item) => item.ativo).length, 18);
  assert.deepEqual(lista.filter((item) => !item.ativo).map((item) => item.nome), ["Nilo Vaz"]);
  const atendem = (categoria, cidade) => lista.filter((item) => item.ativo && item.categoria === categoria && item.regioes.includes(cidade)).length;
  for (const categoria of categorias) {
    const ativos = lista.filter((item) => item.ativo && item.categoria === categoria);
    assert.equal(ativos.length, 6);
    for (const cidade of PRINCIPAIS) assert.ok(atendem(categoria, cidade) >= 1, `${categoria} ${cidade}`);
  }
  assert.equal(atendem("hidraulica", CAXIAS), 3);
  assert.equal(atendem("hidraulica", RIO_DOS_CEDROS), 0, "cidade reconhecida sem profissional");
  for (const item of lista) assert.ok(item.regioes.every((cidade) => regioes.includes(cidade)), item.nome);
  const precos = lista.filter((item) => item.ativo).map((item) => item.precoReferencia);
  assert.ok(precos.every((valor) => Number.isInteger(valor) && valor >= 150 && valor <= 230));
  const media = precos.reduce((soma, valor) => soma + valor, 0) / precos.length;
  assert.ok(Math.abs(media - 190) <= 5, `média ${media}`);
  for (const item of lista) {
    assert.ok(item.avaliacaoSimulada >= 4.5 && item.avaliacaoSimulada <= 4.9);
    assert.ok(item.servicosSimulados >= 20 && item.servicosSimulados <= 120);
    assert.ok(item.regioes.length >= 1 && item.regioes.length <= 3);
  }
  const respostas = (resposta) => lista.filter((item) => item.respostaSimulada === resposta).map((item) => item.nome);
  assert.deepEqual(respostas("recusa"), ["Rui Avelar", "Ivo Melo", "Hugo Paiva"]);
  assert.deepEqual(respostas("outro_horario"), ["Bento Reis", "Davi Lacerda", "Sara Toledo"]);
});

test("agenda semanal: manhã e tarde nos dias úteis, sábado reduzido, domingo vazio", () => {
  for (const item of lista.filter((pessoa) => pessoa.ativo)) {
    for (let dia = 1; dia <= 5; dia += 1) {
      const horarios = item.agenda[dia].map(clock.minutos);
      assert.ok(horarios.some((valor) => valor >= 480 && valor <= 660), `${item.nome} manhã ${dia}`);
      assert.ok(horarios.some((valor) => valor >= 810 && valor <= 1020), `${item.nome} tarde ${dia}`);
    }
    assert.equal(item.agenda[0].length, 0);
  }
  for (const categoria of categorias) {
    const ativos = lista.filter((item) => item.ativo && item.categoria === categoria);
    const manha = ativos.filter((item) => item.agenda[6].some((hora) => clock.minutos(hora) < 720));
    const tarde = ativos.filter((item) => item.agenda[6].some((hora) => clock.minutos(hora) >= 780));
    assert.equal(manha.length, 3, categoria);
    assert.equal(tarde.length, 1, categoria);
  }
  const variacao = new Set(lista.map((item) => item.agenda[2].join()));
  assert.ok(variacao.size > 10, "horários variam entre profissionais");
});

for (const momento of ["2026-12-01T07:00", "2026-12-01T11:55", "2026-12-01T16:00", "2026-12-01T21:30", "2026-12-05T10:00", "2026-12-06T15:00"]) {
  test(`nenhuma vaga antes de agora + antecedência (${momento})`, () => {
    const agora = em(momento);
    for (const item of lista) {
      const vagas = agenda.gerarVagas(item, agora, config);
      assert.ok(vagas.every((vaga) => vaga.inicio >= agora + 90 * clock.MINUTO));
      assert.ok(vagas.every((vaga) => vaga.inicio < agora + 8 * clock.DIA));
      assert.ok(vagas.every((vaga) => vaga.periodo === "manha" || vaga.periodo === "tarde"));
    }
  });
}

test("antecedência configurável: 0 e 180 minutos mudam o resultado", () => {
  const agora = em("2026-12-01T09:00");
  const ana = profissionais.porId("h1");
  const padrao = agenda.gerarVagas(ana, agora, config).filter((vaga) => vaga.dia === "2026-12-01");
  const zero = agenda.gerarVagas(ana, agora, { ...config, ANTECEDENCIA_MINIMA_MIN: 0 }).filter((vaga) => vaga.dia === "2026-12-01");
  const longa = agenda.gerarVagas(ana, agora, { ...config, ANTECEDENCIA_MINIMA_MIN: 180 }).filter((vaga) => vaga.dia === "2026-12-01");
  assert.ok(zero.length > padrao.length || zero.length >= padrao.length);
  assert.ok(longa.length <= padrao.length);
  assert.ok(zero.every((vaga) => vaga.inicio >= agora));
  assert.ok(longa.every((vaga) => vaga.inicio >= agora + 180 * clock.MINUTO));
  const todas = (minutos) => lista.reduce((soma, item) => soma + agenda.gerarVagas(item, agora, { ...config, ANTECEDENCIA_MINIMA_MIN: minutos }).length, 0);
  assert.ok(todas(0) > todas(90));
  assert.ok(todas(90) > todas(180));
});

// V5: a meta vale para as três cidades principais (as outras têm cobertura parcial de propósito).
test("metas de cobertura: qualquer dia útil às 07:00", () => {
  for (const inicio of ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]) {
    const agora = clock.dataDaChave(inicio, "07:00");
    const dias = Array.from({ length: 7 }, (_, indice) => clock.somarDias(inicio, indice));
    const uteis = dias.filter((dia) => clock.diaDaSemana(dia) >= 1 && clock.diaDaSemana(dia) <= 5);
    assert.equal(uteis.length, 5);
    const sabado = dias.find((dia) => clock.diaDaSemana(dia) === 6);
    const domingo = dias.find((dia) => clock.diaDaSemana(dia) === 0);
    for (const categoria of categorias) {
      for (const regiao of PRINCIPAIS) {
        for (const dia of uteis) {
          for (const periodo of ["manha", "tarde"]) {
            const opcoes = agenda.buscar(pedido({ categoria, regiao, preferencia: { dia, periodo } }), contexto(agora));
            assert.ok(opcoes.length >= 1, `${inicio}: ${categoria} ${regiao} ${dia} ${periodo} = ${opcoes.length}`);
          }
        }
        if (regiao === CAXIAS) assert.ok(agenda.buscar(pedido({ categoria, regiao, preferencia: { dia: sabado, periodo: "manha" } }), contexto(agora)).length >= 1);
        for (const periodo of ["manha", "tarde"]) {
          assert.equal(agenda.buscar(pedido({ categoria, regiao, preferencia: { dia: domingo, periodo } }), contexto(agora)).length, 0);
        }
      }
    }
  }
});

test("ausência só nos casos previstos: domingo, fora dos períodos e horário exato", () => {
  const agora = em("2026-12-02T10:00");
  const base = { categoria: "hidraulica", regiao: CAXIAS };
  assert.equal(agenda.buscar(pedido({ ...base, preferencia: { dia: "2026-12-06" } }), contexto(agora)).length, 0);
  assert.equal(agenda.buscar(pedido({ ...base, preferencia: { dia: "2026-12-03", depoisDe: "18:00" } }), contexto(agora)).length, 0);
  assert.equal(agenda.buscar(pedido({ ...base, preferencia: { dia: "2026-12-03", periodo: "noite" } }), contexto(agora)).length, 0);
  assert.equal(agenda.buscar(pedido({ ...base, preferencia: { dia: "2026-12-03", horario: "12:30" } }), contexto(agora)).length, 0);
  assert.ok(agenda.buscar(pedido({ ...base, preferencia: { dia: "2026-12-03", depoisDe: "16:00" } }), contexto(agora)).length >= 2);
  assert.ok(agenda.buscar(pedido({ ...base, preferencia: { dia: "2026-12-03", antesDe: "10:00" } }), contexto(agora)).length >= 2);
  assert.ok(agenda.buscar(pedido({ ...base, preferencia: {} }), contexto(agora)).length >= 2);
});

test("seleção: inativo nunca aparece e o máximo é 3", () => {
  const agora = em("2026-12-01T07:00");
  for (const regiao of regioes) {
    for (const categoria of categorias) {
      const opcoes = agenda.buscar(pedido({ categoria, regiao }), contexto(agora));
      assert.ok(opcoes.length <= 3);
      assert.ok(!opcoes.some((opcao) => opcao.profissionalId === "h0"));
    }
  }
  assert.equal(agenda.buscar(pedido({ categoria: "hidraulica", regiao: CAXIAS }), contexto(agora, { config: { ...config, MAX_OPCOES: 2 } })).length, 2);
  assert.equal(agenda.buscar(pedido({ categoria: "hidraulica", regiao: RIO_DOS_CEDROS }), contexto(agora)).length, 0);
});

test("A07: a busca exclui quem não atende à especialidade", () => {
  const agora = em("2026-12-02T10:00");
  const opcoes = agenda.buscar(pedido({ categoria: "hidraulica", regiao: CAXIAS, problemaId: "entupimento", preferencia: { dia: "2026-12-03", periodo: "tarde" } }), contexto(agora));
  const com = opcoes.map((opcao) => profissionais.porId(opcao.profissionalId).especialidades.includes("entupimentos"));
  assert.ok(com.length > 0);
  assert.ok(com.every(Boolean));
});

test("A07: urgência ordena horários disponíveis dentro da janela explícita", () => {
  const agora = em("2026-12-01T21:30");
  const opcoes = agenda.buscar(pedido({ categoria: "hidraulica", regiao: CAXIAS, urgencia: "urgente", preferencia: { dia: "2026-12-04", periodo: "tarde" } }), contexto(agora));
  assert.equal(opcoes.length, 3);
  const inicios = opcoes.map((opcao) => opcao.vaga.inicio);
  assert.deepEqual(inicios, [...inicios].sort((a, b) => a - b));
  assert.ok(opcoes.every(({ vaga }) => vaga.dia === "2026-12-04" && vaga.periodo === "tarde"));
  assert.match(opcoes[0].motivo, /horário mais cedo/);
});

test("seleção: depoisDe, antesDe e horário preferido", () => {
  const agora = em("2026-12-02T10:00");
  const depois = agenda.buscar(pedido({ categoria: "eletricidade", regiao: CAXIAS, preferencia: { dia: "2026-12-03", depoisDe: "16:00" } }), contexto(agora));
  assert.ok(depois.length >= 1 && depois.every((opcao) => clock.minutos(opcao.vaga.hora) >= 960));
  const antes = agenda.buscar(pedido({ categoria: "eletricidade", regiao: CAXIAS, preferencia: { dia: "2026-12-03", antesDe: "10:00" } }), contexto(agora));
  assert.ok(antes.length >= 1 && antes.every((opcao) => clock.minutos(opcao.vaga.hora) < 600));
  const exato = agenda.buscar(pedido({ categoria: "eletricidade", regiao: CAXIAS, preferencia: { horario: "16:00" } }), contexto(agora));
  assert.ok(exato.every((opcao) => opcao.vaga.hora === "16:00"));
});

test("seleção: mais barato ordena pela estimativa e recusas ficam de fora", () => {
  const agora = em("2026-12-02T10:00");
  const base = pedido({ categoria: "hidraulica", regiao: CAXIAS, preferencia: { dia: "2026-12-03", periodo: "tarde" } });
  assert.deepEqual(nomes(agenda.buscar(base, contexto(agora))).sort(), ["Joana Prado", "Lia Nunes", "Rui Avelar"]);
  const barato = agenda.buscar(base, contexto(agora, { ordem: "preco" }));
  const precos = barato.map((opcao) => opcao.estimativa);
  assert.deepEqual(precos, [...precos].sort((a, b) => a - b));
  const semRui = agenda.buscar(model.criarPedido("p1", { ...base, recusas: ["h3"] }), contexto(agora));
  assert.deepEqual(nomes(semRui).sort(), ["Joana Prado", "Lia Nunes"]);
});

test("seleção: o Plano Pro não influencia a ordem", () => {
  const agora = em("2026-12-02T10:00");
  const base = pedido({ categoria: "reparos", regiao: CAXIAS, preferencia: { dia: "2026-12-03" } });
  const comPro = lista.map((item) => ({ ...item, planoPro: item.id === "r6" }));
  assert.deepEqual(agenda.buscar(base, contexto(agora)), agenda.buscar(base, contexto(agora, { profissionais: comPro })));
});

test("motivo curto e alternativas reais quando não há opção", () => {
  const agora = em("2026-12-02T10:00");
  const [primeira] = agenda.buscar(pedido({ categoria: "hidraulica", regiao: CAXIAS, preferencia: { dia: "2026-12-03", periodo: "tarde" } }), contexto(agora));
  // V5: "Atende Timbó": cobertura por cidade, sem distância.
  assert.equal(primeira.motivo, "Atende Caxias do Sul e tem horário amanhã à tarde.");

  const domingo = em("2026-12-06T10:00");
  const vazio = pedido({ categoria: "eletricidade", regiao: CAXIAS, preferencia: { dia: "2026-12-06", periodo: "tarde" } });
  assert.equal(agenda.buscar(vazio, contexto(domingo)).length, 0);
  const alternativas = agenda.alternativas(vazio, contexto(domingo));
  assert.ok(alternativas.length >= 2 && alternativas.length <= 3);
  for (const alternativa of alternativas) {
    const opcoes = agenda.buscar(model.criarPedido("p2", { ...vazio, preferencia: { dia: alternativa.dia, periodo: alternativa.periodo } }), contexto(domingo));
    assert.ok(opcoes.length >= 1, alternativa.titulo);
    assert.ok(alternativa.titulo.length <= 20);
  }
  assert.equal(alternativas[0].titulo, "Amanhã à tarde");
});

test("dias com vaga para a lista Escolher dia", () => {
  const sabado = em("2026-12-05T10:00");
  const dias = agenda.diasComVaga(pedido({ categoria: "hidraulica", regiao: CAXIAS }), contexto(sabado));
  assert.ok(dias.length >= 1 && dias.length <= 6);
  assert.ok(!dias.some((item) => clock.diaDaSemana(item.dia) === 0), "domingo não aparece");
  assert.ok(dias.every((item) => item.periodos.length >= 1));
});

test("A03: intervalos sobrepostos bloqueiam o mesmo profissional e aceitam ponta com ponta", () => {
  const agora = clock.interpretarRelogio("2026-12-02T08:00");
  const profissional = { id: "teste", agenda: { 3: ["10:00", "11:00", "12:00"] } };
  const dia = clock.chaveDia(agora);
  const inicio = clock.dataDaChave(dia, "10:00");
  const ocupacao = { profissionalId: profissional.id, inicio };
  const vagas = agenda.gerarVagas(profissional, agora, config, [ocupacao]).filter((vaga) => vaga.dia === dia);
  assert.deepEqual(vagas.map((vaga) => vaga.hora), ["12:00"]);
  assert.equal(vagas[0].fim, clock.dataDaChave(dia, "14:00"));
});


test("A06: o padrão em lote vale por 28 dias e a agenda básica volta no limite", () => {
  const ajustes = { h4: { lote: { de: "2026-12-02", ate: "2026-12-30", dias: [1, 2, 3, 4, 5], periodos: ["manha"] } } };
  const lia = agenda.profissionaisEfetivos(lista, {}, ajustes, config).find((p) => p.id === "h4");
  const vagas = (dia) => agenda.gerarVagas(lia, em(dia + "T06:00"), config).filter((v) => v.dia === dia);
  assert.ok(vagas("2026-12-29").length);
  assert.ok(vagas("2026-12-29").every((v) => v.periodo === "manha"));
  assert.ok(vagas("2026-12-30").some((v) => v.periodo === "tarde"));
});

test("A07: os três recortes têm a quantidade prevista de profissionais elegíveis", () => {
  const quantidades = new Set();
  for (const regiao of regioes) {
    for (const categoria of categorias) {
      const elegiveis = lista.filter((p) => p.ativo && p.categoria === categoria && p.regioes.includes(regiao));
      const opcoes = agenda.buscar(pedido({ categoria, regiao }), contexto(em("2026-12-02T06:00")));
      assert.equal(opcoes.length, Math.min(3, elegiveis.length), `${categoria} em ${regiao}`);
      quantidades.add(opcoes.length);
    }
  }
  assert.deepEqual([...quantidades].sort(), [0, 1, 2, 3]);
});
