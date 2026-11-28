"use strict";

/*
 * Sessão em memória: pedidos, as duas conversas e eventos. Nada é gravado
 * em armazenamento, URL ou rede; tudo some no Reiniciar e na recarga.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const dialog = dep("dialog", "./dialog.js");
  const configPadrao = dep("config", "./config.js");

  function criarStore(opcoes = {}) {
    const relogio = opcoes.relogio;
    const config = opcoes.config || configPadrao;
    let sessao = dialog.criarSessao();
    let ordem = 0;
    const ouvintes = new Set();

    function avisar(evento) {
      for (const ouvinte of ouvintes) ouvinte(evento);
    }

    function indice(id) {
      return sessao.mensagens.findIndex((item) => item.id === id);
    }

    return {
      sessao: () => sessao,
      config,
      mensagem(id) {
        return sessao.mensagens.find((item) => item.id === id) || null;
      },
      entrada(entrada) {
        const resultado = dialog.responder(sessao, entrada, { agora: relogio.agoraMs(), config });
        sessao = resultado.sessao;
        avisar({ tipo: "entrada", resultado });
        return resultado;
      },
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
      carregar(novaSessao) {
        sessao = novaSessao;
        ordem = 0;
        for (const mensagem of sessao.mensagens) {
          ordem += 1;
          mensagem.ordem = ordem;
        }
        avisar({ tipo: "carregar" });
      },
      reiniciar() {
        sessao = dialog.criarSessao();
        ordem = 0;
        avisar({ tipo: "carregar" });
      },
      estadoDemo() {
        return dialog.estadoDemo(sessao, relogio.agoraMs());
      },
      ouvir(funcao) {
        ouvintes.add(funcao);
        return () => ouvintes.delete(funcao);
      },
    };
  }

  const store = { criarStore };
  SeuZe.store = store;
  if (typeof module === "object" && module.exports) module.exports = store;
})(globalThis);
