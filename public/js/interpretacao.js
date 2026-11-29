"use strict";

/*
 * Ponto de entrada da interpretação (seção 7.1).
 *
 * 1. avaliarRisco(texto): regras de emergência da v2, sempre antes de tudo.
 * 2. interpretar(texto, contexto): escolhe a implementação por
 *    config.INTERPRETADOR (nesta versão, só "regras") e passa a saída pelo
 *    validador de esquema. A orquestração só recebe saída validada.
 *
 * Não há modelo de linguagem no protótipo; veja docs/arquitetura-ia.md.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const configPadrao = dep("config", "./config.js");
  const nlu = dep("nlu", "./nlu.js");
  const regras = dep("interpretacaoRegras", "./interpretacao-regras.js");
  const esquema = dep("esquemaInterpretacao", "./esquema-interpretacao.js");

  const implementacoes = Object.freeze({ regras });

  // Conservador: vale o gatilho achado no texto normalizado ou no texto com digitação corrigida.
  function avaliarRisco(texto) {
    const normal = nlu.normalizar(texto);
    return nlu.detectarEmergencia(normal) || nlu.detectarEmergencia(nlu.corrigir(normal));
  }

  function interpretar(texto, contexto = {}) {
    const config = contexto.config || configPadrao;
    const implementacao = implementacoes[config.INTERPRETADOR];
    if (!implementacao) return esquema.vazia();
    let bruta;
    try {
      bruta = implementacao.interpretar(String(texto ?? ""), { ...contexto, config });
    } catch {
      return esquema.vazia();
    }
    return esquema.validar(bruta).saida;
  }

  const interpretacao = { interpretar, avaliarRisco, implementacoes };
  SeuZe.interpretacao = interpretacao;
  if (typeof module === "object" && module.exports) module.exports = interpretacao;
})(globalThis);
