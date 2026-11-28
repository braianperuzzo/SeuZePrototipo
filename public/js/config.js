"use strict";

/*
 * Parâmetros da simulação do Seu Zé.
 *
 * Estes valores existem para que a demonstração se comporte de forma coerente.
 * Eles NÃO são regras comerciais validadas: comissão, plano e ticket de
 * referência são premissas do Business Plan ainda a validar, e antecedência,
 * agenda e tempos de digitação são escolhas do protótipo.
 *
 * As funções puras recebem este objeto por parâmetro, para que os testes
 * possam injetar outros valores.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});

  const config = Object.freeze({
    // Uma vaga só é oferecida se começar pelo menos este número de minutos depois de agora.
    ANTECEDENCIA_MINIMA_MIN: 90,
    // Quantos dias da agenda fictícia são gerados a partir de agora.
    DIAS_AGENDA: 7,
    // Períodos de atendimento usados na conversa.
    PERIODOS: Object.freeze({
      manha: Object.freeze({ nome: "Manhã", inicio: "08:00", fim: "12:00" }),
      tarde: Object.freeze({ nome: "Tarde", inicio: "13:00", fim: "18:00" }),
    }),
    MAX_OPCOES: 3,
    MAX_FOTOS: 3,
    LIMITE_MENSAGEM: 1000,
    // Tempo de "digitando…" antes de cada mensagem do Seu Zé.
    DIGITACAO_MS: Object.freeze({ minimo: 800, porCaractere: 25, maximo: 2000 }),
    TIMEOUT_LOCALIZACAO_MS: 10000,
    // Premissas do Business Plan, a validar. Não são fatos de mercado.
    COMISSAO: 0.15,
    PLANO_PRO_MENSAL: 39.90,
    TICKET_REFERENCIA: 190,
    // "monograma" (padrão) ou "personagem" (usa assets/avatar/personagem.webp, se existir).
    AVATAR: "monograma",
    ENDERECO_DEMONSTRACAO: "Rua das Demonstrações, 100",
  });

  SeuZe.config = config;
  if (typeof module === "object" && module.exports) module.exports = config;
})(globalThis);
