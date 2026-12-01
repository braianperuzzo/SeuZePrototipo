"use strict";

/*
 * Roteiros externos para a V5 publicada. O estado só é consultado para conferir
 * resultados; todas as alterações de negócio passam pela interface.
 * Nomes, e-mails, senha, pagamentos e aprovações usados aqui são de teste.
 * Um contexto novo por cenário é responsabilidade do executor.
 */

const REFERENCIA = "Oi, preciso de um encanador para consertar uma torneira que está pingando. Moro no Centro de Caxias do Sul e queria amanhã à tarde.";
const SENHA_FICTICIA = "Vento leve sobre a serra! 2026";
const CONTA_BRUNO = "conta-0001";
const CONTA_CARLOS = "conta-0003";
const LIA = "h4";

function button(h, name, scope = h.page) {
  return scope.getByRole("button", typeof name === "string"
    ? { name, exact: true }
    : { name }).last();
}

async function hasButton(h, name, scope) {
  return button(h, name, scope).isVisible();
}

function values(value) {
  return Object.values(value || {});
}

async function prepare(h, title) {
  await h.scenario(title);
  await h.participant();
  // Os cenários podem deixar um texto sugerido no compositor.
  await h.page.locator("#campo").fill("");
}

async function fillAccess(h, email) {
  const f = h.page.locator("#flow");
  await f.getByLabel("E-mail", { exact: true }).fill(email);
  await f.getByLabel("Senha", { exact: true }).fill(SENHA_FICTICIA);
  await f.getByLabel("Confirme a senha", { exact: true }).fill(SENHA_FICTICIA);
}

async function saveFinished(h) {
  // Aguarda a gravação já iniciada pela interface, sem escrever ou injetar dados.
  await h.page.evaluate(() => window.SeuZe.app.gravado());
}

async function waitProvider(h, predicate) {
  // Confirmação, liquidação e repasse têm etapas independentes no provedor simulado.
  for (let attempt = 0; attempt < 10; attempt += 1) {
    await saveFinished(h);
    const state = await h.state();
    if (predicate(state.sessao)) return state;
    await h.page.clock.runFor(1500);
    await h.settle();
  }
  return h.state();
}

async function reload(h) {
  await saveFinished(h);
  await h.page.reload({ waitUntil: "load" });
  await h.page.waitForFunction(() => window.SeuZe && window.SeuZe.app);
  await h.settle();
  const state = await h.state();
  await h.check("A rodada continua identificada como roteiro após recarregar",
    state.sessao.rodada?.participante === "script");
  return state;
}

function brunoOrder(sessao) {
  return (sessao.pedidos || [])
    .filter(pedido => pedido.clienteId === CONTA_BRUNO && pedido.profissionalId === LIA)
    .at(-1);
}

async function checkBrunoOrder(h, expected, label) {
  const state = await h.state();
  const pedido = brunoOrder(state.sessao);
  await h.check(label, pedido?.estado === expected,
    `Estado observado: ${pedido?.estado || "pedido não encontrado"}; esperado: ${expected}.`);
  return pedido;
}

async function checkDemoPayment(h) {
  const sheet = h.page.locator("#folha");
  const text = await sheet.innerText();
  await h.check("A folha identifica o pagamento como simulado e sem movimentação real",
    text.includes("Pagamento de teste. Nenhum dinheiro será movimentado."));
  const code = await sheet.locator(".pagamento-codigo").innerText();
  await h.check("O código de pagamento é demonstrativo", /^DEMO SEM VALOR /.test(code));
}

