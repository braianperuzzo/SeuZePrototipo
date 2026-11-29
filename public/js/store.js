"use strict";

/*
 * Sessão da página. As mensagens, fotos e textos ficam só na memória; contas,
 * pedidos, ajustes de agenda e o estado do aparelho são gravados pelo módulo
 * armazenamento.js (único que usa localStorage), depois de cada entrada.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const dialog = dep("dialog", "./dialog.js");
  const repositorio = dep("pedidos", "./pedidos.js");
  const configPadrao = dep("config", "./config.js");

  // Forma guardada da sessão: só dados estruturados (seção 6.8).
  function projecao(sessao, relogio) {
    const pedidos = {};
    for (const pedido of sessao.pedidos) if (repositorio.guardavel(pedido)) pedidos[pedido.id] = repositorio.paraArmazenar(pedido);
    const aparelho = sessao.aparelho;
    return {
      aparelho: {
        perfilCliente: aparelho.perfilCliente, perfilProfissional: aparelho.perfilProfissional, perspectiva: aparelho.perspectiva,
        relogio: relogio ? relogio.estado() : null, pendentes: aparelho.pendentes, materializados: aparelho.materializados, seq: aparelho.seq,
      },
      contas: sessao.contas,
      pedidos,
      agenda: sessao.agenda,
      avisos: sessao.avisos || { armazenamentoIndisponivel: false, retomada: false },
    };
  }

  function sessaoDeDados(dados) {
    const sessao = dialog.criarSessao();
    if (!dados) return sessao;
    sessao.contas = { ...dados.contas };
    sessao.pedidos = Object.values(dados.pedidos).map(repositorio.deArmazenamento);
    sessao.agenda = { ajustes: { ...dados.agenda.ajustes }, ocupadas: [...dados.agenda.ocupadas] };
    sessao.aparelho = {
      ...sessao.aparelho,
      perfilCliente: dados.aparelho.perfilCliente, perfilProfissional: dados.aparelho.perfilProfissional, perspectiva: dados.aparelho.perspectiva,
      pendentes: { ...dados.aparelho.pendentes }, materializados: [...dados.aparelho.materializados], seq: { ...dados.aparelho.seq },
    };
    sessao.avisos = { ...dados.avisos };
    return sessao;
  }

  function criarStore(opcoes = {}) {
    const relogio = opcoes.relogio;
    const config = opcoes.config || configPadrao;
    const armazenamento = opcoes.armazenamento || null;
    const aleatorio = opcoes.aleatorio || Math.random;
    let carregado = armazenamento ? armazenamento.carregar() : { dados: null, descartado: false };
    if (carregado.dados && carregado.dados.aparelho.relogio && relogio && relogio.restaurar) relogio.restaurar(carregado.dados.aparelho.relogio);
    let sessao = sessaoDeDados(carregado.dados);
    const tinhaDados = Boolean(carregado.dados);
    let ordem = 0;
    const ouvintes = new Set();

    function avisar(evento) {
      for (const ouvinte of ouvintes) ouvinte(evento);
    }

    function gravar() {
      if (armazenamento) armazenamento.salvar(projecao(sessao, relogio));
    }

    function indice(id) {
      return sessao.mensagens.findIndex((item) => item.id === id);
    }

    function contexto() {
      return { agora: relogio.agoraMs(), config, aleatorio };
    }

    function entrada(dados) {
      const resultado = dialog.responder(sessao, dados, contexto());
      sessao = resultado.sessao;
      gravar();
      avisar({ tipo: "entrada", resultado });
      return resultado;
    }

    // Garante as contas de fábrica dos perfis ativos (criadas na primeira carga do perfil).
    entrada({ tipo: "sistema", acao: "iniciar" });

    return {
      sessao: () => sessao,
      config,
      tinhaDados: () => tinhaDados,
      dadosDescartados: () => carregado.descartado,
      armazenamentoDisponivel: () => Boolean(armazenamento && armazenamento.disponivel),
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
        sessao = novaSessao;
        ordem = 0;
        for (const mensagem of sessao.mensagens) {
          ordem += 1;
          mensagem.ordem = ordem;
          mensagem.exibida = true;
        }
        gravar();
        avisar({ tipo: "carregar" });
      },
      // Reiniciar interface: limpa as mensagens e mantém contas, sessões e pedidos.
      reiniciarInterface() {
        ordem = 0;
        return entrada({ tipo: "sistema", acao: "reiniciar_interface" });
      },
      // Restaurar demonstração: apaga a chave inteira e volta aos perfis de fábrica.
      restaurar() {
        if (armazenamento) armazenamento.apagar();
        carregado = { dados: null, descartado: false };
        if (relogio) relogio.reiniciar();
        sessao = dialog.criarSessao();
        ordem = 0;
        entrada({ tipo: "sistema", acao: "iniciar" });
        avisar({ tipo: "carregar" });
      },
      estadoDemo() {
        return dialog.estadoDemo(sessao, relogio.agoraMs(), config);
      },
      ouvir(funcao) {
        ouvintes.add(funcao);
        return () => ouvintes.delete(funcao);
      },
    };
  }

  const store = { criarStore, projecao, sessaoDeDados };
  SeuZe.store = store;
  if (typeof module === "object" && module.exports) module.exports = store;
})(globalThis);
