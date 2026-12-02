"use strict";

const reference = require("../requirements.json");

const CASES = [
  { id: "M03", title: "Cadastro profissional", origin: "Braian", firstCheck: "Em qual tela ou ação o cadastro deixa de avançar." },
  { id: "M04", title: "Contratação do Pro", origin: "Reberson Gomes", firstCheck: "Se o plano pode ser contratado pelos diferentes pontos de entrada." },
  { id: "M02", title: "Canais de cliente e profissional", origin: "Tafarel", firstCheck: "Se a interface permite entender a finalidade de cada canal." },
  { id: "M01", title: "Pagamento por fora", origin: "Mensagem recebida durante um teste", firstCheck: "Verificar o sinal de teste e avaliar com pessoas como ele afeta o compromisso com a reserva." },
];

const MANUAL_M01 = {
  id: "M01", title: "Pagamento por fora e hipótese de garantia na reserva",
  origin: "Mensagem recebida durante um teste",
  status: "Aceitação comercial pendente de avaliação com pessoas",
  currentRule: "Na nova contratação, o sinal de teste confirma a reserva após aceite bilateral e é abatido do fechamento aprovado. O pagamento do saldo e o repasse são simulados.",
  hypothesis: "Um sinal abatido do total pode aumentar o compromisso com a reserva, mas também elevar atrito, receio de perda e solicitações de devolução.",
  method: "Avaliar o fluxo com sinal e registrar compreensão do abatimento, objeções, condições de cancelamento, percepção de proteção e decisão.",
  evidenceNeeded: [
    "Condições concretas propostas antes da avaliação: quem retém, quando devolve, como abate, como trata ausência e contestação.",
    "Respostas e comportamentos efetivamente observados, incluindo recusas e contrapontos de ambos os lados.",
    "Separação entre intenção declarada, entendimento e uma contratação efetiva. Nenhum cenário automatizado prova disposição a pagar.",
    "Avaliação operacional das devoluções e conciliação. A viabilidade técnica e contratual da garantia continua pendente.",
  ],
  decisionRule: "Avaliar clareza, aceitação, atrito e custo operacional com pessoas antes de concluir sobre desistência ou pagamento por fora.",
};

const SPECIFIC_REMAINING = {
  A01: ["Aderência literal do percurso Mariana/Lia e unicidade dos vínculos deve ser revisada no resultado, não inferida de um percurso parecido."],
  A02: ["Conferir condições antes/depois de cada revisão. Outros limites e perda de elegibilidade podem exigir casos adicionais."],
  A03: ["Pagamento em duas abas não cobre sozinho disputa de vaga entre clientes nem todas as violações de titularidade."],
  A04: ["Correção comandada pela Operação deve ser distinguida de correção iniciada pelo profissional. Silêncio e lembretes precisam de caso próprio."],
  A05: ["Falha/reenvio/estorno após repasse não substituem todos os eventos fora de ordem nem estorno antes da transferência."],
  A06: ["Entrada, ativação e cancelamento não demonstram conversão comercial. Renovação, expiração e prioridade nas ofertas exigem confirmação específica."],
  A07: ["A amostra regional não percorre todas as combinações de categoria, município, vaga e situação de habilitação."],
  A08: ["Recuperação e validação não substituem todos os casos de migração interrompida, armazenamento indisponível e isolamento."],
  A09: ["Microfone, GPS, transcrição real, permissões físicas e importações de mídia não são cobertos apenas por mensagens digitadas."],
  A10: ["Contestação e reabertura não cobrem automaticamente todas as regras de no-show, nota única e mudança de competência."],
  A11: ["Conferir escopo por rodada, origem e relógio, identificação por conteúdo e vínculos financeiros. A cobertura automatizada não mede tempo ou usabilidade de participantes humanos."],
  A12: ["Quatro viewports e temas amostrados não equivalem a todas as combinações, zoom nativo, teclado virtual ou leitores de tela em aparelhos físicos."],
  A13: ["Esta bateria complementa a suíte do repositório. Resultados antigos de Node e navegador não são resultados desta rodada."],
  A14: ["Comparação de arquivos públicos é somente leitura. Identificador visível, mapeamento, compatibilidade e restauração operacional continuam com alcance próprio."],
};

function createCoverage(planned, results) {
  const evidence = results.flatMap(result => result.eventos?.cobertura ? [result.eventos.cobertura] : []);
  const count = key => evidence.reduce((total, item) => total + item[key], 0);
  const a11 = evidence.length
    ? `Em ${evidence.length} CSVs auditados, observaram-se ${count("cadastroProfissional")} eventos de cadastro profissional e ${count("comissaoComCentavos")} de ${count("comissaoRecebida")} registros de comissão recebida com centavos. Os totais refletem os roteiros selecionados.`
    : "Sem CSV auditado nesta seleção para contar cadastro profissional e comissão recebida.";
  return reference.acceptanceGates.map((gate) => {
    const related = planned.filter((s) => (s.requirements || []).includes(gate.id));
    const executed = results.filter((r) => (r.requirements || []).includes(gate.id));
    const failed = executed.filter((r) => ["fail", "blocked"].includes(r.status)).length;
    const partial = executed.filter((r) => r.status === "partial").length;
    return {
      id: gate.id, title: gate.labelExact, criterion: gate.criterionExact,
      relatedPlanned: related.length, executed: executed.length,
      passed: executed.filter((r) => r.status === "pass").length, partial, failed,
      scenarioIds: executed.map((r) => r.id),
      coverageStatus: !executed.length ? "Não exercitado nesta rodada" : failed ? "Há falha ou bloqueio em roteiro relacionado" : partial ? "Evidência parcial, com pontos para análise" : "Verificações relacionadas passaram; portão integral ainda exige revisão de alcance",
      remaining: [...(gate.id === "A11" ? [a11] : []), ...(SPECIFIC_REMAINING[gate.id] || []), gate.humanOrExternalLimitAnalysis],
    };
  });
}

module.exports = { CASES, MANUAL_M01, createCoverage };
