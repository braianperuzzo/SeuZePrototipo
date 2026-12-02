"use strict";

/*
 * Regressões externas da V5. Fonte: testes de navegador e módulos do commit
 * cbb59deae90bee144e530270eaa9f1b21b4a7894. Estado de negócio somente lido.
 * Preparações e alterações passam pela UI; clocks são controlados pelo teste.
 * Não representa sessões humanas nem transações financeiras reais.
 */
const { isDeepStrictEqual } = require("node:util");
const REQUEST = "Oi, preciso de um encanador para consertar uma torneira que está pingando. Moro no Centro de Caxias do Sul e queria amanhã à tarde.";
const PASSWORD = "Vento leve sobre a serra! 2026";
const NEW_PASSWORD = "Fogueira azul na praia! 2027";
const BRUNO = "conta-0001";
const MARIANA = "conta-0002";
const LIA = "h4";
const JOANA = "h2";
const values = value => Object.values(value || {});
const flow = h => h.page.locator("#flow");
const byId = (state, id) => state.sessao.pedidos.find(item => item.id === id);

function definition(data) {
  return {
    group: "regressao", personaIds: [], requirements: [], cases: [],
    sourceFeedback: ["Braian solicitou ampliar a qualidade da avaliação; este roteiro técnico não representa uma nova sessão humana."],
    ...data,
  };
}

async function prepare(h, title) {
  await h.scenario(title);
  await h.participant();
  await h.control("Moderado");
  await h.page.locator("#campo").fill("");
}

async function persist(h) {
  await h.page.evaluate(() => window.SeuZe.app.gravado());
}

async function reload(h) {
  await persist(h);
  await h.page.reload({ waitUntil: "domcontentloaded" });
  await h.page.waitForFunction(() => Boolean(window.SeuZe?.app));
  await h.settle();
  const state = await h.state();
  await h.check("Identificação de roteiro preservada após recarga", state.sessao.rodada?.participante === "script");
  return state;
}



async function accessFields(h, email) {
  await flow(h).getByLabel("E-mail", { exact: true }).fill(email);
  await flow(h).getByLabel("Senha", { exact: true }).fill(PASSWORD);
  await flow(h).getByLabel("Confirme a senha", { exact: true }).fill(PASSWORD);
}

async function registerClient(h, email) {
  await h.click("Fazer cadastro");
  await accessFields(h, email);
  await flow(h).getByLabel("Li e aceito os termos e a privacidade").check();
  await h.finishFlow("Criar conta e enviar pedido");
  return h.closeRecovery();
}

async function newClientRequest(h, email) {
  await prepare(h, "Cliente novo com cadastro");
  await h.send(REQUEST);
  await h.click("Pedir à Lia");
  return registerClient(h, email);
}

function latestOrder(state, client, professional) {
  return state.sessao.pedidos.filter(item => item.clienteId === client
    && item.profissionalId === professional && item.estado !== "completed").at(-1);
}

async function noCash(h, name) {
  const state = await h.state();
  await h.check(name, (state.sessao.financeiro?.lancamentos || []).length === 0);
}

async function providerUntil(h, predicate, attempts = 10) {
  for (let index = 0; index < attempts; index += 1) {
    await persist(h);
    const state = await h.state();
    if (predicate(state.sessao)) return state;
    await h.page.clock.runFor(1500);
    await h.settle();
  }
  return h.state();
}

async function settlePage(page) {
  for (let index = 0; index < 40; index += 1) {
    await page.waitForTimeout(15);
    if (await page.evaluate(() => window.SeuZe.app.filasVazias())) {
      await page.clock.runFor(500);
      return;
    }
    await page.clock.runFor(2100);
  }
  throw new Error("A segunda aba não terminou as respostas no limite do roteiro.");
}