module.exports = [
  {
    id: "cadastro-descoberta-sem-cidade",
    title: "Encontrar o cadastro profissional a partir da conversa inicial",
    persona: "Bruno, cliente fictício sem conta, tentando começar como profissional",
    sourceFeedback: [
      "M03: Braian relatou dificuldade no cadastro profissional; localizar a etapa em que para.",
      "M02: Tafarel relatou confusão entre os canais de cliente e profissional."
    ],
    run: async h => {
      await h.control("Moderado");
      await h.capture("inicio_cliente_sem_cadastro");
      await h.send("quero trabalhar com vocês");
      const text = await h.readText();
      const direct = await hasButton(h, "Abrir cadastro profissional");
      const form = await hasButton(h, "Fazer cadastro");
      await h.check("A conversa responde ao interesse em cadastro profissional",
        /Para se cadastrar como profissional|4 telas rápidas|Abrir cadastro profissional|Fazer cadastro/.test(text));
      await h.capture("retorno_ao_pedido_de_cadastro_sem_cidade");
      if (!direct && !form) {
        h.partial("A resposta orienta abrir o lado Profissional, mas não apresenta um botão direto de cadastro nessa conversa. É um ponto para avaliação de usabilidade, não uma falha de cadastro comprovada por este caso.");
      } else {
        h.note("Foi encontrada uma ação de cadastro na conversa. A conclusão do formulário é verificada em outro cenário.");
      }
    }
  },
  {
    id: "cadastro-descoberta-com-cidade",
    title: "Abrir o cadastro profissional informando a cidade no modo moderado",
    persona: "Bruno inicia a conversa; o protótipo muda para Carlos, profissional fictício sem cadastro",
    sourceFeedback: [
      "M02: Tafarel relatou confusão entre os canais de cliente e profissional, incluindo a identificação mostrada.",
      "M03: Braian relatou dificuldade no cadastro profissional."
    ],
    run: async h => {
      await h.control("Moderado");
      await h.capture("cliente_antes_da_mudanca_de_perfil");
      await h.send("quero trabalhar com vocês em Caxias do Sul");
      await h.check("O modo moderado oferece um atalho de cadastro quando a cidade é reconhecida",
        await hasButton(h, "Abrir cadastro profissional"));
      await h.capture("atalho_de_cadastro_com_cidade");
      await h.click("Abrir cadastro profissional");
      const state = await h.state();
      await h.check("O atalho abre a perspectiva profissional de Carlos sem criar a conta",
        state.perspectiva === "profissional"
          && state.sessao.aparelho?.perfilProfissional === "carlos"
          && !state.sessao.contas?.[CONTA_CARLOS]);
      await h.click("Fazer cadastro");
      const form = h.page.locator("#flow");
      await h.check("O formulário identifica Carlos Mendes",
        await form.getByLabel("Nome", { exact: true }).inputValue() === "Carlos Mendes");
      await h.check("O formulário mostra o WhatsApp fictício do perfil profissional",
        (await form.innerText()).includes("(54) 9 0000-0003"));
      await h.capture("cadastro_carlos_identificacao_sem_preencher_senha");
      h.note("A identificação mudou do cliente Bruno, final 0001, para o profissional fictício Carlos, final 0003. Este roteiro comprova a transição; não comprova que a diferença seja clara para uma pessoa usando o protótipo.");
    }
  },
  {
    id: "cadastro-descoberta-individual",
    title: "Encontrar o cadastro profissional no modo individual",
    persona: "Bruno, cliente fictício sem conta, no modo individual",
    sourceFeedback: [
      "M03: Braian relatou dificuldade no cadastro profissional.",
      "Comparação exploratória: o caminho pode variar conforme o modo da demonstração."
    ],
    run: async h => {
      await h.control("Individual");
      const state = await h.state();
      await h.check("O modo individual está selecionado",
        state.sessao.aparelho?.modo === "individual");
      await h.capture("inicio_no_modo_individual");
      await h.send("quero trabalhar com vocês em Caxias do Sul");
      const text = await h.readText();
      const direct = await hasButton(h, "Abrir cadastro profissional");
      const form = await hasButton(h, "Fazer cadastro");
      await h.check("A conversa responde ao pedido de cadastro no modo individual",
        /Para se cadastrar como profissional|4 telas rápidas|Abrir cadastro profissional|Fazer cadastro/.test(text));
      await h.capture("retorno_cadastro_no_modo_individual");
      if (!direct && !form) {
        h.partial("Mesmo com a cidade informada, não apareceu atalho de cadastro no modo individual. A pessoa precisa descobrir a troca de lado e o perfil adequado nos controles; a compreensão desse caminho precisa de avaliação humana.");
      } else {
        h.note("A publicação ofereceu uma ação direta de cadastro no modo individual. A evidência registra o comportamento observado sem assumir que seja igual ao modo moderado.");
      }
    }
  },
  {
    id: "cadastro-profissional-completo",
    title: "Cadastrar um profissional novo e aplicar a aprovação simulada",
    persona: "Carlos Mendes, profissional fictício inicialmente sem conta",
    sourceFeedback: [
      "M03: Braian relatou dificuldade no cadastro profissional; localizar a etapa em que para."
    ],
    run: async h => {
      await prepare(h, "Profissional novo se cadastra");
      const initial = await h.state();
      await h.check("Carlos inicia sem cadastro profissional",
        initial.sessao.aparelho?.perfilProfissional === "carlos"
          && !initial.sessao.contas?.[CONTA_CARLOS]);
      h.note("Este cenário prepara Carlos sem conta para testar o formulário. A descoberta do formulário a partir do cliente é examinada em cenários separados.");
      await h.send("quero trabalhar com vocês");
      await h.click("Fazer cadastro");
      const f = h.page.locator("#flow");
      await h.check("O cadastro abre com o nome do profissional correto",
        await f.getByLabel("Nome", { exact: true }).inputValue() === "Carlos Mendes");
      await h.capture("formulario_profissional_antes_das_credenciais");
      await fillAccess(h, "carlos.roteiro@exemplo.test");
      await h.finishFlow("Continuar");
      await f.getByLabel("Eletricidade").check();
      await f.getByLabel("tomadas").check();
      await h.finishFlow("Continuar");
      await f.getByLabel("Região", { exact: true })
        .selectOption({ label: "Caxias do Sul e Serra Gaúcha" });
      await f.getByLabel("Caxias do Sul").check();
      for (const day of ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"])
        await f.getByLabel(day).check();
      await f.getByLabel("Manhã (8h às 12h)").check();
      await f.getByLabel("Tarde (13h às 18h)").check();
      await h.capture("cadastro_regiao_dias_e_periodos");
      await h.finishFlow("Continuar");
      await f.getByLabel("Valor base (R$)").fill("150");
      await f.getByLabel(/Aceito a comissão de 15%/).check();
      await h.capture("cadastro_valor_e_termos");
      await h.finishFlow("Enviar cadastro");
      await h.closeRecovery();
      const pending = await h.state();
      await h.check("O envio cria o cadastro e o deixa em análise",
        pending.sessao.contas?.[CONTA_CARLOS]?.profissional?.situacao === "em_analise");
      await h.check("A conversa confirma que Carlos deve aguardar a revisão",
        /Cadastro recebido, Carlos\./.test(await h.readText()));
      await h.capture("cadastro_enviado_em_analise");

      h.note("A etapa seguinte aciona Aprovar cadastro (simulado). Não representa verificação documental ou aprovação real de um profissional.");
      await h.control("Aprovar cadastro (simulado)");
      const approved = await h.state();
      await h.check("A aprovação simulada altera o cadastro para aprovado",
        approved.sessao.contas?.[CONTA_CARLOS]?.profissional?.situacao === "aprovado");
      await h.check("A conversa recebe a confirmação da aprovação simulada",
        /cadastro.*aprovado/.test(await h.readText()));
      await h.capture("cadastro_apos_aprovacao_simulada");
    }
  },
  {
    id: "pro-perspectiva-cliente",
    title: "Pedir informações do Pro na perspectiva cliente",
    persona: "Bruno, cliente fictício sem conta, tentando encontrar o Pro",
    sourceFeedback: [
      "M04: Reberson Gomes relatou que não conseguiu contratar o Pro; verificar diferentes pontos de entrada."
    ],
    run: async h => {
      await h.capture("cliente_antes_de_perguntar_sobre_pro");
      await h.send("quero saber do plano Pro");
      const text = await h.readText();
      await h.check("A resposta informa que o Plano Pro é para profissionais",
        /Plano Pro é para profissionais/.test(text));
      const subscribe = await hasButton(h, "Assinar");
      await h.capture("orientacao_do_pro_na_conversa_cliente");
      h.partial(subscribe
        ? "A perspectiva cliente apresentou uma ação Assinar. Este caso registra a orientação inicial; a ativação é validada separadamente com um profissional habilitado."
        : "Na perspectiva cliente, a resposta explica o Pro, mas não oferece Assinar. A hipótese de que a pessoa tentou aderir pelo lado errado permanece para confronto com o relato; não é confirmação de defeito no pagamento.");
    }
  },
  {
    id: "pro-sem-cadastro-profissional",
    title: "Tentar conhecer o Pro sem cadastro e seguir a orientação",
    persona: "Carlos, profissional fictício ainda sem cadastro",
    sourceFeedback: [
      "M04: Reberson Gomes relatou dificuldade para contratar o Pro.",
      "Diagnóstico exploratório: separar ausência de conta de falha na ativação do plano."
    ],
    run: async h => {
      await prepare(h, "Profissional novo se cadastra");
      await h.send("quero saber do plano Pro");
      await h.check("A conversa explica a necessidade de cadastro",
        /Você ainda não tem cadastro/.test(await h.readText()));
      await h.check("A orientação oferece Quero me cadastrar",
        await hasButton(h, "Quero me cadastrar"));
      const state = await h.state();
      await h.check("Consultar o Pro sem conta não cria uma assinatura",
        values(state.sessao.assinaturas?.lista).length === 0);
      await h.capture("pro_sem_conta_orientacao_para_cadastro");
      await h.click("Quero me cadastrar");
      await h.click("Fazer cadastro");
      const form = h.page.locator("#flow");
      await h.check("A orientação chega ao formulário de Carlos",
        await form.getByLabel("Nome", { exact: true }).inputValue() === "Carlos Mendes");
      await h.capture("pro_sem_conta_formulario_aberto_sem_credenciais");
      h.note("O caso termina no formulário: demonstra o caminho oferecido à pessoa sem cadastro. A criação da conta e a ativação do Pro têm cenários próprios.");
    }
  },
  {
    id: "pro-profissional-habilitado",
    title: "Ativar o Pro com pagamento de teste e conferir após recarregar",
    persona: "Lia, profissional fictícia aprovada e com sessão ativa",
    sourceFeedback: [
      "M04: Reberson Gomes relatou que não conseguiu contratar o Pro; verificar diferentes pontos de entrada."
    ],
    run: async h => {
      await prepare(h, "Mudança de agenda com reserva");
      h.note("O cenário começa com Lia já cadastrada, aprovada e autenticada. Isso isola a ativação do plano; não prova a facilidade de chegar a essa condição.");
      await h.send("quero saber do plano Pro");
      await h.check("O profissional habilitado recebe a opção Assinar",
        await hasButton(h, "Assinar"));
      await h.capture("pro_oferta_ao_profissional_habilitado");
      await h.click("Assinar");
      let state = await h.state();
      const pending = values(state.sessao.assinaturas?.lista)
        .find(item => item.profissionalId === LIA && item.estado === "aguardando_pagamento");
      await h.check("A adesão aguarda o pagamento de teste de R$ 39,90",
        pending?.valor === 3990);
      await h.click("Ver pagamento");
      await checkDemoPayment(h);
      await h.capture("pro_folha_de_pagamento_simulado");
      await h.click("Pagar no teste", h.page.locator("#folha"));
      state = await waitProvider(h, sessao => values(sessao.assinaturas?.lista)
        .some(item => item.id === pending.id && item.estado === "ativa"));
      const active = state.sessao.assinaturas?.lista?.[pending.id];
      await h.check("O provedor simulado ativa o Plano Pro", active?.estado === "ativa");
      const receipts = (state.sessao.financeiro?.lancamentos || [])
        .filter(item => item.tipo === "mensalidade_recebida" && item.assinaturaId === pending.id);
      await h.check("A mensalidade de teste é registrada uma vez, em R$ 39,90",
        receipts.length === 1 && receipts[0].valor === 3990);
      await h.capture("pro_ativado_apos_pagamento_de_teste");
      state = await reload(h);
      await h.check("A assinatura continua ativa após recarregar",
        state.sessao.assinaturas?.lista?.[pending.id]?.estado === "ativa");
      await h.send("quero saber do plano Pro");
      await h.check("A conversa informa a vigência do Pro após recarregar",
        /Plano Pro.*ativo/.test(await h.readText()));
      await h.capture("pro_ativo_apos_recarregar");
    }
  },
  {
    id: "jornada-bruno-lia",
    title: "Atendimento completo de Bruno com Lia: R$ 190, repasse e avaliação",
    persona: "Bruno, cliente novo; Lia, profissional fictícia aprovada",
    sourceFeedback: [
      "Roteiro solicitado: atendimento de R$ 190 desde o pedido até pagamento, repasse e avaliação.",
      "Pagamentos, profissionais e serviço são simulações do protótipo."
    ],
    run: async h => {
      await prepare(h, "Cliente novo com cadastro");
      await h.control("Moderado");
      await h.send(REFERENCIA);
      await h.check("A busca oferece Lia para o serviço informado",
        await hasButton(h, "Pedir à Lia"));
      await h.capture("oferta_de_profissionais_antes_do_pedido");
      await h.click("Pedir à Lia");
      await h.click("Fazer cadastro");
      const f = h.page.locator("#flow");
      await h.check("O cliente novo é identificado como Bruno Lima",
        await f.getByLabel("Nome", { exact: true }).inputValue() === "Bruno Lima");
      await fillAccess(h, "bruno.roteiro@exemplo.test");
      await f.getByLabel("Li e aceito os termos e a privacidade").check();
      await h.finishFlow("Criar conta e enviar pedido");
      await h.closeRecovery();
      const pedido = await checkBrunoOrder(h, "pending", "O cadastro cria o pedido de Bruno para Lia");
      await h.capture("pedido_enviado_apos_cadastro_cliente");

      const bar = h.page.locator("#barra-demo");
      await h.click(/^Abrir conversa d[ao] Lia/, bar);
      await h.click("Aceitar");
      await checkBrunoOrder(h, "accepted", "A profissional aceita o pedido");
      await h.capture("pedido_aceito_na_conversa_profissional");
      await h.click(/^Voltar para/, bar);
      await h.click("Confirmar");
      await checkBrunoOrder(h, "reserved", "O cliente confirma e reserva o horário");
      await h.capture("horario_confirmado_pelo_cliente");

      h.note("O controle de demonstração avança para depois do serviço. O roteiro não representa um serviço realizado no mundo real.");
      await h.control("Avançar para depois do serviço");
      await h.click(/^Abrir conversa d[ao] Lia/, bar);
      await h.click("Concluí");
      await h.click(/^Manter R\$/);
      await h.click("Só mão de obra");
      await h.capture("profissional_envia_valor_somente_mao_de_obra");
      await h.click(/^Voltar para/, bar);
      await h.click("Está certo");
      await h.click("Ver pagamento");
      await checkDemoPayment(h);
      await h.capture("cliente_confere_pagamento_simulado");
      await h.click("Pagar no teste", h.page.locator("#folha"));

      let state = await waitProvider(h, sessao => values(sessao.financeiro?.repasses)
        .some(item => item.pedidoId === pedido.id && item.estado === "confirmado"));
      const fin = state.sessao.financeiro || {};
      const cobrancas = values(fin.cobrancas)
        .filter(item => item.finalidade === "servico" && item.objetoId === pedido.id);
      const repasses = values(fin.repasses).filter(item => item.pedidoId === pedido.id);
      const lancamentos = (fin.lancamentos || []).filter(item => item.pedidoId === pedido.id);
      await h.check("A cobrança única de R$ 190 é liquidada no provedor simulado",
        cobrancas.length === 1 && cobrancas[0].valor === 19000 && cobrancas[0].estado === "liquidada");
      await h.check("O repasse único de R$ 161,50 é confirmado no provedor simulado",
        repasses.length === 1 && repasses[0].valor === 16150 && repasses[0].estado === "confirmado");
      for (const [tipo, valor] of [["pagamento_recebido", 19000], ["comissao_recebida", 2850], ["repasse", 16150]]) {
        const entries = lancamentos.filter(item => item.tipo === tipo);
        await h.check(`O lançamento ${tipo} ocorre uma vez com o valor esperado`,
          entries.length === 1 && entries[0].valor === valor,
          `Valor esperado em centavos: ${valor}; quantidade observada: ${entries.length}.`);
      }
      await h.capture("cliente_apos_confirmacao_do_pagamento");
      await h.click("Avaliar");
      const sheet = h.page.locator("#folha");
      await sheet.getByRole("radio", { name: /^5 / }).first().check();
      await h.click("Enviar", sheet);
      state = await h.state();
      const complete = (state.sessao.pedidos || []).find(item => item.id === pedido.id);
      await h.check("O atendimento termina concluído e com avaliação cinco",
        complete?.estado === "completed" && complete.avaliacao === 5);
      await h.capture("atendimento_concluido_e_avaliado");
      await h.control("Operação");
      await h.capture("operacao_apos_repasse_confirmado");
      h.note("Os valores conferidos são simulados: R$ 190,00 de pagamento, R$ 28,50 de comissão e R$ 161,50 de repasse. Os eventos do roteiro não representam participantes humanos nem receita real.");
    }
  },
  {
    id: "contestacao-valor-operacao",
    title: "Contestar o valor e receber a resolução simulada da Operação",
    persona: "Mariana e Lia, perfis fictícios, com atendimento já preparado após o serviço",
    sourceFeedback: [
      "Roteiro solicitado: contestação de valor resolvida pela Operação e comunicada às partes."
    ],
    run: async h => {
      await prepare(h, "Pós-serviço: valor, pagamento e avaliação");
      h.note("O cenário começa com atendimento preparado após o serviço. Seus eventos de preparação não provam uma jornada completa executada nesta rodada.");
      await h.capture("cliente_antes_de_contestar_valor");
      await h.click("Tem algo errado");
      await h.check("A contestação informa um protocolo ao cliente",
        /protocolo ZT-\d{4}-\d{4}/.test(await h.readText()));
      let state = await h.state();
      const caso = values(state.sessao.ocorrencias).filter(item => item.status === "aberta").at(-1);
      await h.check("A contestação cria uma ocorrência aberta", Boolean(caso));
      await h.capture("contestacao_aberta_com_protocolo");
      await h.control("Operação");
      const operation = h.page.locator("#tela-operacao");
      await h.check("A Operação exibe a divergência de valor",
        await operation.isVisible() && /Divergência de valor/.test(await operation.innerText()));
      await h.capture("operacao_recebe_contestacao");
      await h.click("Analisar", operation);
      state = await h.state();
      await h.check("A ocorrência passa para análise",
        state.sessao.ocorrencias?.[caso.id]?.status === "em_analise");
      await h.click("Manter valor", operation);
      state = await h.state();
      const resolved = state.sessao.ocorrencias?.[caso.id];
      await h.check("A decisão simulada resolve a ocorrência mantendo o valor",
        resolved?.status === "resolvida" && resolved.decisao?.codigo === "valor_mantido");
      await h.capture("operacao_registra_resolucao");
      await h.control("Cliente");
      const clientText = await h.readText();
      await h.check("O cliente recebe a resolução da equipe e pode conferir o valor novamente",
        /Equipe ZeTech/.test(clientText) && /Está certo\?/.test(clientText)
          && clientText.includes(caso.protocolo));
      await h.capture("resolucao_entregue_ao_cliente");
      await h.control(/^Lia Nunes/);
      const professionalText = await h.readText();
      await h.check("A profissional recebe a comunicação da equipe com o mesmo protocolo",
        /Equipe ZeTech/.test(professionalText) && professionalText.includes(caso.protocolo));
      await h.capture("resolucao_entregue_a_profissional");
    }
  }
];
