"use strict";

/*
 * Profissionais fictícios da simulação. Nomes, avaliações, serviços,
 * verificações, respostas, agendas e valores são inventados para a
 * demonstração e não representam pessoas nem ofertas reais.
 *
 * V5 (D6): cobertura por município real, pelo código IBGE. As pessoas são
 * fictícias; as cidades são reais. Cobertura desigual de propósito, para os
 * percursos: Caxias do Sul tem três encanadores; Curitiba, um ativo e um
 * inativo; Timbó, um;
 * Rio dos Cedros, nenhum encanador (percurso sem profissionais disponíveis). Nenhuma
 * cidade vizinha herda a cobertura da principal.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});

  const C = Object.freeze({
    caxias: "4305108", bento: "4302105", farroupilha: "4307906", flores: "4308201", garibaldi: "4308607",
    timbo: "4218202", indaial: "4207502", pomerode: "4213203", blumenau: "4202404", cedros: "4214706",
    curitiba: "4106902", sjp: "4125506", pinhais: "4119152", colombo: "4105805", araucaria: "4101804",
  });
  const COBERTURA = Object.freeze({
    h1: [C.timbo, C.indaial], h2: [C.caxias, C.bento], h3: [C.caxias, C.garibaldi], h4: [C.caxias, C.farroupilha],
    h5: [C.blumenau, C.pomerode], h6: [C.curitiba, C.pinhais], h0: [C.curitiba, C.sjp],
    e1: [C.timbo, C.indaial, C.pomerode], e2: [C.curitiba, C.colombo], e3: [C.caxias, C.farroupilha], e4: [C.curitiba, C.pinhais],
    e5: [C.blumenau], e6: [C.caxias, C.bento],
    r1: [C.caxias, C.flores], r2: [C.curitiba, C.araucaria], r3: [C.timbo, C.cedros], r4: [C.curitiba],
    r5: [C.blumenau, C.indaial], r6: [C.caxias, C.garibaldi, C.bento],
  });
  const MANHA_CEDO = ["08:30", "09:00", "09:30"];
  const MANHA_TARDE = ["10:00", "10:30", "11:00"];
  const TARDE_CEDO = ["13:30", "14:00", "14:30", "15:00"];
  const TARDE_TARDE = ["16:00", "16:30", "17:00"];
  // Sábado: 3 profissionais por categoria de manhã (cobrindo as 4 regiões) e 1 à tarde.
  const SABADO = { 0: ["09:00"], 1: ["10:00"], 5: ["11:00"], 3: ["14:00"] };
  const CORES = ["#7a4f9a", "#2f6f9f", "#a2553a", "#3c7d4f", "#8a6d1f", "#9c3f63", "#4a5f8c", "#6b6b2a", "#2d7f7a"];

  // Agenda semanal: dia da semana (0 domingo a 6 sábado) para lista de horários de início.
  function agendaSemanal(global, indice, ajustes = {}) {
    const agenda = { 0: [] };
    for (let dia = 1; dia <= 5; dia += 1) {
      agenda[dia] = [
        MANHA_CEDO[(global + dia) % 3],
        MANHA_TARDE[(global + 2 * dia) % 3],
        TARDE_CEDO[(global + dia) % 4],
        TARDE_TARDE[(global * 2 + dia) % 3],
      ];
    }
    agenda[6] = SABADO[indice] ? [...SABADO[indice]] : [];
    for (const [dia, horarios] of Object.entries(ajustes)) agenda[dia] = horarios;
    for (const dia of Object.keys(agenda)) agenda[dia] = Object.freeze(agenda[dia]);
    return Object.freeze(agenda);
  }

  let contador = 0;
  function pessoa(id, nome, categoria, indice, dados) {
    const global = contador;
    contador += 1;
    return Object.freeze({
      id,
      nome,
      categoria,
      especialidades: Object.freeze(dados.especialidades),
      tipos: Object.freeze(dados.tipos || ["reparo", "instalacao", "diagnostico"]),
      regioes: Object.freeze(dados.regioes || COBERTURA[id]),
      agenda: agendaSemanal(global, indice, dados.ajustes),
      precoReferencia: dados.preco,
      avaliacaoSimulada: dados.avaliacao,
      servicosSimulados: dados.servicos,
      anosExperiencia: dados.anos,
      verificacaoSimulada: "Identidade verificada pela equipe (simulado)",
      tempoRespostaSimulado: "poucos minutos",
      respostaSimulada: dados.resposta || "aceita",
      ativo: dados.ativo !== false,
      genero: dados.genero,
      cor: CORES[global % CORES.length],
    });
  }

  const lista = Object.freeze([
    pessoa("h1", "Ana Paula Ribeiro", "hidraulica", 0, { especialidades: ["torneiras", "registros", "vazamentos"], preco: 180, avaliacao: 4.8, servicos: 52, anos: 9, genero: "f" }),
    pessoa("h2", "Joana Prado", "hidraulica", 1, { especialidades: ["torneiras", "entupimentos", "descargas", "chuveiros"], preco: 175, avaliacao: 4.7, servicos: 64, anos: 11, genero: "f" }),
    pessoa("h3", "Rui Avelar", "hidraulica", 2, { especialidades: ["vazamentos", "registros", "chuveiros", "torneiras"], preco: 205, avaliacao: 4.6, servicos: 38, anos: 7, genero: "m", resposta: "recusa" }),
    pessoa("h4", "Lia Nunes", "hidraulica", 3, { especialidades: ["torneiras", "registros", "descargas", "vazamentos"], preco: 190, avaliacao: 4.9, servicos: 87, anos: 13, genero: "f", ajustes: { 3: ["09:00", "10:30", "13:30", "16:30"] } }),
    pessoa("h5", "Bento Reis", "hidraulica", 4, { especialidades: ["vazamentos", "entupimentos", "descargas"], preco: 215, avaliacao: 4.7, servicos: 45, anos: 15, genero: "m", resposta: "outro_horario" }),
    pessoa("h6", "Paulo Viana", "hidraulica", 5, { especialidades: ["entupimentos", "chuveiros", "torneiras", "descargas"], preco: 160, avaliacao: 4.5, servicos: 23, anos: 4, genero: "m" }),
    pessoa("h0", "Nilo Vaz", "hidraulica", 2, { especialidades: ["torneiras", "vazamentos"], preco: 150, avaliacao: 4.5, servicos: 20, anos: 3, genero: "m", ativo: false }),
    pessoa("e1", "Nina Valim", "eletricidade", 0, { especialidades: ["iluminacao", "tomadas", "interruptores"], preco: 185, avaliacao: 4.8, servicos: 71, anos: 10, genero: "f" }),
    pessoa("e2", "Ivo Melo", "eletricidade", 1, { especialidades: ["quadros", "tomadas", "chuveiros"], preco: 210, avaliacao: 4.6, servicos: 49, anos: 12, genero: "m", resposta: "recusa" }),
    pessoa("e3", "Caio Duarte", "eletricidade", 2, { especialidades: ["chuveiros", "tomadas", "ventiladores", "iluminacao"], preco: 170, avaliacao: 4.7, servicos: 33, anos: 6, genero: "m" }),
    pessoa("e4", "Rita de Cássia Souza", "eletricidade", 3, { especialidades: ["iluminacao", "ventiladores", "interruptores"], preco: 195, avaliacao: 4.9, servicos: 112, anos: 16, genero: "f" }),
    pessoa("e5", "Davi Lacerda", "eletricidade", 4, { especialidades: ["quadros", "chuveiros", "interruptores", "tomadas"], preco: 225, avaliacao: 4.8, servicos: 95, anos: 18, genero: "m", resposta: "outro_horario" }),
    pessoa("e6", "Lúcia Faria", "eletricidade", 5, { especialidades: ["tomadas", "interruptores", "iluminacao", "chuveiros"], preco: 165, avaliacao: 4.6, servicos: 27, anos: 5, genero: "f" }),
    pessoa("r1", "Dora Lima", "reparos", 0, { especialidades: ["fixacao", "portas"], preco: 160, avaliacao: 4.7, servicos: 58, anos: 8, genero: "f" }),
    pessoa("r2", "Téo Brandão", "reparos", 1, { especialidades: ["moveis", "fixacao", "fechaduras"], preco: 200, avaliacao: 4.8, servicos: 76, anos: 12, genero: "m" }),
    pessoa("r3", "Marta Siqueira", "reparos", 2, { especialidades: ["portas", "fechaduras", "fixacao"], preco: 175, avaliacao: 4.6, servicos: 41, anos: 9, genero: "f" }),
    pessoa("r4", "Hugo Paiva", "reparos", 3, { especialidades: ["moveis", "portas"], preco: 230, avaliacao: 4.5, servicos: 120, anos: 20, genero: "m", resposta: "recusa" }),
    pessoa("r5", "Sara Toledo", "reparos", 4, { especialidades: ["fixacao", "moveis", "fechaduras"], preco: 150, avaliacao: 4.9, servicos: 66, anos: 7, genero: "f", resposta: "outro_horario" }),
    pessoa("r6", "Elias Rocha", "reparos", 5, { especialidades: ["portas", "fechaduras", "moveis", "fixacao"], preco: 190, avaliacao: 4.7, servicos: 35, anos: 10, genero: "m" }),
  ]);

  function iniciais(nome) {
    const partes = nome.split(" ");
    return (partes[0].charAt(0) + (partes[partes.length - 1].charAt(0) || "")).toUpperCase();
  }

  function primeiroNome(nome) {
    return nome.split(" ")[0];
  }

  // Artigo e pronomes para frases como "a Ana aceitou" ou "o Rui aceitou".
  function artigo(pessoaItem) {
    return pessoaItem.genero === "f" ? "a" : "o";
  }

  function ela(pessoaItem) {
    return pessoaItem.genero === "f" ? "ela" : "ele";
  }

  const profissionais = Object.freeze({
    lista,
    COBERTURA,
    porId: (id) => lista.find((item) => item.id === id) || null,
    iniciais, primeiroNome, artigo, ela,
  });

  SeuZe.profissionais = profissionais;
  if (typeof module === "object" && module.exports) module.exports = profissionais;
})(globalThis);
