"use strict";

/*
 * Sessão da página. As mensagens, fotos, áudios e textos livres ficam só na
 * memória; contas, endereços, pedidos, propostas, financeiro, assinaturas,
 * ocorrências, avaliações, eventos e o estado do aparelho são gravados pelo
 * módulo armazenamento.js (V5: IndexedDB transacional) depois de cada entrada.
 *
 * O estado em memória é atualizado na hora; a gravação entra numa fila e
 * cada saída só é mostrada depois que a gravação correspondente terminou
 * (gravado()). Conflito com outra aba: a gravação é recusada, o estado da
 * outra aba é carregado e a interface avisa (aoConflito).
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const eventos = dep("eventos", "./negocio/eventos.js");
  const dialog = dep("dialog", "./dialog.js");
  const repositorio = dep("pedidos", "./pedidos.js");
  const configPadrao = dep("config", "./config.js");

  // Forma guardada da sessão: só dados estruturados.
  function projecao(sessao, relogio) {
    const pedidos = {};
    for (const pedido of sessao.pedidos) if (repositorio.guardavel(pedido)) pedidos[pedido.id] = repositorio.paraArmazenar(pedido);
    const aparelho = sessao.aparelho;
    return {
      rodada: sessao.rodada || null,
      aparelho: {
        perfilCliente: aparelho.perfilCliente, perfilProfissional: aparelho.perfilProfissional, perspectiva: aparelho.perspectiva,
        relogio: relogio ? relogio.estado() : null, pendentes: aparelho.pendentes, materializados: aparelho.materializados, seq: aparelho.seq,
        tema: aparelho.tema || "auto", atendimentoId: aparelho.atendimentoId || null, modo: aparelho.modo || "moderado",
        automacao: aparelho.automacao !== false,
      },
      contas: sessao.contas,
      enderecos: sessao.enderecos || {},
      pedidos,
      agenda: sessao.agenda,
      propostas: sessao.propostas || {},
      financeiro: sessao.financeiro || null,
      assinaturas: sessao.assinaturas || null,
      ocorrencias: sessao.ocorrencias || {},
      avaliacoes: sessao.avaliacoes || {},
      eventos: sessao.eventos || [], eventosPerdidos: sessao.eventosPerdidos || 0,
      avisos: sessao.avisos || { armazenamentoIndisponivel: false, retomada: false },
      seqs: { propostas: sessao.propostasSeq || 0, ocorrencias: sessao.ocorrenciasSeq || 0, enderecos: sessao.enderecosSeq || 0 },
    };
  }

  const copia = (valor) => (valor === null || valor === undefined ? valor : JSON.parse(JSON.stringify(valor)));

  function sessaoDeDados(dados) {
    const sessao = dialog.criarSessao();
    if (!dados) return sessao;
    sessao.rodada = copia(dados.rodada) || sessao.rodada;
    sessao.contas = copia(dados.contas);
    sessao.enderecos = copia(dados.enderecos || {});
    sessao.pedidos = Object.values(dados.pedidos).map(repositorio.deArmazenamento);
    sessao.agenda = { ...sessao.agenda, ajustes: copia(dados.agenda.ajustes), ocupadas: copia(dados.agenda.ocupadas) };
    sessao.propostas = copia(dados.propostas || {});
    if (dados.financeiro) sessao.financeiro = copia(dados.financeiro);
    if (dados.assinaturas) sessao.assinaturas = copia(dados.assinaturas);
    sessao.ocorrencias = copia(dados.ocorrencias || {});
    sessao.avaliacoes = copia(dados.avaliacoes || {});
    sessao.eventosPerdidos = dados.eventosPerdidos || 0;
    sessao.eventos = copia(dados.eventos || []);
    const seqs = dados.seqs || {};
    sessao.propostasSeq = seqs.propostas || 0;
    sessao.ocorrenciasSeq = seqs.ocorrencias || 0;
    sessao.enderecosSeq = seqs.enderecos || 0;
    sessao.aparelho = {
      ...sessao.aparelho,
      perfilCliente: dados.aparelho.perfilCliente, perfilProfissional: dados.aparelho.perfilProfissional, perspectiva: dados.aparelho.perspectiva,
      pendentes: copia(dados.aparelho.pendentes), materializados: [...dados.aparelho.materializados], seq: { ...dados.aparelho.seq },
      tema: dados.aparelho.tema || "auto", atendimentoId: dados.aparelho.atendimentoId || null,
      modo: dados.aparelho.modo || "moderado", automacao: dados.aparelho.automacao !== false,
    };
    sessao.avisos = { ...dados.avisos };
    return sessao;
  }

  /*
   * opcoes.armazenamento: o objeto de armazenamento.js (assíncrono) ou nada.
   * opcoes.carregado: resultado de armazenamento.carregar(), lido antes de criar a store.
   * opcoes.agoraReal: relógio real (sessões de acesso); padrão relogio.realMs ou Date.now.
   */
  function criarStore(opcoes = {}) {
    const relogio = opcoes.relogio;
    const config = opcoes.config || configPadrao;
    const armazenamento = opcoes.armazenamento || null;
    const aleatorio = opcoes.aleatorio || Math.random;
    const agoraReal = opcoes.agoraReal || (relogio && relogio.realMs) || (() => relogio.agoraMs());
    // Motor da conversa: o diálogo, ou um substituto nos testes da barreira de erro.
    const motor = opcoes.motor || dialog;
    let carregado = opcoes.carregado || { dados: null, descartado: false, migrado: false };
    if (carregado.dados && carregado.dados.aparelho.relogio && relogio && relogio.restaurar) relogio.restaurar(carregado.dados.aparelho.relogio);
    function sessaoInicial(dados) {
      const inicial = sessaoDeDados(dados);
      if (!dados && opcoes.perfilProfissionalInicial) inicial.aparelho.perfilProfissional = opcoes.perfilProfissionalInicial;
      return inicial;
    }
    let sessao = sessaoInicial(carregado.dados);
    const tinhaDados = Boolean(carregado.dados);
    // A primeira rodada usa a chave de armazenamento compartilhada entre abas.
    // Seu identificador de avaliação distingue instalações e novos participantes.
    if (!tinhaDados) sessao.rodada = eventos.novaRodada("livre", agoraReal());
    let confirmado = carregado.dados || projecao(sessao, relogio);
    const documento = sessao.interfaceId;
    let ordem = 0;
    let fila = Promise.resolve({ ok: true });
    let falhas = 0;
    let geracao = 0;
    let versaoDaCopia = 0;
    const ouvintes = new Set();
    const ouvintesConflito = new Set();

    function avisar(evento) {
      for (const ouvinte of ouvintes) ouvinte(evento);
    }

    // Aplica o estado gravado por outra aba (só dados guardados; mensagens desta aba ficam).
    function aplicarDeFora(dados, conflito = false) {
      if (!dados) return;
      confirmado = dados;
      versaoDaCopia += 1;
      const nova = sessaoDeDados(dados);
      // A escolha de pessoa e perspectiva pertence à aba que recebeu o aviso.
      for (const campo of ["perfilCliente", "perfilProfissional", "perspectiva", "atendimentoId"]) {
        nova.aparelho[campo] = sessao.aparelho[campo];
      }
      if (!conflito) {
        const ids = new Set(nova.pedidos.map((pedido) => pedido.id));
        nova.pedidos.push(...sessao.pedidos.filter((pedido) => !repositorio.guardavel(pedido) && !ids.has(pedido.id)));
        // Conserva também o estado em edição dos perfis já montados.
        for (const campo of Object.keys(sessao)) {
          if (!(campo in dados) && !campo.endsWith("Seq")) nova[campo] = sessao[campo];
        }
      }
      nova.mensagens = sessao.mensagens.filter((m) => !conflito || m.exibida || m.autor !== "ze");
      nova.seq = sessao.seq;
      nova.interfaceId = sessao.interfaceId;
      nova.tokenSeq = sessao.tokenSeq;
      nova.atualId = sessao.atualId;
      nova.conversas = sessao.conversas;
      nova.digitados = sessao.digitados;
      sessao = nova;
      for (const ouvinte of ouvintesConflito) ouvinte();
      avisar({ tipo: "carregar", deFora: true });
    }

    function gravar() {
      if (!armazenamento) return fila;
      const dados = projecao(sessao, relogio);
      const origem = geracao;
      const copiaLocal = versaoDaCopia;
      fila = fila.then(async () => {
        if (origem === geracao && copiaLocal !== versaoDaCopia) return { ok: false, conflito: true };
        let resultado;
        try { resultado = await armazenamento.salvar(dados); }
        catch { resultado = { ok: false, motivo: "falha" }; }
        if (resultado.ok && origem === geracao) confirmado = resultado.dados || dados;
        if (resultado.conflito) {
          const atual = await armazenamento.reler() || resultado.atual;
          if (origem === geracao) aplicarDeFora(atual, true);
        }
        if (!resultado.ok && !resultado.conflito) {
          falhas += 1;
          let salvo;
          try { salvo = await armazenamento.reler(); } catch { /* Usa a última revisão confirmada. */ }
          if (origem === geracao) aplicarDeFora(salvo || confirmado, true);
        }
        return resultado;
      }).catch(() => {
        falhas += 1;
        return { ok: false, motivo: "falha" };
      });
      return fila;
    }

    function indice(id) {
      return sessao.mensagens.findIndex((item) => item.id === id);
    }

    function contexto() {
      return { agora: relogio.agoraMs(), agoraReal: agoraReal(), documento, build: opcoes.build, relogio: opcoes.relogioControlado ? "kit" : "dispositivo", monotonoMs: Math.round(performance.now()), config, aleatorio, abaId: armazenamento ? armazenamento.abaId : null };
    }

    /*
     * Barreira de erro (C2): se o motor lançar exceção, a mensagem digitada
     * aparece, o Seu Zé pede para dizer de outro jeito, o erro vai ao console
     * e a sessão anterior é preservada.
     */
    function entrada(dados) {
      let resultado;
      try {
        resultado = motor.responder(sessao, dados, contexto());
      } catch (erro) {
        if (typeof console !== "undefined") console.error("Seu Zé: erro ao responder a entrada", erro);
        try {
          resultado = motor.respostaDeFalha(sessao, dados, contexto());
        } catch (erroFalha) {
          if (typeof console !== "undefined") console.error("Seu Zé: erro na resposta de falha", erroFalha);
          resultado = { sessao, saidas: [], atualizadas: [], fluxo: null };
        }
      }
      sessao = resultado.sessao;
      resultado.gravado = gravar();
      avisar({ tipo: "entrada", resultado });
      return resultado;
    }

    // Garante as contas de fábrica dos perfis ativos (criadas na primeira carga do perfil).
    entrada({ tipo: "sistema", acao: "iniciar" });

    if (armazenamento && armazenamento.aoOutraAba) {
      armazenamento.aoOutraAba((aviso) => {
        const origem = geracao;
        fila = fila.then(async () => {
          if (origem !== geracao || aviso?.revisao <= armazenamento.revisao) return;
          const atual = await armazenamento.reler();
          if (origem === geracao) aplicarDeFora(atual);
        });
      });
    }

    return {
      sessao: () => sessao,
      consultarAcoes: () => dialog.consultarAcoes(sessao, contexto()),
      config,
      tinhaDados: () => tinhaDados,
      dadosDescartados: () => carregado.descartado,
      dadosMigrados: () => Boolean(carregado.migrado),
      armazenamentoDisponivel: () => Boolean(armazenamento && armazenamento.disponivel),
      falhasDeGravacao: () => falhas,
      // Promessa da última gravação da fila.
      gravado: () => fila,
      async dadosConfirmados() {
        const resultado = await fila;
        return resultado?.ok && armazenamento ? copia(confirmado) : null;
      },
      mensagem(id) {
        return sessao.mensagens.find((item) => item.id === id) || null;
      },
      entrada,
      // Marca a mensagem como exibida agora (carimbo definitivo do envio).
      exibir(id) {
        const posicao = indice(id);
        if (posicao < 0) return null;
        ordem += 1;
        const mensagem = sessao.mensagens[posicao];
        mensagem.exibida = true;
        mensagem.em = relogio.agoraMs();
        mensagem.ordem = ordem;
        return mensagem;
      },
      status(id, status) {
        const mensagem = sessao.mensagens[indice(id)];
        if (!mensagem) return null;
        const ordemStatus = ["enviando", "enviada", "entregue", "lida"];
        if (ordemStatus.indexOf(status) > ordemStatus.indexOf(mensagem.status)) mensagem.status = status;
        return mensagem;
      },
      // Substitui toda a sessão (cenários). Grava em seguida.
      carregar(novaSessao) {
        geracao += 1;
        sessao = novaSessao;
        confirmado = projecao(sessaoInicial(null), relogio);
        const runId = novaSessao.rodada?.runId;
        if (runId && armazenamento?.usarRodada) {
          fila = fila.then(() => armazenamento.runId === runId ? runId : armazenamento.usarRodada(runId));
        }
        ordem = 0;
        for (const mensagem of sessao.mensagens) {
          ordem += 1;
          mensagem.ordem = ordem;
          mensagem.exibida = true;
        }
        const promessa = gravar();
        avisar({ tipo: "carregar" });
        return promessa;
      },
      // Reiniciar interface: limpa as mensagens e mantém contas, sessões e pedidos.
      reiniciarInterface() {
        ordem = 0;
        return entrada({ tipo: "sistema", acao: "reiniciar_interface" });
      },
      // Restaurar demonstração: apaga a rodada ativa e mantém só a escolha de tema.
      async restaurar() {
        const tema = sessao.aparelho.tema || "auto";
        await fila;
        if (armazenamento) await armazenamento.apagar(sessao.rodada.runId);
        carregado = { dados: null, descartado: false, migrado: false };
        if (relogio) relogio.reiniciar();
        sessao = sessaoInicial(null);
        sessao.aparelho.tema = tema;
        sessao.rodada = eventos.novaRodada("livre", agoraReal());
        if (armazenamento?.usarRodada) await armazenamento.usarRodada(sessao.rodada.runId);
        ordem = 0;
        entrada({ tipo: "sistema", acao: "iniciar" });
        avisar({ tipo: "carregar" });
        return fila;
      },
      // Encerrar teste: apaga todas as rodadas, inclusive o tema (para usar entre participantes).
      async encerrarTeste() {
        await fila;
        if (armazenamento) await armazenamento.apagarTudo();
        carregado = { dados: null, descartado: false, migrado: false };
        if (relogio) relogio.reiniciar();
        sessao = sessaoInicial(null);
        ordem = 0;
      },
      estadoOperacao() {
        return dialog.estadoOperacao(sessao, relogio.agoraMs(), config, { agoraReal: agoraReal(), abaId: armazenamento ? armazenamento.abaId : null });
      },
      estadoDemo() {
        return dialog.estadoDemo(sessao, relogio.agoraMs(), config, { agoraReal: agoraReal(), abaId: armazenamento ? armazenamento.abaId : null });
      },
      ouvir(funcao) {
        ouvintes.add(funcao);
        return () => ouvintes.delete(funcao);
      },
      aoConflito(funcao) {
        ouvintesConflito.add(funcao);
      },
    };
  }

  const store = { criarStore, projecao, sessaoDeDados };
  SeuZe.store = store;
  if (typeof module === "object" && module.exports) module.exports = store;
})(globalThis);