module.exports = [
  definition({
    id: "reg-cliente-validacao-retomada", title: "Cadastro cliente: consentimento, fechar sem enviar e retomar",
    persona: "Bruno, cliente fictício inicialmente sem conta", requirements: ["A08"],
    tags: ["cadastro", "validacao", "retomada", "dados-ficticios"],
    preparation: "Cenário Cliente novo com cadastro, selecionado pela UI; cadastro criado durante este roteiro.",
    run: async h => {
      await prepare(h, "Cliente novo com cadastro");
      await h.send(REQUEST);
      await h.click("Pedir à Lia");
      await h.click("Fazer cadastro");
      await h.step("Enviar sem aceitar os termos", "Exibir erro e manter o pedido não enviado, sem criar a conta", async () => {
        await accessFields(h, "bruno.validacao@exemplo.test");
        const terms = flow(h).getByLabel("Li e aceito os termos e a privacidade");
        await h.check("Consentimento começa desmarcado", !(await terms.isChecked()));
        await h.finishFlow("Criar conta e enviar pedido");
        await h.check("O formulário informa a necessidade do aceite", /Marque para continuar/.test(await flow(h).innerText()));
        const state = await h.state();
        await h.check("A conta não foi criada pelo envio inválido", !state.sessao.contas?.[BRUNO]);
        await h.check("O pedido ainda não foi enviado", latestOrder(state, BRUNO, LIA)?.estado === "selected");
        await h.capture("Cadastro bloqueado por falta de consentimento");
      });
      await h.step("Aceitar os termos e fechar antes de enviar", "Preservar a ausência de conta e descartar a senha não enviada", async () => {
        await flow(h).getByLabel("Li e aceito os termos e a privacidade").check();
        await h.closeFlow();
        await h.check("A conversa permite retomar o cadastro", /Quando quiser, toque em Fazer cadastro/.test(await h.readText()));
        await h.click("Fazer cadastro");
        await h.check("A senha não enviada não reaparece no formulário", (await flow(h).getByLabel("Senha", { exact: true }).inputValue()) === "");
        await h.capture("Formulário reaberto sem senha retida");
      });
      await h.step("Concluir o cadastro retomado", "Criar uma conta e um pedido pendente, sem repetir a submissão", async () => {
        await accessFields(h, "bruno.validacao@exemplo.test");
        await flow(h).getByLabel("Li e aceito os termos e a privacidade").check();
        await h.finishFlow("Criar conta e enviar pedido");
        await h.closeRecovery();
        const state = await h.state();
        const pending = state.sessao.pedidos.filter(item => item.clienteId === BRUNO && item.profissionalId === LIA && item.estado === "pending");
        await h.check("Há exatamente um pedido enviado para Lia", pending.length === 1);
        await h.check("A conta de Bruno foi criada", Boolean(state.sessao.contas?.[BRUNO]));
        await h.check("A senha não aparece no texto da conversa", !(await h.readText()).includes(PASSWORD));
        await h.capture("Cadastro concluído após correção e retomada");
        await reload(h);
        await h.check("O mesmo pedido permanece pendente após recarregar", byId(await h.state(), pending[0].id)?.estado === "pending");
        await h.capture("Pedido retomado após recarga");
      });
    },
  }),
  definition({
    id: "reg-acesso-bloqueio-recuperacao", title: "Acesso: cinco erros, bloqueio, recuperação e código descartável",
    persona: "Bruno, cliente fictício com credencial criada neste roteiro", requirements: ["A08", "A13"],
    tags: ["acesso", "bloqueio", "recuperacao", "persistencia"],
    preparation: "Conta fictícia criada pela UI. O código é obtido da tela e utilizado pelo roteiro, sem incluí-lo nas mensagens de verificação; registros técnicos de tela podem conter dados fictícios exibidos pela interface.",
    run: async h => {
      let code;
      await h.step("Criar a conta e guardar o código temporariamente", "Obter código pela tela e conseguir pedir novo acesso após expiração simulada", async () => {
        code = await newClientRequest(h, "bruno.acesso@exemplo.test");
        await h.check("O coletor obteve um código de recuperação pela UI", typeof code === "string" && /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{2}$/.test(code));
        await h.control("Expirar sessão agora");
        await h.send("minha conta");
        await h.click("Entrar");
      });
      await h.step("Tentar cinco senhas incorretas", "Exibir erro genérico e bloquear novas tentativas após a quinta", async () => {
        for (let attempt = 0; attempt < 5; attempt += 1) {
          await flow(h).getByLabel("Senha", { exact: true }).fill(`errada20${attempt}x`);
          await h.finishFlow("Entrar");
          const text = await flow(h).innerText();
          await h.check(`Tentativa incorreta ${attempt + 1} recebe retorno esperado`, attempt < 4 ? /E-mail ou senha incorretos/.test(text) : /Tente de novo às \d{2}:\d{2}/.test(text));
        }
        await h.check("Entrar fica desabilitado durante o bloqueio", await flow(h).getByRole("button", { name: "Entrar", exact: true }).isDisabled());
        await h.capture("Bloqueio após cinco tentativas incorretas");
        await h.closeFlow();
      });
      await h.step("Esperar o prazo no relógio controlado e recuperar", "Permitir trocar a senha com o código válido e gerar outro código", async () => {
        h.note("O teste avança 16 minutos no relógio do navegador para ultrapassar o bloqueio de 15 minutos. Não utiliza o botão de desbloqueio da demonstração.");
        await h.page.clock.fastForward(16 * 60 * 1000);
        await h.settle();
        await h.send("minha conta");
        await h.click("Entrar");
        await flow(h).getByText("Esqueci a senha", { exact: true }).click();
        await flow(h).getByLabel("Código", { exact: true }).fill(code);
        await flow(h).getByLabel("Nova senha", { exact: true }).fill(NEW_PASSWORD);
        await flow(h).getByLabel("Confirme a senha", { exact: true }).fill(NEW_PASSWORD);
        await h.finishFlow("Trocar senha e entrar");
        const newCode = await h.closeRecovery();
        await h.check("A recuperação gira o código descartável", typeof newCode === "string" && newCode !== code);
        await h.check("A conversa confirma a troca da senha", /Senha trocada/.test(await h.readText()));
        await h.capture("Acesso recuperado com senha nova");
        await reload(h);
        await h.send("minha conta");
        await h.click("Abrir minha conta");
        await h.check("Minha conta abre após recarregar a sessão recuperada", await flow(h).isVisible());
        await h.closeFlow();
      });
      await h.step("Reutilizar o código antigo e entrar com a senha nova", "Rejeitar código descartado e aceitar a credencial nova", async () => {
        await h.control("Expirar sessão agora");
        await h.send("minha conta");
        await h.click("Entrar");
        await flow(h).getByText("Esqueci a senha", { exact: true }).click();
        await flow(h).getByLabel("Código", { exact: true }).fill(code);
        await flow(h).getByLabel("Nova senha", { exact: true }).fill("Nuvens roxas sobre pinheiros! 2028");
        await flow(h).getByLabel("Confirme a senha", { exact: true }).fill("Nuvens roxas sobre pinheiros! 2028");
        await h.finishFlow("Trocar senha e entrar");
        await h.check("Código anterior é rejeitado", /E-mail ou código incorretos/.test(await flow(h).innerText()));
        await h.closeFlow();
        await h.send("minha conta");
        await h.click("Entrar");
        await flow(h).getByLabel("Senha", { exact: true }).fill(NEW_PASSWORD);
        await h.finishFlow("Entrar");
        await h.check("Senha nova confirma o acesso", /Acesso confirmado/.test(await h.readText()));
        const text = await h.readText();
        await h.check("Segredos fictícios não foram devolvidos no chat", ![PASSWORD, NEW_PASSWORD, code].some(secret => text.includes(secret)));
        await h.capture("Acesso com senha nova após rejeitar código antigo");
      });
      code = null;
    },
  }),
  definition({
    id: "reg-negociacao-revisao-recusa", title: "Negociação: R$ 175 às 14h, proposta de R$ 155 às 16h e revisão de R$ 165",
    persona: "Mariana e Joana, perfis fictícios com sessão ativa", requirements: ["A02"],
    tags: ["negociacao", "revisao", "recusa", "recarga", "centavos"],
    preparation: "O cenário Profissional com pedido recebido prepara Mariana e um pedido histórico pendente para Joana, sem exigência de sinal. Esta rodada negocia pela interface e verifica a reserva legada sem pagamento.",
    run: async h => {
      await prepare(h, "Profissional com pedido recebido");
      const initial = latestOrder(await h.state(), MARIANA, JOANA);
      await h.check("A base é Joana por R$ 175 na quinta às 14h", initial?.estimativa === 175 && initial.vaga?.hora === "14:00" && initial.vaga?.dia === "2026-12-03");
      await h.step("Enviar R$ 155 às 16h e recarregar a perspectiva destinatária", "Guardar a proposta sem alterar a estimativa ou reservar automaticamente", async () => {
        await h.send("ofereço 155 na quinta às 16h");
        await h.click("Enviar proposta");
        let state = await h.state();
        const proposed = values(state.sessao.propostas).find(item => item.pedidoId === initial.id && item.estado === "enviada");
        await h.check("Proposta enviada conserva preço e horário solicitados", proposed?.maoDeObra === 15500 && proposed.vaga?.hora === "16:00");
        await h.check("Enviar proposta não altera a base nem significa aceite", byId(state, initial.id).estado === "pending" && byId(state, initial.id).estimativa === 175 && byId(state, initial.id).vaga.hora === "14:00");
        await noCash(h, "O envio não movimenta caixa");
        await h.profile(/^Joana Prado/);
        await reload(h);
        await h.capture("Proposta recebida após recarga da profissional");
        await h.click("Recusar proposta");
        state = await h.state();
        await h.check("A recusa é registrada sem substituir a base", state.sessao.propostas[proposed.id].estado === "recusada" && byId(state, initial.id).estimativa === 175 && byId(state, initial.id).vaga.hora === "14:00");
        await noCash(h, "Recusar proposta não movimenta caixa");
        await h.capture("Recusa mantém as condições anteriores");
      });
      await h.step("Repetir R$ 155 às 16h e contrapropor R$ 165", "Vincular a contraproposta à revisão anterior e aguardar o cliente", async () => {
        await h.profile(/^Mariana Alves/);
        await h.send("ofereço 155 na quinta às 16h");
        await h.click("Enviar proposta");
        const before = values((await h.state()).sessao.propostas).find(item => item.pedidoId === initial.id && item.estado === "enviada");
        await h.profile(/^Joana Prado/);
        await h.click("Contrapropor");
        await h.send("165");
        await h.click("Enviar proposta");
        const state = await h.state();
        const revised = values(state.sessao.propostas).find(item => item.pedidoId === initial.id && item.estado === "enviada");
        await h.check("Contraproposta correta, com vínculo de revisão", revised?.maoDeObra === 16500 && revised.vaga?.hora === "16:00" && revised.parentId === before.id && revised.autorPapel === "profissional");
        await h.check("A revisão anterior foi substituída", state.sessao.propostas[before.id].estado === "substituida");
        await noCash(h, "Contraproposta ainda não movimenta caixa");
        await h.capture("Contraproposta de R$165 enviada");
      });
      await h.step("Cliente aceita a revisão vigente e confirma a reserva", "Reservar o mesmo pedido por R$ 165 às 16h, sem criar outro pedido", async () => {
        await h.profile(/^Mariana Alves/);
        await reload(h);
        await h.click("Aceitar R$ 165");
        await h.click("Seguir com a reserva");
        const state = await h.state();
        const reserved = byId(state, initial.id);
        const agreement = state.sessao.propostas[reserved.acordoId];
        await h.check("A reserva usa valor e horário da revisão aceita", reserved.estado === "reserved" && reserved.estimativa === 165 && reserved.vaga.hora === "16:00" && agreement?.maoDeObra === 16500 && agreement.estado === "aceita");
        await h.check("Há uma única reserva desse pedido", state.sessao.pedidos.filter(item => item.id === initial.id && item.estado === "reserved").length === 1);
        await noCash(h, "A reserva ainda não registra pagamento");
        await h.capture("Reserva confirmada após negociação bilateral");
      });
    },
  }),
  definition({
    id: "reg-agenda-reserva-cancelamento", title: "Alterar a agenda preserva reserva; cancelamento explícito comunica às partes",
    persona: "Lia e Mariana, perfis fictícios com serviço reservado", requirements: ["A07", "A08"],
    tags: ["agenda", "reserva", "cancelamento", "comunicacao"],
    preparation: "Cenário Mudança de agenda com reserva prepara um serviço existente; não comprova os passos anteriores à reserva.",
    run: async h => {
      await prepare(h, "Mudança de agenda com reserva");
      const initial = latestOrder(await h.state(), MARIANA, LIA);
      await h.check("Existe uma reserva inicial para o teste", initial?.estado === "reserved");
      await h.step("Retirar quinta-feira da agenda e revisar", "Explicar a reserva existente e mantê-la marcada após salvar", async () => {
        await h.send("minha agenda");
        await h.click("Abrir agenda");
        await flow(h).getByLabel("Quinta").uncheck();
        await h.finishFlow("Revisar");
        await h.check("Revisão informa que o horário permanece marcado", /Esse horário continua marcado/.test(await flow(h).innerText()));
        await h.capture("Revisão da agenda informa a reserva existente");
        await h.finishFlow("Salvar agenda");
        await h.check("Salvar a agenda mantém a mesma reserva", byId(await h.state(), initial.id)?.estado === "reserved");
        await h.check("A conversa orienta remarcar ou cancelar explicitamente", /remarque ou cancele esse serviço antes/.test(await h.readText()));
      });
      await h.step("Cliente cancela explicitamente", "Cancelar somente o pedido escolhido e comunicar liberação do horário", async () => {
        await h.profile(/^Mariana Alves/);
        await h.send("Quero cancelar");
        await h.click("Sim, cancelar");
        await h.check("O pedido reservado foi cancelado", byId(await h.state(), initial.id)?.estado === "cancelled");
        await h.check("O cliente recebe confirmação e liberação", /cancelei o pedido com a Lia e o horário foi liberado/.test(await h.readText()));
        await h.capture("Cliente recebe confirmação do cancelamento");
        await h.profile(/^Lia Nunes/);
        await h.check("A profissional recebe o cancelamento", /cancelou o atendimento/.test(await h.readText()) && /horário voltou a ficar livre/.test(await h.readText()));
        await noCash(h, "Cancelamento de serviço ainda não pago não movimenta caixa");
        await h.capture("Profissional recebe aviso de cancelamento");
      });
    },
  }),
  definition({
    id: "reg-vaga-ocupada-durante-cadastro", title: "Revalidar a vaga quando ela é ocupada durante o cadastro",
    persona: "Bruno e Lia, perfis fictícios", requirements: ["A07", "A08"],
    tags: ["vaga", "concorrencia-simulada", "cadastro", "revalidacao"],
    preparation: "Cliente novo; o controle Ocupar o horário escolhido representa uma ocupação externa, sem outra pessoa ou dispositivo real.",
    run: async h => {
      await prepare(h, "Cliente novo com cadastro");
      await h.send(REQUEST);
      await h.click("Pedir à Lia");
      const initial = latestOrder(await h.state(), BRUNO, LIA);
      await h.check("Pedido selecionado aguarda cadastro", initial?.estado === "selected");
      await h.step("Ocupar a vaga enquanto o cadastro está pendente", "Revalidar a disponibilidade antes de enviar o pedido", async () => {
        await h.control("Ocupar o horário escolhido");
        const before = (await h.state()).sessao;
        await registerClient(h, "bruno.conflito@exemplo.test");
        const state = await h.state();
        await h.check("A conta foi criada mesmo com perda da vaga", Boolean(state.sessao.contas?.[BRUNO]));
        await h.check("Pedidos e versões permanecem iguais depois do cadastro", isDeepStrictEqual(state.sessao.pedidos, before.pedidos));
        await h.check("A ocupação externa permanece e nenhuma reserva ou proposta foi criada", isDeepStrictEqual(state.sessao.agenda, before.agenda) && isDeepStrictEqual(state.sessao.propostas, before.propostas));
        await h.check("A tentativa de envio foi consumida", !state.sessao.aparelho.pendentes[BRUNO]);
        await h.check("A conversa explica o conflito e oferece alternativas", /horário.*ocupado/.test(await h.readText()) && /Quer\?|outras opções/.test(await h.readText()));
        await h.check("O conflito preserva todo o financeiro", isDeepStrictEqual(state.sessao.financeiro, before.financeiro));
        await h.capture("Vaga revalidada depois do cadastro");
        const restored = await reload(h);
        await h.check("A conta e o pedido selecionado sobrevivem à recarga", restored.sessao.contas[BRUNO]?.email === "bruno.conflito@exemplo.test" && byId(restored, initial.id)?.estado === "selected");
      });
    },
  }),
  definition({
    id: "reg-proposta-expirada", title: "Proposta vencida mantém as condições originais e não movimenta caixa",
    persona: "Mariana e Joana, perfis fictícios", requirements: ["A02"],
    tags: ["negociacao", "expiracao", "relogio-controlado"],
    preparation: "Pedido preparado para Joana por R$175 às14h; proposta criada pela UI e prazo avançado pelo relógio do navegador.",
    run: async h => {
      await prepare(h, "Profissional com pedido recebido");
      const initial = latestOrder(await h.state(), MARIANA, JOANA);
      await h.step("Enviar uma proposta e deixar vencer", "Expirar a proposta após o prazo sem confirmar valor ou reserva", async () => {
        await h.send("ofereço 155 na quinta às 16h");
        await h.click("Enviar proposta");
        const proposal = values((await h.state()).sessao.propostas).find(item => item.pedidoId === initial.id && item.estado === "enviada");
        await h.check("A proposta tem prazo e está aberta", Boolean(proposal && proposal.validaAte > proposal.criadaEm));
        await h.capture("Proposta aberta antes de vencer");
        await h.page.clock.fastForward(16 * 60 * 1000);
        await h.settle();
        await reload(h);
        const state = await h.state();
        await h.check("A proposta está expirada", state.sessao.propostas[proposal.id]?.estado === "expirada");
        const order = byId(state, initial.id);
        await h.check("A expiração mantém estimativa e horário anteriores", order.estimativa === initial.estimativa && order.vaga.hora === initial.vaga.hora && order.estado !== "reserved");
        await noCash(h, "Proposta vencida não gera caixa");
        await h.capture("Retomada depois do vencimento da proposta");
      });
    },
  }),
  definition({
    id: "reg-pagamento-duas-abas", title: "Pagar a mesma cobrança em duas abas sem duplicar pagamento ou repasse",
    persona: "Mariana, mesma conta fictícia em duas abas do mesmo contexto", requirements: ["A03", "A05"],
    tags: ["pagamento", "concorrencia", "duas-abas", "idempotencia"],
    preparation: "Pós-serviço preparado. Duas abas compartilham somente o contexto isolado do teste, não contas pessoais ou aparelhos distintos.",
    run: async h => {
      await prepare(h, "Pós-serviço: valor, pagamento e avaliação");
      await h.click("Está certo");
      await persist(h);
      const other = await h.page.context().newPage();
      try {
        // O relógio instalado no executor já vale para todo o BrowserContext.
        // A segunda aba o herda; reinstalar ou avançar em paralelo altera o ensaio.
        other.setDefaultTimeout(10000);
        await other.goto(h.page.url(), { waitUntil: "domcontentloaded" });
        await other.waitForFunction(() => Boolean(window.SeuZe?.app));
        await settlePage(other);
        await h.check("A segunda aba pertence à rodada de roteiro", await other.evaluate(() => window.SeuZe.app.sessao().rodada.participante === "script"));
        await h.step("Confirmar o mesmo pagamento nas duas abas", "Conciliar uma única cobrança, comissão e transferência", async () => {
          await Promise.all([
            h.click("Ver pagamento"),
            other.getByRole("button", { name: "Ver pagamento", exact: true }).last().click(),
          ]);
          await h.capture("Mesma cobrança aberta para pagamento concorrente");
          await Promise.all([h.page, other].map(page => page.locator("#folha").getByRole("button", { name: "Pagar com Pix", exact: true }).click()));
          await h.page.clock.runFor(6500);
          for (let index = 0; index < 8; index += 1) {
            await Promise.all([h.page, other].map(page => page.evaluate(() => window.SeuZe.app.gravado())));
            if (values((await h.state()).sessao.financeiro.repasses).some(item => item.estado === "confirmado")) break;
            await h.page.clock.runFor(1500);
          }
          await h.settle();
          await settlePage(other);
          const state = await reload(h);
          const fin = state.sessao.financeiro;
          await h.check("Existe uma única cobrança de R$190", values(fin.cobrancas).length === 1 && values(fin.cobrancas)[0].valor === 19000);
          for (const [type, amount] of [["pagamento_recebido", 19000], ["comissao_recebida", 2850], ["repasse", 16150]]) {
            const entries = fin.lancamentos.filter(item => item.tipo === type);
            await h.check(`Unicidade do lançamento ${type}`, entries.length === 1 && entries[0].valor === amount);
          }
          await h.check("Um único repasse foi confirmado", values(fin.repasses).length === 1 && values(fin.repasses)[0].estado === "confirmado");
          await h.capture("Pagamento concorrente conciliado após recarga");
          h.note("A segunda aba aparece no trace do contexto. Esta concorrência local não comprova sincronização entre aparelhos ou um PSP real.");
        });
      } finally { await other.close(); }
    },
  }),
  definition({
    id: "reg-provedor-falha-estorno", title: "Falha de pagamento, nova tentativa, repasse reenviado e estorno posterior",
    persona: "Mariana, Lia e Operação, todos em simulação", requirements: ["A05"],
    tags: ["provedor", "falha", "retry", "repasse", "estorno", "recarga"],
    preparation: "Atendimento preparado após serviço; modos de falha e pausa são controles explícitos do provedor simulado.",
    run: async h => {
      await prepare(h, "Pós-serviço: valor, pagamento e avaliação");
      await h.click("Está certo");
      await h.step("Pausar e falhar o pagamento após recarga", "Preservar pendência e registrar falha sem recebimento", async () => {
        await h.control("Pausar confirmações");
        await h.click("Ver pagamento");
        await h.click("Pagar com Pix", h.page.locator("#folha"));
        let state = await reload(h);
        await h.check("Cobrança permanece pendente com provedor pausado", values(state.sessao.financeiro.cobrancas)[0]?.estado === "pendente");
        await h.control("Falhar pagamento");
        state = await providerUntil(h, sessao => values(sessao.financeiro.cobrancas)[0]?.estado === "falhou");
        await h.check("A falha do pagamento é registrada", values(state.sessao.financeiro.cobrancas)[0]?.estado === "falhou");
        const cashTypes = new Set(["pagamento_recebido", "comissao_recebida", "repasse", "estorno"]);
        await h.check("Pagamento falho não gera recebimento ou saída de caixa", !state.sessao.financeiro.lancamentos.some(entry => cashTypes.has(entry.tipo)));
        await h.capture("Pagamento falho após pausa e recarga");
      });
      await h.step("Gerar novo código e tratar falha no repasse", "Receber uma vez e confirmar uma única transferência após reenvio", async () => {
        await reload(h);
        await h.click("Ver pagamento");
        await h.click("Gerar novo código", h.page.locator("#folha"));
        await h.control("Falhar repasse");
        await h.click("Ver pagamento");
        await h.click("Pagar com Pix", h.page.locator("#folha"));
        let state = await providerUntil(h, sessao => values(sessao.financeiro.repasses)[0]?.estado === "falhou");
        await h.check("A falha do repasse aparece sem apagar o recebimento", values(state.sessao.financeiro.repasses)[0]?.estado === "falhou" && state.sessao.financeiro.lancamentos.filter(item => item.tipo === "pagamento_recebido").length === 1);
        await reload(h);
        await h.control("Confirmar normalmente");
        await h.control("Operação ZeTech");
        await h.click("Reenviar repasse", h.page.locator("#tela-operacao"));
        state = await providerUntil(h, sessao => values(sessao.financeiro.repasses)[0]?.estado === "confirmado");
        await h.check("Reenvio confirma um repasse", values(state.sessao.financeiro.repasses)[0]?.estado === "confirmado" && state.sessao.financeiro.lancamentos.filter(item => item.tipo === "repasse").length === 1);
        await h.capture("Operação reenvia o repasse simulado");
      });
      await h.step("Solicitar e aprovar devolução depois do repasse", "Registrar estorno e divergência para conciliação sem duplicar o repasse original", async () => {
        await h.control("Cliente");
        await h.send("quero pedir estorno");
        await h.click("Solicitar análise");
        await h.capture("Cliente pede análise do estorno");
        await h.control("Operação ZeTech");
        await h.click("Aprovar devolução", h.page.locator("#tela-operacao"));
        await providerUntil(h, sessao => values(sessao.financeiro.estornos)[0]?.estado === "estornado");
        let state = await reload(h);
        await h.check("Estorno confirmado persiste após recarga", values(state.sessao.financeiro.estornos)[0]?.estado === "estornado");
        await h.check("Estorno posterior gera divergência específica sem segundo repasse", values(state.sessao.financeiro.divergencias)[0]?.tipo === "estorno_pos_repasse" && state.sessao.financeiro.lancamentos.filter(item => item.tipo === "repasse").length === 1);
        await h.capture("Devolução posterior ao repasse exige conciliação");
        await h.click("Marcar conciliada", h.page.locator("#tela-operacao"));
        state = await h.state();
        await h.check("A Operação registra a conciliação", values(state.sessao.financeiro.divergencias)[0]?.estado === "resolvida");
        await h.control("Cliente");
        await h.check("Cliente recebe retorno da devolução", /devolu|estorn/i.test(await h.readText()));
        await h.capture("Cliente recebe retorno do estorno simulado");
        h.note("Esta sequência cobre estorno depois do repasse. Não substitui o teste de devolução antes da transferência nem valida dinheiro real.");
      });
    },
  }),
  definition({
    id: "reg-suporte-reabertura", title: "Reabrir uma ocorrência resolvida preservando o protocolo e o histórico",
    persona: "Mariana, Lia e Operação fictícias", requirements: ["A10"],
    tags: ["suporte", "protocolo", "reabertura", "historico"],
    preparation: "Pós-serviço preparado; contestação, resolução e reabertura executadas pela interface nesta rodada.",
    run: async h => {
      await prepare(h, "Pós-serviço: valor, pagamento e avaliação");
      await h.contestarValor();
      const original = values((await h.state()).sessao.ocorrencias).find(item => item.status === "aberta");
      await h.check("Contestação cria uma ocorrência", Boolean(original));
      await h.step("Resolver a primeira análise", "Registrar decisão e manter o protocolo rastreável", async () => {
        await h.profile(/^Lia Nunes/);
        await h.revisarValor(null, "escopo");
        await h.control("Cliente");
        await h.click("Aprovar valor revisado");
        const state = await h.state();
        await h.check("Ocorrência foi resolvida pelo aceite do cliente", state.sessao.ocorrencias[original.id].status === "resolvida" && state.sessao.ocorrencias[original.id].decisao?.codigo === "valor_aceito");
        await h.capture("Primeira análise resolvida");
      });
      await h.step("Cliente consulta e reabre o caso", "Reabrir a mesma ocorrência, sem gerar protocolo duplicado", async () => {
        await h.control("Cliente");
        await h.send("meu protocolo");
        await h.click("Reabrir caso");
        const sheet = h.page.locator("#folha");
        await sheet.getByRole("radio", { name: new RegExp(original.protocolo) }).first().check();
        await h.click("Enviar", sheet);
        await h.click("Informar motivo");
        await h.page.locator("#flow").getByLabel("Motivo", { exact: true }).selectOption("outro");
        await h.finishFlow("Registrar");
        const state = await h.state();
        const reopened = state.sessao.ocorrencias[original.id];
        await h.check("Reabertura conserva ID e protocolo", reopened.status === "aberta" && reopened.protocolo === original.protocolo);
        await h.check("Histórico registra reabertura, sem ocorrência duplicada", reopened.historico.some(item => item.acao === "reaberta") && values(state.sessao.ocorrencias).length === 1);
        await h.check("Cliente recebe o mesmo protocolo e a situação da cobrança", (await h.readText()).includes(`Protocolo ${original.protocolo}`)
          && reopened.proximoPasso === "operacao" && reopened.bloqueios.cobranca && values(state.sessao.financeiro.cobrancas).every(c => c.estado === "cancelada"));
        await h.capture("Cliente reabre o mesmo protocolo");
        await h.control("Operação ZeTech");
        await h.check("A ocorrência reaberta retorna à Operação", (await h.page.locator("#tela-operacao").innerText()).includes(original.protocolo));
        await h.capture("Operação recebe novamente a ocorrência");
        await h.check("Reabrir suporte não gera recebimento, estorno ou repasse", state.sessao.financeiro.lancamentos.every(l => ["comissao_reconhecida", "obrigacao_profissional"].includes(l.tipo)));
      });
    },
  }),
  definition({
    id: "reg-teclado-foco-formulario", title: "Teclado: lista, Escape, foco e correção de formulário",
    persona: "Usuário fictício operando por teclado; não representa diagnóstico ou condição pessoal", requirements: ["A08", "A12", "A13"],
    tags: ["teclado", "foco", "validacao", "acessibilidade-parcial"],
    preparation: "Cliente novo em contexto isolado. Verifica comportamentos de teclado no navegador; não executa leitor de tela ou teclado virtual de aparelho físico.",
    run: async h => {
      await prepare(h, "Cliente novo com cadastro");
      await h.step("Abrir e fechar lista pelo teclado", "Restituir foco ao controle de origem e manter semântica de log da conversa", async () => {
        await h.page.locator("#campo").focus();
        await h.page.keyboard.type("Oi");
        await h.page.keyboard.press("Enter");
        await h.settle();
        await h.page.getByRole("button", { name: "Ver serviços", exact: true }).last().focus();
        await h.page.keyboard.press("Enter");
        await h.check("Lista abre com foco em uma opção de rádio", await h.page.locator("#folha").isVisible() && await h.page.evaluate(() => document.activeElement.type === "radio"));
        await h.page.keyboard.press("Escape");
        await h.page.locator("#folha").waitFor({ state: "hidden" });
        await h.page.getByRole("button", { name: "Emojis", exact: true }).focus();
        await h.page.keyboard.press("Enter");
        await h.page.keyboard.press("Escape");
        await h.page.locator("#folha").waitFor({ state: "hidden" });
        await h.check("Escape restitui foco a Emojis", await h.page.evaluate(() => document.activeElement.getAttribute("aria-label") === "Emojis"));
        const log = h.page.locator("#mensagens");
        await h.check("Conversa informa atualizações de forma não interruptiva", await log.getAttribute("role") === "log" && await log.getAttribute("aria-live") === "polite");
        await h.capture("Foco restaurado ao fechar folha por Escape");
      });
      await h.step("Abrir menu, navegar com setas e fechar com Escape", "Fechar o menu e devolver foco a Mais opções", async () => {
        await h.page.getByRole("button", { name: "Mais opções", exact: true }).focus();
        await h.page.keyboard.press("Enter");
        await h.page.getByRole("menu").waitFor();
        await h.page.keyboard.press("ArrowDown");
        await h.page.keyboard.press("ArrowDown");
        await h.page.keyboard.press("Escape");
        await h.check("Menu fechado após uso de setas e Escape", !(await h.page.getByRole("menu").isVisible()));
        await h.check("Foco devolvido ao botão do menu", await h.page.evaluate(() => document.activeElement.getAttribute("aria-label") === "Mais opções"));
      });
      await h.step("Corrigir nome e e-mail com teclado", "Exibir erro associado, focar o campo inválido e concluir após corrigir", async () => {
        await h.send(REQUEST);
        await h.click("Pedir à Lia");
        await h.click("Fazer cadastro");
        const name = flow(h).getByLabel("Nome", { exact: true });
        await name.fill("B");
        await name.press("Tab");
        await h.check("Nome inválido tem sinalização programática", await name.getAttribute("aria-invalid") === "true" && /Digite seu nome/.test(await flow(h).innerText()));
        await name.fill("Bruna Teixeira");
        await name.press("Enter");
        await h.check("Enter avança do nome para o e-mail", await h.page.evaluate(() => document.activeElement.id === "flow-campo-email"));
        await accessFields(h, "bruna@exemplo");
        await flow(h).getByLabel("Li e aceito os termos e a privacidade").check();
        await h.finishFlow("Criar conta e enviar pedido");
        await h.check("Envio inválido direciona foco ao e-mail", await h.page.evaluate(() => document.activeElement.id === "flow-campo-email") && /E-mail inválido/.test(await flow(h).innerText()));
        await h.capture("Erro de e-mail com foco no campo correto");
        await flow(h).getByLabel("E-mail", { exact: true }).fill("bruna.teclado@exemplo.test");
        const footer = await flow(h).locator(".flow-botao-principal").boundingBox();
        const viewport = h.page.viewportSize();
        await h.check("A ação principal está dentro da altura visível", Boolean(footer && viewport && footer.y >= 0 && footer.y + footer.height <= viewport.height + 1));
        await h.finishFlow("Criar conta e enviar pedido");
        await h.closeRecovery();
        await h.check("Cadastro corrigido conclui com o nome digitado", /Bruna Teixeira/.test(await h.readText()) && /Pronto, Bruna\./.test(await h.readText()));
        await h.capture("Formulário concluído após correção por teclado");
      });
      h.note("Este cenário verifica foco, Escape, Enter e validações observáveis. Não atesta conformidade integral de acessibilidade nem experiência de leitor de tela.");
    },
  }),
];
