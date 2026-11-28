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

  function periodoDe(hora, config) {
    const total = clock.minutos(hora);
    for (const [id, periodo] of Object.entries(config.PERIODOS)) {
      if (total >= clock.minutos(periodo.inicio) && total < clock.minutos(periodo.fim)) return id;
    }
    return null;
  }

  function gerarVagas(profissional, agora, config) {
    const limite = agora + config.ANTECEDENCIA_MINIMA_MIN * clock.MINUTO;
    const hoje = clock.chaveDia(agora);
    const vagas = [];
    for (let deslocamento = 0; deslocamento < config.DIAS_AGENDA; deslocamento += 1) {
      const dia = clock.somarDias(hoje, deslocamento);
      const horarios = profissional.agenda[clock.diaDaSemana(dia)] || [];
      for (const hora of horarios) {
        const inicio = clock.dataDaChave(dia, hora);
        if (inicio < limite) continue;
        vagas.push(Object.freeze({ profissionalId: profissional.id, dia, hora, inicio, periodo: periodoDe(hora, config) }));
      }
    }
    return vagas.sort((a, b) => a.inicio - b.inicio);
  }

  function vagaCompativel(vaga, preferencia, urgente) {
    if (urgente || !preferencia) return true;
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
    return contexto.profissionais.filter((pessoa) => pessoa.ativo
      && pessoa.categoria === pedido.categoria
      && pessoa.regioes.includes(pedido.regiao)
      && !(pedido.recusas || []).includes(pessoa.id)
      && !excluir.includes(pessoa.id));
  }

  function chaveVaga(vaga, pedido, agora) {
    const horario = pedido.urgencia !== "urgente" && pedido.preferencia && pedido.preferencia.horario;
    if (!horario) return vaga.inicio;
    const dias = clock.diferencaDias(clock.chaveDia(agora), vaga.dia);
    return dias * 1440 + Math.abs(clock.minutos(vaga.hora) - clock.minutos(horario));
  }

  function temEspecialidade(pessoa, pedido, catalogo) {
    const problema = pedido.problemaId && catalogo.problema(pedido.problemaId);
    return Boolean(problema && pessoa.especialidades.includes(problema.especialidade));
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
    const atende = `Atende ${regiao.artigo} ${regiao.nome}`;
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
    const urgente = pedido.urgencia === "urgente";
    const opcoes = [];
    for (const pessoa of candidatos(pedido, contexto)) {
      const vagas = gerarVagas(pessoa, agora, config).filter((vaga) => vagaCompativel(vaga, pedido.preferencia, urgente));
      if (!vagas.length) continue;
      const vaga = vagas.reduce((melhor, atual) => (chaveVaga(atual, pedido, agora) < chaveVaga(melhor, pedido, agora) ? atual : melhor));
      opcoes.push({ pessoa, vaga, chave: chaveVaga(vaga, pedido, agora), especialidade: temEspecialidade(pessoa, pedido, catalogo) });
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
      if (!urgente && a.especialidade !== b.especialidade) return a.especialidade ? -1 : 1;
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
    for (const pessoa of candidatos(pedido, contexto)) vagas.push(...gerarVagas(pessoa, contexto.agora, contexto.config));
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
      if (!vagaCompativel(vaga, preferencia, false)) continue;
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
    return gerarVagas(profissional, contexto.agora, contexto.config)
      .filter((vaga) => vaga.inicio !== excluirInicio)
      .slice(0, 10);
  }

  // Melhor vaga de um profissional para uma preferência (remarcação com o mesmo profissional).
  function vagaParaPreferencia(profissional, pedido, contexto) {
    const vagas = gerarVagas(profissional, contexto.agora, contexto.config)
      .filter((vaga) => vagaCompativel(vaga, pedido.preferencia, pedido.urgencia === "urgente"));
    if (!vagas.length) return null;
    return vagas.reduce((melhor, atual) => (chaveVaga(atual, pedido, contexto.agora) < chaveVaga(melhor, pedido, contexto.agora) ? atual : melhor));
  }

  // Próxima vaga do profissional depois da reservada (resposta "outro horário" simulada).
  function proximaVagaDepois(profissional, vaga, contexto) {
    return gerarVagas(profissional, contexto.agora, contexto.config).find((item) => item.inicio > vaga.inicio) || null;
  }

  const agenda = {
    periodoDe, gerarVagas, vagaCompativel, buscar, alternativas, diasComVaga, periodosComVaga,
    vagasDoProfissional, vagaParaPreferencia, proximaVagaDepois, todasAsVagas,
    periodoEm, descreverQuando, descreverVaga, descreverVagaMaiuscula, rotuloAlternativa,
  };

  SeuZe.agenda = agenda;
  if (typeof module === "object" && module.exports) module.exports = agenda;
})(globalThis);
