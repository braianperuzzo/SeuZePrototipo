"use strict";

/*
 * Agenda fictícia e seleção de profissionais (seções 4.3 e 4.4).
 * Funções puras: recebem o instante atual, a configuração e os dados.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const clock = dep("clock", "./clock.js");
  const catalogoPadrao = dep("catalogo", "./data/catalogo.js");
  const DATAS_ESPECIAIS = Object.freeze({ sabado: "Sábado", domingo: "Domingo", feriado: "Feriado" });
  // Fixture V6-09 para demonstrar precedência, sem representar o calendário de Timbó/SC.
  const FERIADO_DEMO = Object.freeze({ municipioId: "4218202", dia: "2026-12-05" });

  function condicaoDaData(dia, municipioId, preferencias = {}) {
    const semana = clock.diaDaSemana(dia);
    const classeSemanal = semana === 6 ? "sabado" : semana === 0 ? "domingo" : null;
    const feriadoDemo = FERIADO_DEMO.municipioId === municipioId && FERIADO_DEMO.dia === dia;
    const semanal = preferencias?.[classeSemanal];
    const feriado = feriadoDemo && preferencias?.feriado;
    const regra = feriado || semanal;
    return { disponivel: semanal?.modo !== "indisponivel" && feriado?.modo !== "indisponivel",
      classeData: feriadoDemo ? "feriado" : classeSemanal, sabado: semana === 6, domingo: semana === 0,
      feriado: feriadoDemo ? "ficticio" : "desconhecido", acrescimoData: regra?.modo === "acrescimo" ? regra.valor : 0 };
  }

  function periodoDe(hora, config) {
    const total = clock.minutos(hora);
    for (const [id, periodo] of Object.entries(config.PERIODOS)) {
      if (total >= clock.minutos(periodo.inicio) && total < clock.minutos(periodo.fim)) return id;
    }
    return null;
  }

  function ocupada(ocupadas, profissionalId, inicio, duracao) {
    return (ocupadas || []).some((item) => item.profissionalId === profissionalId
      && inicio < (item.fim ?? item.inicio + duracao) && item.inicio < inicio + duracao);
  }

  // Vagas livres de um profissional. ocupadas: [{ profissionalId, inicio }] de outros pedidos.
  function gerarVagas(profissional, agora, config, ocupadas = [], municipioId = null) {
    const limite = agora + config.ANTECEDENCIA_MINIMA_MIN * clock.MINUTO;
    const duracao = config.PRAZOS.DURACAO_ATENDIMENTO_MIN * clock.MINUTO;
    const hoje = clock.chaveDia(agora);
    const vagas = [];
    for (let deslocamento = 0; deslocamento < config.DIAS_AGENDA; deslocamento += 1) {
      const dia = clock.somarDias(hoje, deslocamento);
      const { disponivel, ...condicao } = condicaoDaData(dia, municipioId, profissional.datasEspeciais);
      if (!disponivel) continue;
      const lote = profissional.lote;
      const agendaDoDia = lote && dia >= lote.de && dia < lote.ate ? lote.agenda : profissional.agenda;
      const horarios = agendaDoDia[clock.diaDaSemana(dia)] || [];
      for (const hora of horarios) {
        const inicio = clock.dataDaChave(dia, hora);
        if (inicio < limite || ocupada(ocupadas, profissional.id, inicio, duracao)) continue;
        vagas.push(Object.freeze({ profissionalId: profissional.id, dia, hora, inicio, fim: inicio + duracao, periodo: periodoDe(hora, config), ...condicao }));
      }
    }
    return vagas.sort((a, b) => a.inicio - b.inicio);
  }

  // Uma vaga disponível em duas cidades ocupa o mesmo horário do profissional.
  function capacidade(contexto, { municipioId = null, categoria = null } = {}) {
    const porProfissional = {};
    for (const p of contexto.profissionais) {
      if (!p.ativo || (categoria && p.categoria !== categoria)) continue;
      const cidades = municipioId ? p.regioes.filter((id) => id === municipioId) : p.regioes;
      const horarios = new Set();
      for (const cidade of cidades) {
        for (const vaga of gerarVagas(p, contexto.agora, contexto.config, contexto.ocupadas, cidade)) horarios.add(vaga.inicio);
      }
      if (horarios.size) porProfissional[p.id] = horarios.size;
    }
    const vagas = Object.values(porProfissional);
    return { em: contexto.agora, dias: contexto.config.DIAS_AGENDA, porProfissional, ativosComVaga: vagas.length,
      vagasUnicas: vagas.reduce((total, n) => total + n, 0) };
  }

  function vagaCompativel(vaga, preferencia) {
    if (!preferencia) return true;
    const { dia, periodo, depoisDe, antesDe, horario } = preferencia;
    const total = clock.minutos(vaga.hora);
    if (dia && vaga.dia !== dia) return false;
    if (periodo && vaga.periodo !== periodo) return false;
    if (depoisDe && total < clock.minutos(depoisDe)) return false;
    if (antesDe && total >= clock.minutos(antesDe)) return false;
    if (horario && vaga.hora !== horario) return false;
    return true;
  }

  function candidatos(pedido, contexto) {
    const excluir = contexto.excluir || [];
    const especialidade = (contexto.catalogo || catalogoPadrao).problema(pedido.problemaId)?.especialidade;
    return contexto.profissionais.filter((pessoa) => pessoa.ativo
      && pessoa.categoria === pedido.categoria
      && pessoa.regioes.includes(pedido.regiao)
      && (!especialidade || pessoa.especialidades.includes(especialidade))
      && !(pedido.recusas || []).includes(pessoa.id)
      && !excluir.includes(pessoa.id));
  }

  function chaveVaga(vaga, pedido, agora) {
    const horario = pedido.urgencia !== "urgente" && pedido.preferencia && pedido.preferencia.horario;
    if (!horario) return vaga.inicio;
    const dias = clock.diferencaDias(clock.chaveDia(agora), vaga.dia);
    return dias * 1440 + Math.abs(clock.minutos(vaga.hora) - clock.minutos(horario));
  }

  function periodoEm(periodo) {
    if (periodo === "manha") return "de manhã";
    if (periodo === "tarde") return "à tarde";
    return "";
  }

  // "amanhã à tarde"
  function descreverQuando(dia, periodo, agora) {
    return `${clock.descreverDia(dia, agora)} ${periodoEm(periodo)}`.trim();
  }

  // "amanhã às 14:00"
  function descreverVaga(vaga, agora) {
    return `${clock.descreverDia(vaga.dia, agora)} às ${vaga.hora}`;
  }

  // "Amanhã às 14:00"
  function descreverVagaMaiuscula(vaga, agora) {
    const texto = descreverVaga(vaga, agora);
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  function rotuloAlternativa(dia, periodo, agora) {
    return `${clock.rotuloDia(dia, agora)} ${periodoEm(periodo)}`.trim();
  }

  function motivo(pessoa, vaga, pedido, contexto, catalogo) {
    if (contexto.preferir && contexto.preferir === pessoa.id) return "Mesmo profissional, novo horário.";
    const regiao = catalogo.regioes[pedido.regiao];
    // V5: cobertura é por cidade ("Atende Timbó"); nunca distância.
    const atende = `Atende ${regiao.nome}`;
    if (pedido.urgencia === "urgente") return `${atende} e tem o horário mais cedo: ${descreverVaga(vaga, contexto.agora)}.`;
    return `${atende} e tem horário ${descreverQuando(vaga.dia, vaga.periodo, contexto.agora)}.`;
  }

  /*
   * Busca até MAX_OPCOES profissionais para o pedido.
   * contexto: { agora, config, profissionais, catalogo?, ordem?: "padrao" | "preco", excluir?: ids, preferir?: id }
   */
  function buscar(pedido, contexto) {
    const { agora, config } = contexto;
    const catalogo = contexto.catalogo || catalogoPadrao;
    const opcoes = [];
    for (const pessoa of candidatos(pedido, contexto)) {
      const vagas = gerarVagas(pessoa, agora, config, contexto.ocupadas, pedido.regiao).filter((vaga) => vagaCompativel(vaga, pedido.preferencia));
      if (!vagas.length) continue;
      const vaga = vagas.reduce((melhor, atual) => (chaveVaga(atual, pedido, agora) < chaveVaga(melhor, pedido, agora) ? atual : melhor));
      opcoes.push({ pessoa, vaga, chave: chaveVaga(vaga, pedido, agora) });
    }
    opcoes.sort((a, b) => {
      if (contexto.preferir) {
        const preferidoA = a.pessoa.id === contexto.preferir ? 0 : 1;
        const preferidoB = b.pessoa.id === contexto.preferir ? 0 : 1;
        if (preferidoA !== preferidoB) return preferidoA - preferidoB;
      }
      if (contexto.ordem === "preco") {
        return a.pessoa.precoReferencia - b.pessoa.precoReferencia || a.chave - b.chave || a.pessoa.id.localeCompare(b.pessoa.id);
      }
      return a.chave - b.chave
        || b.pessoa.avaliacaoSimulada - a.pessoa.avaliacaoSimulada
        || a.pessoa.id.localeCompare(b.pessoa.id);
    });
    return opcoes.slice(0, config.MAX_OPCOES).map(({ pessoa, vaga }) => Object.freeze({
      profissionalId: pessoa.id,
      vaga,
      estimativa: pessoa.precoReferencia,
      motivo: motivo(pessoa, vaga, pedido, contexto, catalogo),
    }));
  }

  function todasAsVagas(pedido, contexto) {
    const vagas = [];
    for (const pessoa of candidatos(pedido, contexto)) vagas.push(...gerarVagas(pessoa, contexto.agora, contexto.config, contexto.ocupadas, pedido.regiao));
    return vagas.sort((a, b) => a.inicio - b.inicio);
  }

  /*
   * Até 3 alternativas reais quando a busca não encontra ninguém:
   * mesmo dia em outro período, próximo dia no mesmo período e próxima vaga.
   */
  function alternativas(pedido, contexto) {
    const vagas = todasAsVagas(pedido, contexto);
    const preferencia = pedido.preferencia || {};
    const hoje = clock.chaveDia(contexto.agora);
    const resultado = [];
    function incluir(vaga) {
      if (!vaga) return;
      if (resultado.some((item) => item.dia === vaga.dia && item.periodo === vaga.periodo)) return;
      if (preferencia.dia === vaga.dia && preferencia.periodo === vaga.periodo && !preferencia.horario
        && !preferencia.depoisDe && !preferencia.antesDe) return;
      resultado.push({ dia: vaga.dia, periodo: vaga.periodo, titulo: rotuloAlternativa(vaga.dia, vaga.periodo, contexto.agora) });
    }
    if (preferencia.dia && (preferencia.horario || preferencia.depoisDe || preferencia.antesDe)) {
      incluir(vagas.find((vaga) => vaga.dia === preferencia.dia && (!preferencia.periodo || vaga.periodo === preferencia.periodo)));
    }
    if (preferencia.dia) incluir(vagas.find((vaga) => vaga.dia === preferencia.dia && vaga.periodo !== preferencia.periodo));
    const referencia = preferencia.dia || hoje;
    const periodo = preferencia.periodo === "manha" || preferencia.periodo === "tarde" ? preferencia.periodo : null;
    incluir(vagas.find((vaga) => vaga.dia > referencia && (!periodo || vaga.periodo === periodo)));
    incluir(vagas[0]);
    for (const vaga of vagas) {
      if (resultado.length >= 3) break;
      incluir(vaga);
    }
    return resultado.slice(0, 3);
  }

  // Dias (até 6) com pelo menos uma vaga compatível com categoria, região e restrições de horário.
  function diasComVaga(pedido, contexto) {
    const preferencia = { ...(pedido.preferencia || {}), dia: null };
    const dias = new Map();
    for (const vaga of todasAsVagas(pedido, contexto)) {
      if (!vagaCompativel(vaga, preferencia)) continue;
      if (!dias.has(vaga.dia)) dias.set(vaga.dia, new Set());
      dias.get(vaga.dia).add(vaga.periodo);
    }
    return [...dias.entries()].slice(0, 6).map(([dia, periodos]) => ({
      dia,
      periodos: ["manha", "tarde"].filter((item) => periodos.has(item)),
    }));
  }

  function periodosComVaga(pedido, dia, contexto) {
    const encontrado = diasComVaga(pedido, contexto).find((item) => item.dia === dia);
    return encontrado ? encontrado.periodos : [];
  }

  // Vagas livres de um profissional, para "Outro horário" (até 10).
  function vagasDoProfissional(profissional, contexto, excluirInicio) {
    return gerarVagas(profissional, contexto.agora, contexto.config, contexto.ocupadas, contexto.municipioId)
      .filter((vaga) => vaga.inicio !== excluirInicio)
      .slice(0, 10);
  }

  // Melhor vaga de um profissional para uma preferência (remarcação com o mesmo profissional).
  function vagaParaPreferencia(profissional, pedido, contexto) {
    const vagas = gerarVagas(profissional, contexto.agora, contexto.config, contexto.ocupadas, pedido.regiao || contexto.municipioId)
      .filter((vaga) => vagaCompativel(vaga, pedido.preferencia));
    if (!vagas.length) return null;
    return vagas.reduce((melhor, atual) => (chaveVaga(atual, pedido, contexto.agora) < chaveVaga(melhor, pedido, contexto.agora) ? atual : melhor));
  }

  // Próxima vaga do profissional depois da reservada (resposta "outro horário" simulada).
  function proximaVagaDepois(profissional, vaga, contexto) {
    return gerarVagas(profissional, contexto.agora, contexto.config, contexto.ocupadas, contexto.municipioId).find((item) => item.inicio > vaga.inicio) || null;
  }

  // A vaga ainda está livre e existe na agenda atual do profissional?
  function vagaLivre(vaga, contexto, pedido) {
    if (!vaga) return false;
    const lista = pedido ? candidatos(pedido, contexto) : contexto.profissionais;
    const pessoa = lista.find((item) => item.id === vaga.profissionalId);
    if (!pessoa || !pessoa.ativo) return false;
    return gerarVagas(pessoa, contexto.agora, contexto.config, contexto.ocupadas, pedido?.regiao || contexto.municipioId).some((item) =>
      item.inicio === vaga.inicio && item.acrescimoData === (vaga.acrescimoData ?? 0) && (!vaga.feriado || item.feriado === vaga.feriado));
  }

  function conflitoNaVaga(vaga, contexto) {
    return ocupada(contexto.ocupadas, vaga.profissionalId, vaga.inicio, vaga.fim - vaga.inicio);
  }

  const HORARIOS_NOVOS = Object.freeze({ manha: Object.freeze(["09:00", "11:00"]), tarde: Object.freeze(["14:00", "16:00"]) });

  function filtrarAgenda(agendaBase, ajuste, config) {
    const resultado = {};
    for (const [dia, horarios] of Object.entries(agendaBase)) {
      const numero = Number(dia);
      const diaOk = !ajuste.dias || ajuste.dias.includes(numero);
      const horariosDoDia = numero === 0 && ajuste.dias?.includes(0) && !horarios.length ? [...HORARIOS_NOVOS.manha, ...HORARIOS_NOVOS.tarde] : horarios;
      resultado[dia] = Object.freeze(diaOk ? horariosDoDia.filter((hora) => !ajuste.periodos || ajuste.periodos.includes(periodoDe(hora, config))) : []);
    }
    return Object.freeze(resultado);
  }

  function agendaDeCadastro(dias, periodos) {
    const resultado = {};
    for (let dia = 0; dia <= 6; dia += 1) {
      resultado[dia] = Object.freeze(dias.includes(dia) ? periodos.flatMap((periodo) => HORARIOS_NOVOS[periodo] || []) : []);
    }
    return Object.freeze(resultado);
  }

  /*
   * Lista de profissionais que a busca enxerga: os do catálogo com os ajustes
   * de agenda feitos pelos profissionais, mais os cadastrados e aprovados.
   * Cadastro em análise não aparece (D9).
   */
  function profissionaisEfetivos(base, contas = {}, ajustes = {}, config) {
    const situacoes = new Map(Object.values(contas).filter((conta) => conta.profissional?.catalogo).map((conta) => [conta.profissional.id, conta.profissional.situacao]));
    const lista = base.map((pessoa) => {
      if (situacoes.has(pessoa.id) && situacoes.get(pessoa.id) !== "aprovado") return { ...pessoa, ativo: false };
      const ajuste = ajustes[pessoa.id];
      if (!ajuste) return pessoa;
      return Object.freeze({ ...pessoa, ativo: pessoa.ativo && !ajuste.inativo, agenda: filtrarAgenda(pessoa.agenda, ajuste, config), datasEspeciais: ajuste.datasEspeciais,
        lote: ajuste.lote && { ...ajuste.lote, agenda: filtrarAgenda(pessoa.agenda, ajuste.lote, config) } });
    });
    for (const conta of Object.values(contas)) {
      const p = conta.profissional;
      if (!p || p.catalogo || !["aprovado", "suspenso", "inativo"].includes(p.situacao)) continue;
      const categoria = (p.areas || [])[0];
      if (!categoria) continue;
      const ajuste = ajustes[p.id] || {};
      lista.push(Object.freeze({
        id: p.id, nome: conta.nome, categoria, especialidades: Object.freeze([...(p.especialidades || [])]),
        tipos: Object.freeze(["reparo", "instalacao", "troca", "diagnostico"]), regioes: Object.freeze([...(p.regioes || [])]),
        agenda: agendaDeCadastro(ajuste.dias || p.dias || [], ajuste.periodos || p.periodos || []),
        precoReferencia: p.valorBase, avaliacaoSimulada: null, servicosSimulados: 0, anosExperiencia: null,
        identidadeVerificada: p.identidadeVerificada === true, tempoRespostaSimulado: "poucos minutos", respostaSimulada: "aceita",
        lote: ajuste.lote && { ...ajuste.lote, agenda: agendaDeCadastro(ajuste.lote.dias, ajuste.lote.periodos) }, datasEspeciais: ajuste.datasEspeciais,
        ativo: p.situacao === "aprovado" && !ajuste.inativo, genero: /a$/.test(conta.nome.split(" ")[0]) ? "f" : "m", cor: "#4a5f8c", cadastrado: true,
      }));
    }
    return lista;
  }

  /*
   * Consequências de uma mudança de agenda (seção 6.7): reservas que impedem
   * tirar o horário e pedidos em andamento que voltam para o cliente.
   */
  function consequenciasAgenda(pedidos, pessoa, ajuste, contexto) {
    const nova = filtrarAgenda(pessoa.agenda, ajuste, contexto.config);
    const continua = (vaga) => (ajuste.de && (vaga.dia < ajuste.de || vaga.dia >= ajuste.ate)) || (nova[clock.diaDaSemana(vaga.dia)] || []).includes(vaga.hora);
    const bloqueios = [];
    const afetados = [];
    for (const pedido of pedidos) {
      if (pedido.profissionalId !== pessoa.id) continue;
      const anterior = pedido.reservaAnterior?.vaga;
      if (anterior && anterior.inicio >= contexto.agora && !continua(anterior)) bloqueios.push({ ...pedido, vaga: anterior });
      const vaga = pedido.estado === "countered" ? pedido.vagaProposta : pedido.vaga;
      if (!vaga || vaga.inicio < contexto.agora || continua(vaga)) continue;
      if (pedido.estado === "reserved") bloqueios.push(pedido);
      else if (["pending", "countered", "accepted"].includes(pedido.estado)) afetados.push(pedido);
    }
    return { bloqueios, afetados };
  }

  const agenda = {
    periodoDe, gerarVagas, capacidade, vagaCompativel, buscar, alternativas, diasComVaga, periodosComVaga,
    vagasDoProfissional, vagaParaPreferencia, proximaVagaDepois, todasAsVagas, vagaLivre, filtrarAgenda, agendaDeCadastro,
    profissionaisEfetivos, consequenciasAgenda, DATAS_ESPECIAIS, condicaoDaData, conflitoNaVaga,
    periodoEm, descreverQuando, descreverVaga, descreverVagaMaiuscula, rotuloAlternativa,
  };

  SeuZe.agenda = agenda;
  if (typeof module === "object" && module.exports) module.exports = agenda;
})(globalThis);
