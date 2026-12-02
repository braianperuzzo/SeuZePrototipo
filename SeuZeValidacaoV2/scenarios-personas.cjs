"use strict";

const personas = require("./personas.cjs");
const original = require("./scenarios.cjs");
const PASSWORD = "Vento leve sobre a serra! 2026";
const REF = "Oi, preciso de um encanador para consertar uma torneira que está pingando. Moro no Centro de Caxias do Sul e queria amanhã à tarde.";
const names = { bruno: "Bruno Lima", mariana: "Mariana Alves", helena: "Helena Martins", otavio: "Otávio Moreira", carlos: "Carlos Mendes", lia: "Lia Nunes", joana: "Joana Prado", ana: "Ana Paula Ribeiro", nina: "Nina Valim", rita: "Rita de Cássia Souza" };
const values = value => Object.values(value || {});
const button = (h, name, scope = h.page) => scope.getByRole("button", { name, exact: typeof name === "string" }).last();
const visible = (h, name, scope) => button(h, name, scope).isVisible();
const lastBot = h => h.page.locator("#mensagens .linha-entrada").last().innerText();
const current = s => (s.pedidos || []).find(p => p.id === s.atualId) || (s.pedidos || []).at(-1);
const ofOrder = (items, id) => values(items).filter(item => item.pedidoId === id || item.objetoId === id);

async function profile(h, id) {
  const name = names[id];
  if (!name) throw new Error(`Perfil de aplicativo não mapeado: ${id}`);
  await h.profile(name);
  await h.participant();
  await h.page.locator("#campo").fill("");
}
async function start(h, id = "bruno") {
  await h.scenario("Cliente novo com cadastro");
  await h.control("Moderado");
  if (id !== "bruno") await profile(h, id);
  await h.page.locator("#campo").fill("");
}

async function access(h, alias) {
  const f = h.page.locator("#flow");
  await f.getByLabel("E-mail", { exact: true }).fill(`${alias}@exemplo.test`);
  await f.getByLabel("Senha", { exact: true }).fill(PASSWORD);
  await f.getByLabel("Confirme a senha", { exact: true }).fill(PASSWORD);
}
async function customerSignup(h, name, alias) {
  await h.click("Fazer cadastro");
  const f = h.page.locator("#flow");
  if (name) await f.getByLabel("Nome", { exact: true }).fill(name);
  await access(h, alias);
  await f.getByLabel("Li e aceito os termos e a privacidade").check();
  await h.finishFlow("Criar conta e enviar pedido");
  await h.closeRecovery();
}
async function professionalSignup(h, { pendingOnly = true, nome, contaId = "conta-0003" } = {}) {
  const f = h.page.locator("#flow");
  if (!(await f.evaluate(e => e.open))) await h.click("Fazer cadastro");
  await h.capture("Carlos: identificação antes do preenchimento");
  if (nome) await f.getByLabel("Nome", { exact: true }).fill(nome);
  await access(h, "carlos.ensaio");
  await h.finishFlow("Continuar");
  await f.getByLabel("Eletricidade").check();
  await f.getByLabel("tomadas").check();
  await h.finishFlow("Continuar");
  await f.getByLabel("Região", { exact: true }).selectOption({ label: "Caxias do Sul e Serra Gaúcha" });
  await f.getByLabel("Caxias do Sul").check();
  for (const day of ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"]) await f.getByLabel(day).check();
  await f.getByLabel("Manhã (8h às 12h)").check();
  await f.getByLabel("Tarde (13h às 18h)").check();
  await h.capture("Carlos: região e disponibilidade");
  await h.finishFlow("Continuar");
  await f.getByLabel("Valor base (R$)").fill("150");
  await f.getByLabel(/Aceito a comissão de 15%/).check();
  await h.capture("Carlos: preço e aceite antes de enviar");
  await h.finishFlow("Enviar cadastro");
  await h.closeRecovery();
  h.check("Cadastro enviado para análise", (await h.state()).sessao.contas?.[contaId]?.profissional?.situacao === "em_analise");
  if (!pendingOnly) await h.control("Aprovar cadastro");
}
async function waitProvider(h, predicate) {
  for (let i = 0; i < 12; i += 1) {
    await h.page.evaluate(() => window.SeuZe.app.gravado());
    const s = (await h.state()).sessao;
    if (predicate(s)) return s;
    await h.page.clock.runFor(1500);
    await h.settle();
  }
  return (await h.state()).sessao;
}
async function pay(h) {
  await h.click("Ver pagamento");
  const sheet = h.page.locator("#folha");
  h.check("Cobrança identifica que nenhum dinheiro real será movimentado", /Pagamento de teste. Nenhum dinheiro será movimentado/.test(await sheet.innerText()));
  await h.capture("Folha do pagamento simulado");
  await h.click("Pagar com Pix", sheet);
}
async function activeOffers(h) {
  const s = (await h.state()).sessao;
  const p = current(s);
  if (!p) return [];
  const validIds = new Set((s.mensagens || []).filter(message => {
    const link = message.vinculo;
    return !message.usada && link?.pedidoId === p.id && link.versao === p.versao
      && (link.estadosValidos || []).includes(p.estado)
      && (!link.etapa || ["opcoes", "escolhido"].includes(s.fluxo?.[p.id]?.etapa));
  }).map(message => message.id));
  const all = h.page.getByRole("button", { name: /^Pedir (à|ao) / });
  const result = [];
  for (let i = 0; i < await all.count(); i += 1) {
    const candidate = all.nth(i);
    const messageId = await candidate.evaluate(element => element.closest(".linha")?.dataset.id);
    if (validIds.has(messageId) && await candidate.isVisible() && await candidate.isEnabled()) result.push(await candidate.innerText());
  }
  return result;
}
async function finding(h, id, title, expected, observed, severity = "medium") {
  await h.finding({ id, severity, title, expected, observed });
  h.partial(`${title}: ${observed}`);
}
function attach(id, title, requirements, cases, preparation, run) {
  const persona = personas.find(p => p.id === `SIM-${id}`);
  return {
    id: `persona-${id.toLowerCase()}-${persona.name.split(" ")[0].normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()}`,
    title: `${persona.id} · ${title}`, persona: persona.name, personaIds: [persona.id], group: "personas", requirements, cases,
    preparation, sourceFeedback: [persona.mappingNote, ...cases.map(m => ({ M01: "Avaliação funcional do sinal abatível de teste na reserva.", M02: "Tafarel: clareza dos canais e do acesso à demonstração.", M03: "Braian: localizar em que etapa o cadastro profissional para.", M04: "Reberson: tentativa de assinar o Pro por entradas diferentes." })[m])],
    run: async h => {
      h.note(`Ficha ${persona.id}: ${persona.name}, ${persona.city}/${persona.state}. ${persona.mappingNote}`);
      h.note("Idade, ocupação e familiaridade são atributos fictícios de ensaio. A execução continua identificada como script e não é uma sessão humana.");
      await run(h, persona);
    },
  };
}

// Jornada por UI desde a solicitação. Nenhum pedido é injetado por evaluate.
async function journey(h, { newCustomer = false, dispute = false, guaranteeProbe = false } = {}) {
  let orderId;
  await h.step("Solicitar Lia e identificar o pedido", "Um pedido novo para Lia; a conta nova é criada quando necessário", async () => {
    await h.scenario(newCustomer ? "Cliente novo com cadastro" : "Demonstração principal");
    await h.control("Moderado");
    await h.send(REF);
    h.check("Lia aparece entre as opções", await visible(h, "Pedir à Lia"));
    await h.capture("Opções antes de solicitar Lia");
    await h.click("Pedir à Lia");
    if (newCustomer) await customerSignup(h, "Bruno Lima", "bruno.ensaio");
    const p = current((await h.state()).sessao);
    h.check("Pedido novo aguarda resposta", p?.estado === "pending" && p.profissionalId === "h4");
    orderId = p.id;
    await h.capture("Pedido enviado e ainda não reservado");
  });
  await h.step("Aceitar e reservar com as duas perspectivas", "Aceite da profissional e confirmação da cliente identificam o mesmo pedido", async () => {
    const bar = h.page.locator("#barra-demo");
    await h.click(/^Abrir conversa d[ao] Lia/, bar);
    await h.click("Aceitar");
    await h.click(/^Voltar para/, bar);
    await h.click("Seguir com a reserva");
    let s = (await h.state()).sessao;
    const [sinal] = ofOrder(s.financeiro?.cobrancas, orderId);
    h.check("Aceite bilateral cria pré-reserva e obrigação de sinal de R$ 38", s.pedidos.find(p => p.id === orderId)?.estado === "accepted"
      && sinal?.finalidade === "sinal" && sinal.valor === 3800 && sinal.estado === "pendente");
    h.check("Sem recebimento ou repasse no aceite", ofOrder(s.financeiro?.lancamentos, orderId).length === 0 && ofOrder(s.financeiro?.repasses, orderId).length === 0);
    await pay(h);
    s = await waitProvider(h, state => state.pedidos.find(p => p.id === orderId)?.estado === "reserved");
    const recebido = s.financeiro.cobrancas[sinal.id];
    h.check("O provedor confirma a reserva e emite recibo de sinal", s.pedidos.find(p => p.id === orderId)?.estado === "reserved"
      && recebido.transacaoId && recebido.eventoProvedorId && /Sinal confirmado.*RC-/.test(await h.readText()));
    if (guaranteeProbe) {
      h.check("Sinal não libera repasse ou comissão", ofOrder(s.financeiro.repasses, orderId).length === 0
        && ofOrder(s.financeiro.lancamentos, orderId).every(l => l.tipo === "sinal_recebido"));
      h.note("O ensaio avalia o sinal abatível simulado. A aceitação por pessoas e acordos por fora exigem avaliação de negócio.");
    }
    await h.capture("Reserva e orientação financeira observadas");
  });
  await h.step("Declarar a realização e o valor final", dispute ? "Profissional declara R$ 230 sobre acordo de R$ 190; cliente ainda não aprovou" : "Profissional declara R$ 190 somente de mão de obra", async () => {
    await h.control("Avançar para depois do serviço");
    h.note("O avanço de tempo é controle da demonstração, não serviço executado no mundo real.");
    await h.click(/^Abrir conversa d[ao] Lia/, h.page.locator("#barra-demo"));
    await h.click("Concluí");
    if (dispute) { await h.click("Outro valor"); await h.send("230"); }
    else await h.click(/^Manter R\$/);
    await h.click("Só mão de obra");
    await h.click(/^Voltar para/, h.page.locator("#barra-demo"));
    const s = (await h.state()).sessao;
    const f = ofOrder(s.financeiro?.fechamentos, orderId).at(-1);
    h.check("Composição declarada com o valor esperado", f?.composicao?.total === (dispute ? 23000 : 19000));
    h.check("Após a declaração, só existe a cobrança do sinal", ofOrder(s.financeiro?.cobrancas, orderId).every(c => c.finalidade === "sinal"));
    await h.capture(dispute ? "Cliente recebe R$ 230 para conferir" : "Cliente recebe R$ 190 para conferir");
  });
  await h.step(dispute ? "Contestar, corrigir e pedir nova aprovação" : "Aprovar o fechamento", dispute ? "Bloqueio preservado até correção de R$ 190 e nova aprovação da cliente" : "Aprovação cria uma cobrança identificada de R$ 190", async () => {
    if (dispute) {
      await h.contestarValor();
      let s = (await h.state()).sessao;
      const c = values(s.ocorrencias).find(caso => caso.pedidoId === orderId && caso.status === "aberta");
      h.check("Contestação abre protocolo e bloqueia a cobrança do saldo", Boolean(c?.bloqueios?.cobranca) && !ofOrder(s.financeiro?.cobrancas, orderId).some(c => c.finalidade === "servico"));
      await h.capture("Contestação: nada cobrado");
      await h.click(/^Abrir conversa d[ao] Lia/, h.page.locator("#barra-demo"));
      h.check("Lia recebe protocolo e os valores de R$ 190 e R$ 230", [c.protocolo, "R$ 190", "R$ 230"].every(x => (s.mensagens || []).some(m => m.conversa === "profissional" && m.texto.includes(x))));
      await h.capture("Prestadora recebe a contestação com protocolo");
      await h.revisarValor("190", "acordo", true);
      s = (await h.state()).sessao;
      const f = ofOrder(s.financeiro.fechamentos, orderId).at(-1);
      h.check("Lia registra a revisão de R$ 190 com autoria e justificativa", f?.composicao.total === 19000 && f.autor === "profissional" && f.autorId === s.ocorrencias[c.id].partes[1] && f.justificativa === "acordo" && f.anteriorId === c.contestadaId);
      h.check("Correção conserva o protocolo e aguarda aceite para emitir o saldo", s.ocorrencias[c.id].proximoPasso === "cliente" && s.ocorrencias[c.id].status !== "resolvida"
        && !ofOrder(s.financeiro.cobrancas, orderId).some(c => c.finalidade === "servico"));
      await h.click(/^Voltar para/, h.page.locator("#barra-demo"));
      h.check("Cliente recebe a nova revisão com a diferença e a justificativa", /Antes: R\$ 230/.test(await h.readText()) && await visible(h, "Aprovar valor revisado"));
      await h.capture("Nova composição aguardando aprovação");
    }
    await h.click(dispute ? "Aprovar valor revisado" : "Está certo");
    const s = (await h.state()).sessao;
    const charges = ofOrder(s.financeiro?.cobrancas, orderId);
    const saldo = charges.find(c => c.finalidade === "servico");
    h.check("A aprovação emite somente o saldo de R$ 152 com obrigação e revisão próprias", charges.length === 2 && saldo?.valor === 15200
      && saldo.obrigacaoId !== charges.find(c => c.finalidade === "sinal").obrigacaoId && saldo.fechamentoId === ofOrder(s.financeiro.fechamentos, orderId).at(-1).id);
    if (dispute) {
      const c = ofOrder(s.ocorrencias, orderId)[0];
      const f = ofOrder(s.financeiro.fechamentos, orderId).at(-1);
      h.check("Cliente aprova esta revisão e encerra a divergência", f.aprovadoPor === s.pedidos.find(p => p.id === orderId).clienteId && c.decisao?.revisaoId === f.id && c.status === "resolvida");
      h.check("Conclusão física registrada uma única vez", s.eventos.filter(e => e.pedidoId === orderId && e.tipo === "conclusao_fisica").length === 1);
    }
  });
  await h.step("Pagar, confirmar repasse e avaliar", "Cobrança liquidada única, comissão R$ 28,50, repasse R$ 161,50 e avaliação elegível", async () => {
    await pay(h);
    let s = await waitProvider(h, s => ofOrder(s.financeiro?.repasses, orderId).some(r => r.estado === "confirmado"));
    for (const [type, amount] of [["sinal_recebido",3800],["pagamento_recebido",15200],["comissao_recebida",2850],["repasse",16150]]) {
      const entries = (s.financeiro?.lancamentos || []).filter(e => e.pedidoId === orderId && e.tipo === type);
      h.check(`Lançamento único ${type}`, entries.length === 1 && entries[0].valor === amount);
    }
    h.check("Repasse simulado confirmado", ofOrder(s.financeiro?.repasses, orderId).some(r => r.estado === "confirmado"));
    h.check("Sinal e saldo somam R$ 190 em duas transações com recibos", new Set(ofOrder(s.financeiro.cobrancas, orderId).filter(c => c.confirmadaEm).map(c => c.transacaoId)).size === 2
      && /RC-/.test(await h.readText()));
    await h.capture("Pagamento confirmado e recibo demonstrativo");
    await h.click("Avaliar");
    const sheet = h.page.locator("#folha");
    await sheet.getByRole("radio", { name: /^5 / }).first().check();
    await h.click("Enviar", sheet);
    s = (await h.state()).sessao;
    h.check("Atendimento concluído e avaliado uma vez", s.pedidos.find(p => p.id === orderId)?.avaliacao === 5);
    await h.capture("Jornada integral concluída");
  });
  return orderId;
}

module.exports = [
  attach("C01", "Primeira contratação até pagamento e avaliação", ["A01","A08","A11"], [], "Bruno sem conta; jornada integral com cadastro, sem pedido preparado", async h => { await journey(h, { newCustomer: true }); }),
  attach("C02", "Contratação recorrente e hipótese financeira na reserva", ["A01","A05"], ["M01"], "Mariana com conta e histórico inicial; pedido novo começa pela mensagem", async h => { await journey(h, { guaranteeProbe: true }); }),

  attach("C03", "Canal e atendimento em Timbó depois das 15h", ["A07","A09"], ["M02"], "Helena, conta fictícia existente em SC; nenhuma contratação nova preparada", async h => {
    await start(h, "helena");
    await h.step("Perguntar pelo canal de atendimento", "Registrar a orientação real sobre web, WhatsApp e demonstração", async () => {
      await h.send("Eu preciso usar o WhatsApp ou posso pedir por esta página?");
      const answer = await lastBot(h);
      await h.capture("Helena: pergunta sobre o canal");
      h.check("Helena pode pedir pela página e continua no canal cliente", /pedir.*(?:página|navegador)/i.test(answer) && (await h.state()).perspectiva === "cliente");
    });
    await h.step("Descrever reparo e limite de horário", "Preservar Timbó e depois das 15h", async () => {
      await h.send("A água pinga do sifão aqui em Timbó. Dá pra vir amanhã depois das três?");
      const p = current((await h.state()).sessao);
      h.check("Destino estruturado é Timbó", p?.regiao === "4218202");
      h.check("Restrição de horário foi preservada", p?.preferencia?.depoisDe === "15:00" || /15|três/.test(String(p?.preferencia?.depoisDe)));
      await h.capture("Helena: resposta com destino e horário");
    });
    await h.step("Conferir elegibilidade da oferta", "Não oferecer profissionais só do RS ou de outra cidade", async () => {
      const offers = await activeOffers(h);
      if (!offers.length) await finding(h,"C03-oferta","Busca ainda não chegou à oferta","Oferta compatível ou pergunta necessária claramente identificada",await lastBot(h));
      else h.check("Oferta de hidráulica em Timbó corresponde a Ana", offers.every(t => /Ana/.test(t)));
      await h.capture("Helena: opções ou pergunta pendente");
    });
  }),

  attach("C04", "Cobertura de Curitiba sem herança por proximidade", ["A07","A09"], [], "Otávio com conta em Curitiba; novo pedido por mensagem", async h => {
    await start(h, "otavio");
    let pedidoId;
    await h.step("Buscar torneira em Curitiba", "Somente profissionais ativos e elegíveis", async () => {
      await h.send("Minha torneira está pingando no Centro de Curitiba, amanhã à tarde.");
      h.check("Destino é Curitiba", current((await h.state()).sessao)?.regiao === "4106902");
      const offers = await activeOffers(h);
      pedidoId = current((await h.state()).sessao).id;
      h.check("Profissional inativo Nilo não é oferecido", offers.every(o => !/Nilo/.test(o)));
      h.check("Existe opção ativa em Curitiba", offers.some(o => /Paulo/.test(o)));
      await h.capture("Otávio: oferta ativa em Curitiba");
    });
    await h.step("Mudar explicitamente para São José dos Pinhais", "Reconhecer cidade sem herdar Paulo de Curitiba", async () => {
      await h.send("Na verdade, o conserto é em São José dos Pinhais, amanhã à tarde.");
      h.check("Novo destino registrado", current((await h.state()).sessao)?.regiao === "4125506");
      h.check("Não herda encanador ativo de Curitiba", (await activeOffers(h)).length === 0);
      h.check("Resposta atual explica a falta de disponibilidade", /não encontrei|não tenho horário|sem (?:oferta|profission)/i.test(await lastBot(h)));
      await h.capture("Otávio: cidade reconhecida sem oferta herdada");
      const historical = h.page.getByRole("button", { name: /^Pedir ao Paulo/ });
      if (await historical.count() && await historical.last().isVisible() && await historical.last().isEnabled()) {
        await finding(h, "C04-oferta-antiga", "Oferta anterior ainda parece acionável", "Distinguir claramente uma oferta superada após mudar a cidade", "O botão histórico Pedir ao Paulo continua habilitado, embora a oferta atual esteja vazia. Isso não comprova que o aplicativo aceite a contratação na nova cidade.", "low");
      }
      for (const momento of ["após a correção", "após a recarga"]) {
        if (momento === "após a recarga") {
          await h.page.evaluate(() => SeuZe.app.gravado());
          await h.page.reload();
          await h.page.waitForFunction(() => window.SeuZe?.app);
          await h.settle();
        }
        h.check(`Oferta histórica preservada e indisponível ${momento}`, await historical.count() === 1 && await historical.isDisabled());
        h.check(`Identifica a indisponibilidade sem depender da cor ${momento}`, /indisponível/i.test(await historical.innerText()));
        await historical.evaluate(b => b.focus());
        h.check(`O controle antigo não recebe foco ${momento}`, await historical.evaluate(b => document.activeElement !== b));
        const bloqueio = await historical.evaluate(b => {
          const s = SeuZe.app.sessao();
          const entrada = { tipo: "acao", mensagemId: b.closest(".linha").dataset.id, acaoId: b.dataset.acaoId };
          const negocio = estado => JSON.stringify([estado.pedidos, estado.agenda, estado.propostas, estado.financeiro, estado.aparelho.pendentes]);
          const r = SeuZe.dialog.responder(s, entrada, { agora: s.mensagens.at(-1).em });
          return r.saidas.some(m => /não está mais disponível/.test(m.texto)) && negocio(s) === negocio(r.sessao) && !r.provedor.length;
        });
        h.check(`O domínio recusa a ação sem mudar pedidos, reservas, propostas ou financeiro ${momento}`, bloqueio);
        const pedido = current((await h.state()).sessao);
        h.check(`Busca atual preservada ${momento}`, pedido.id === pedidoId && pedido.regiao === "4125506" && pedido.estado === "draft" && !pedido.vaga);
      }
      await h.send("Na verdade, o conserto é em Curitiba, amanhã à tarde.");
      h.check("Otávio pode seguir pela oferta atual", await historical.last().isEnabled() && await historical.first().isDisabled());
      await h.click("Pedir ao Paulo");
      h.check("Somente a nova oferta envia o pedido em Curitiba", current((await h.state()).sessao).id === pedidoId && current((await h.state()).sessao).estado === "pending");
    });
  }),

  attach("C05", "Mensagem fragmentada com correção de tomada para torneira", ["A07","A13"], [], "Neusa usa o identificador fictício Bruno; nome do perfil não é alterado", async h => {
    await start(h);
    await h.step("Escrever a necessidade em fragmentos", "Pedir complemento sem contratar por conta própria", async () => {
      await h.send("oi, preciso de ajuda"); await h.send("é a tomada da cozinha");
      h.check("Nenhuma reserva sem escolha", !(await h.state()).sessao.pedidos.some(p => p.estado === "reserved"));
      await h.capture("Neusa: necessidade ainda incompleta");
    });
    await h.step("Corrigir o objeto informado", "Trocar a interpretação para hidráulica", async () => {
      await h.send("Não é a tomada. É a torneira da cozinha pingando.");
      h.check("Correção preserva torneira", current((await h.state()).sessao)?.problemaId === "torneira");
      await h.capture("Neusa: correção do objeto");
    });
    await h.step("Completar lugar e período", "Chegar à oferta sem manter a categoria elétrica", async () => {
      await h.send("É no Centro de Caxias do Sul, amanhã à tarde.");
      const p = current((await h.state()).sessao);
      h.check("Pedido final é hidráulica em Caxias", p?.categoria === "hidraulica" && p.regiao === "4305108");
      h.check("Há oferta após os complementos", (await activeOffers(h)).length > 0);
      await h.capture("Neusa: oferta após correção e complemento");
    });
  }),

  attach("C06", "Urgência com limite de horário em Farroupilha", ["A07","A13"], [], "Diego usa Bruno; destino e restrição são informados pela conversa", async h => {
    await start(h);
    await h.step("Informar urgência e disponibilidade restrita", "Preservar município e limite de 16h", async () => {
      await h.send("Preciso de um encanador urgente para a torneira pingando em Farroupilha, mas só posso amanhã depois das 16h.");
      const p = current((await h.state()).sessao);
      h.check("Farroupilha é o destino", p?.regiao === "4307906");
      h.check("Limite informado não foi perdido", String(p?.preferencia?.depoisDe).includes("16"));
      await h.capture("Diego: urgência com restrição");
    });
    await h.step("Conferir horários efetivamente oferecidos", "Nenhuma oferta anterior ao limite nem reserva automática", async () => {
      const s = (await h.state()).sessao;
      const message = [...s.mensagens].reverse().find(m => m.acoes?.some(a => a.comando?.tipo === "escolher"));
      const choices = message?.acoes?.filter(a => a.comando?.tipo === "escolher") || [];
      if (!choices.length) await finding(h,"C06-horario","Não houve oferta no limite solicitado","Explicar a ausência ou oferecer apenas horário compatível",await lastBot(h));
      else h.check("Horários respeitam depois das 16h", choices.every(a => a.comando.vaga.hora >= "16:00"));
      h.check("Nenhuma contratação ou reserva automática", !s.pedidos.some(p => ["pending","accepted","reserved"].includes(p.estado)));
      await h.capture("Diego: horários e próximo passo");
    });
  }),

  attach("C07", "Imagem antes da descrição de reparo em Indaial", ["A09","A07"], [], "Renata usa Helena; imagem é um exemplo local do protótipo", async h => {
    await start(h,"helena");
    await h.step("Enviar uma imagem demonstrativa sem descrição", "Solicitar descrição sem inventar o defeito da foto", async () => {
      await h.click("Anexar");
      await h.click("Galeria",h.page.locator("#folha"));
      await h.page.locator("#folha .foto-exemplo").first().click();
      await h.click("Enviar foto");
      h.check("A imagem exige descrição textual", /Recebi a foto.*me conta|me conta em uma frase/s.test(await h.readText()));
      await h.capture("Renata: foto recebida antes da descrição");
    });
    await h.step("Complementar o defeito e destino", "Buscar profissional compatível em Indaial", async () => {
      await h.send("O cano embaixo da pia está vazando, só pingando. É em Indaial, amanhã à tarde.");
      h.check("Destino Indaial preservado", current((await h.state()).sessao)?.regiao === "4207502");
      const offers=await activeOffers(h);
      h.check("Há oferta compatível sem herdar profissionais do RS", offers.length>0 && offers.every(o=>/Ana/.test(o)));
      await h.capture("Renata: oferta depois da descrição");
    });
  }),

  attach("C08", "Negociação de preço e horário em Bento Gonçalves", ["A02","A08"], [], "Júlia usa o canal fictício Bruno; nome de avaliação digitado no cadastro", async h => {
    let orderId;
    await start(h);
    await h.step("Pedir Joana e cadastrar a contratante fictícia", "Pedido de R$ 175 ainda aguarda resposta", async () => {
      await h.send("Minha torneira está pingando em Bento Gonçalves, amanhã à tarde.");
      await h.click("Pedir à Joana");
      await customerSignup(h,"Júlia Fernandes","julia.ensaio");
      const p=current((await h.state()).sessao); orderId=p.id;
      h.check("Pedido enviado à Joana com referência de R$ 175",p.profissionalId==="h2"&&p.estado==="pending"&&p.estimativa===175);
      await h.capture("Júlia: pedido antes da proposta");
    });
    await h.step("Propor R$ 155 para quinta às 16h", "Revisar antes de enviar, sem aceite automático", async () => {
      await h.send("Posso pagar 155 na quinta às 16h.");
      h.check("Há revisão antes de enviar",await visible(h,"Enviar proposta"));
      await h.capture("Júlia: revisão de preço e horário");
      await h.click("Enviar proposta");
      h.check("O envio não reserva sozinho",(await h.state()).sessao.pedidos.find(p=>p.id===orderId).estado!=="reserved");
    });
    await h.step("Receber contraproposta de R$ 165", "Somente a destinatária decide e a revisão correta volta à cliente", async () => {
      await h.click(/^Abrir conversa d[ao] Joana/,h.page.locator("#barra-demo"));
      await h.click("Contrapropor"); await h.send("165");
      await h.capture("Joana: prévia da contraproposta");
      await h.click("Enviar proposta");
      await h.click(/^Voltar para/,h.page.locator("#barra-demo"));
      h.check("Cliente recebe opção de aceitar R$ 165",await visible(h,/^Aceitar R\$\s*165/));
      await h.capture("Júlia: contraproposta recebida");
    });
    await h.step("Aceitar a revisão e confirmar a reserva", "A negociação e a prévia preservam o caixa. O aceite fixa R$ 165 às 16h. O sinal de teste de R$ 33 confirma a reserva se o contexto continuar válido. O saldo previsto é de R$ 132.", async () => {
      await h.click(/^Aceitar R\$\s*165/); await h.click("Seguir com a reserva");
      const s=(await h.state()).sessao;const p=s.pedidos.find(p=>p.id===orderId);
      h.check("Negociar não produz caixa",ofOrder(s.financeiro?.lancamentos,orderId).length===0 && p.estado === "accepted");
      await pay(h);
      const pago = await waitProvider(h, state => state.pedidos.find(p => p.id === orderId)?.estado === "reserved");
      const reserva = pago.pedidos.find(p => p.id === orderId);
      h.check("Reserva conserva preço e horário após confirmação do sinal", reserva.estado === "reserved" && reserva.estimativa === 165 && reserva.vaga?.hora === "16:00");
      await h.capture("Júlia: reserva negociada");
    });
  }),

  attach("C09", "Bairro Centro sem confundir Pinhais com Curitiba", ["A09","A07"], [], "Eduardo usa Otávio; destino informado substitui o endereço do perfil", async h => {
    await start(h,"otavio");
    await h.step("Esclarecer o município do bairro homônimo", "Não assumir Curitiba por causa da conta", async () => {
      await h.send("É no Centro, mas no de Pinhais, pode ser?");
      await h.capture("Eduardo: município do Centro esclarecido");
    });
    await h.step("Descrever o reparo e conferir o pedido", "O pedido usa Pinhais e profissionais que cobrem essa cidade", async () => {
      await h.send("Minha torneira está pingando e queria amanhã à tarde, no Centro de Pinhais.");
      const p=current((await h.state()).sessao);
      h.check("Pedido usa Pinhais, não Curitiba",p?.regiao==="4119152");
      const offers=await activeOffers(h);
      h.check("Opção hidráulica elegível é Paulo",offers.length>0&&offers.every(o=>/Paulo/.test(o)));
      await h.capture("Eduardo: oferta e município do pedido");
    });
  }),

  attach("C10", "Município reconhecido sem encanador disponível", ["A07","A09"], [], "Luciana usa Helena, com Rio dos Cedros informado explicitamente", async h => {
    await start(h,"helena");
    let base;
    // D12c: o serviço, a área e a cidade do pedido sem oferta continuam os mesmos; nenhum pedido, oferta ou cobrança nasce da continuação.
    const conservado = async (rotulo) => {
      const s=(await h.state()).sessao;const p=current(s);
      h.check(`${rotulo}: mesmo pedido de torneira em Rio dos Cedros`,p?.id===base.id&&p.problemaId==="torneira"&&p.categoria==="hidraulica"&&p.regiao==="4214706"&&p.estado==="draft");
      h.check(`${rotulo}: nenhum pedido novo, oferta exibida ou cobrança`,s.pedidos.length===base.pedidos&&Object.keys(s.financeiro?.cobrancas||{}).length===base.cobrancas
        &&!(s.eventos||[]).some(e=>e.tipo==="oferta_exibida"));
      h.check(`${rotulo}: nenhum botão de pedir ativo`,(await activeOffers(h)).length===0);
      return s;
    };
    await h.step("Solicitar hidráulica em Rio dos Cedros", "Reconhecer município e explicar ausência de oferta", async () => {
      await h.send("Minha torneira está pingando em Rio dos Cedros, amanhã à tarde.");
      const s=(await h.state()).sessao;const p=current(s);
      h.check("Destino reconhecido é Rio dos Cedros",p?.regiao==="4214706");
      h.check("Pedido identificado como torneira, hidráulica",p?.problemaId==="torneira"&&p?.categoria==="hidraulica");
      h.check("Não há encanador elegível oferecido",(await activeOffers(h)).length===0);
      base={id:p?.id,pedidos:s.pedidos.length,cobrancas:Object.keys(s.financeiro?.cobrancas||{}).length};
      await h.capture("Luciana: município sem oferta hidráulica");
    });
    await h.step("Reafirmar o destino e conferir alternativas", "Nenhuma oferta de Timbó é herdada sem mudar o lugar e o serviço continua hidráulico", async () => {
      await h.send("O conserto continua em Rio dos Cedros. O que posso fazer?");
      const s=await conservado("Continuação");
      h.check("Não há pedido enviado nem reserva inventada",!s.pedidos.some(p=>["pending","reserved"].includes(p.estado)));
      h.check("Destino não foi trocado para Timbó",current(s)?.regiao==="4214706");
      const resposta=await lastBot(h);
      h.check("Resposta não troca para cortina nem oferece Marta",!/cortina|Marta/i.test(resposta));
      h.check("Resposta retoma a torneira em Rio dos Cedros e diz que nada foi cobrado",/torneira em Rio dos Cedros/.test(resposta)&&/nada foi cobrado/.test(resposta));
      h.check("Resposta explica a falta de cobertura hidráulica na cidade",/não tenho profissional de hidráulica cadastrado em Rio dos Cedros/.test(resposta));
      await h.capture("Luciana: orientação após falta de oferta");
    });
    await h.step("Citar outro serviço sem marca de troca", "Seu Zé pergunta antes de trocar e mantém o pedido quando a cliente escolhe manter", async () => {
      await h.send("E a cortina?");
      h.check("Há escolha explícita entre trocar e manter",await visible(h,"Trocar o serviço")&&await visible(h,"Manter o atual"));
      await conservado("Pergunta de troca");
      await h.capture("Luciana: confirmação antes de trocar o serviço");
      await h.click("Manter o atual");
      await conservado("Pedido mantido");
      const conversa=await h.page.locator("#mensagens").innerText();
      h.check("Confirmação de que o pedido de torneira foi mantido",/mantive o pedido para a torneira em Rio dos Cedros/.test(conversa));
      await h.capture("Luciana: pedido de torneira mantido");
    });
  }),

  attach("X01", "Exploração dos canais e navegação por teclado", ["A12","A13"], ["M02"], "Daniela usa Otávio em Curitiba; ensaio exploratório com teclado de computador", async h => {
    await start(h,"otavio");
    h.check("Daniela usa a conta de ensaio prevista em Curitiba", (await h.state()).sessao.aparelho.perfilCliente === "otavio");
    await h.step("Perguntar onde o serviço funciona", "Registrar clareza e limitações do canal", async () => {
      await h.send("Isso funciona pelo WhatsApp ou tenho que usar outro aplicativo?");
      const answer=await lastBot(h);await h.capture("Daniela: pergunta sobre canais");
      h.check("Daniela identifica o navegador e pode continuar o pedido", /navegador/i.test(answer) && /pedir.*página/i.test(answer));
    });
    await h.step("Abrir e fechar os dados por teclado", "Identificar os limites da simulação, a guarda e a exclusão dos dados e retornar à conversa", async () => {
      await button(h, "Dados de Seu Zé").focus();
      await h.page.keyboard.press("Enter");
      const profileDialog = h.page.locator("#perfil");
      const privacy = profileDialog.locator(".perfil-privacidade");
      await privacy.locator("summary").focus();
      await h.page.keyboard.press("Enter");
      const notice = await privacy.innerText();
      h.check("O perfil explica que a contratação e a cobrança são simuladas", /(?:não há|nenhuma)[^.]*contrataç[^.]*cobranç[^.]*rea(?:l|is)/i.test(notice));
      h.check("O perfil informa onde ficam o cadastro e os pedidos", /cadastro[^.]*pedidos[^.]*navegador/i.test(notice));
      h.check("O perfil explica a duração das mensagens e mídias", /mensagens[^.]*fotos[^.]*áudios[^.]*aba[^.]*até[^.]*recar/i.test(notice));
      h.check("O perfil indica o caminho para apagar os dados", /Minha conta.*Excluir meus dados/i.test(notice));
      await h.capture("Daniela: dados comerciais e limites");
      await profileDialog.getByRole("button", { name: "Voltar à conversa" }).focus();
      await h.page.keyboard.press("Tab");
      h.check("Tab alcança o controle de ampliar a foto", await profileDialog.getByRole("button", { name: /Ampliar foto/ }).evaluate(el => el === document.activeElement));
      await h.page.keyboard.press("Shift+Tab");
      await h.page.keyboard.press("Enter");
      h.check("Diálogo permite retorno",!(await profileDialog.isVisible()));
    });
    await h.step("Escrever e enviar pelo teclado", "Campo acessível e resultado preservado", async () => {
      await h.page.locator("#campo").focus();
      await h.page.locator("#campo").fill("Minha torneira está pingando em Curitiba, amanhã à tarde.");
      await h.page.keyboard.press("Enter");await h.settle();
      h.check("Envio por teclado chega à oferta",(await activeOffers(h)).length>0);
      await h.capture("Daniela: oferta após Enter");
      h.note("Teclado físico automatizado no computador; não é evidência de leitor de tela ou teclado virtual.");
    });
  }),

  attach("X02", "Cidade e categoria fora do escopo", ["A07","A09","A13"], [], "Paulo Almeida usa Bruno; Belo Horizonte não é recorte de cobertura", async h => {
    await start(h);
    await h.step("Pedir reparo fora dos municípios atendidos", "Nenhuma oferta de outra região apresentada como atendimento local", async () => {
      await h.send("Minha torneira está pingando em Belo Horizonte, amanhã à tarde.");
      h.check("Não foi oferecido profissional para município fora do recorte",(await activeOffers(h)).length===0);
      await h.capture("Paulo: cidade fora da cobertura");
    });
    await h.step("Perguntar por categoria fora do catálogo", "Não transformar pintura em reparo oferecido", async () => {
      await h.send("Na verdade, preciso de um pintor para pintar a casa.");
      h.check("Pintura não gera contratação automaticamente",!(await h.state()).sessao.pedidos.some(p=>["pending","reserved"].includes(p.estado)));
      h.check("Não há oferta de pintor inventada",(await activeOffers(h)).length===0);
      await h.capture("Paulo: categoria fora do catálogo");
    });
  }),

  attach("P01", "Cadastro profissional desde a entrada inicial", ["A07","A08"], ["M03"], "Entrada livre pelo canal de prestadores", async h => {
    await h.step("Pedir para oferecer serviços", "Encontrar o canal e o cadastro sem selecionar cenário ou perfil", async () => {
      await h.send("quero trabalhar com vocês");
      await h.click("Abrir Profissional");
      h.check("O atalho abriu o canal profissional", (await h.state()).perspectiva === "profissional");
      h.check("Conta existente tem entrada própria", await visible(h, "Já tenho conta"));
      await h.click("Quero me cadastrar");
      await h.click("Fazer cadastro");
      h.check("Nome inicia em branco", (await h.page.locator("#flow").getByLabel("Nome", { exact: true }).inputValue()) === "");
      await h.capture("Carlos: formulário na entrada livre");
    });
    await h.step("Concluir as quatro telas do cadastro", "Chegar a em análise, sem simular aprovação real", async () => {
      await professionalSignup(h, { nome: "Carlos Mendes", contaId: "conta-0007" });await h.capture("Carlos: cadastro enviado para análise");
      h.check("Conversa confirma o recebimento",/Cadastro recebido, Carlos/.test(await h.readText()));
      await h.send("Como está meu cadastro?");
      h.check("Conversa informa que o cadastro está em análise", /cadastro está em análise/.test(await h.readText()));
    });
  }),

  attach("P02", "Ativar e cancelar Pro preservando a operação básica", ["A06"], ["M04"], "Lia habilitada com reserva preparada; ativação e cancelamento são simulações", async h => {
    await h.step("Ativar Pro pela conversa e conferir persistência", "Mensalidade simulada única e assinatura ativa após recarregar", async () => {
      await original.find(s=>s.id==="pro-profissional-habilitado").run(h);
    });
    await h.step("Cancelar sem perder a reserva", "Cancelamento agendado mantém o período pago e os pedidos", async () => {
      const before=(await h.state()).sessao.pedidos.filter(p=>p.estado==="reserved").map(p=>p.id);
      await h.send("cancelar o plano");
      const s=(await h.state()).sessao;
      h.check("Cancelamento é agendado",values(s.assinaturas?.lista).some(a=>a.profissionalId==="h4"&&a.estado==="cancelamento_agendado"));
      h.check("Reserva foi preservada",before.every(id=>s.pedidos.some(p=>p.id===id&&p.estado==="reserved")));
      h.check("Mensagem explica preservação dos registros",/históricos|recibos|agenda/.test(await lastBot(h)));
      await h.capture("Lia: cancelamento e preservação dos registros");
    });
    await h.step("Voltar à agenda básica", "O gratuito continua permitindo consultar agenda", async () => {
      await h.send("minha agenda");h.check("Agenda básica permanece acessível",await visible(h,"Abrir agenda"));
      await h.capture("Lia: agenda após cancelar renovação");
    });
  }),

  attach("P03", "Encontrar o Pro a partir de Minha conta", ["A06","A08"], ["M04"], "Joana usa sua conta de catálogo; cidade da ficha é uma área coberta", async h => {
    await start(h);await profile(h,"joana");
    await h.step("Procurar o plano em Minha conta", "Registrar se existe uma entrada direta nessa tela", async () => {
      await h.send("minha conta");await h.click("Abrir minha conta");
      const f=h.page.locator("#flow");await h.capture("Joana: Minha conta");
      await h.click("Plano Pro", f);
      h.check("A conta apresenta o preço e a situação gratuita", /39,90/.test(await f.innerText()) && /gratuito/.test(await f.innerText()));
      await h.capture("Joana: situação do plano em Minha conta");
      await h.finishFlow("Gerenciar plano");
      h.check("Gerenciar abre a oferta sem criar cobrança", await visible(h,"Assinar") && !values((await h.state()).sessao.financeiro?.cobrancas).length);
    });
    await h.step("Perguntar pela assinatura por texto", "Exibir preço e opção de adiar sem cobrança", async () => {
      await h.send("quero assinar o plano Pro");h.check("Entrada por texto oferece Assinar",await visible(h,"Assinar"));
      h.check("Preço informado",/39,90/.test(await lastBot(h)));await h.capture("Joana: oferta pela entrada textual");
      await h.click("Agora não");h.check("Adiar não cria mensalidade",values((await h.state()).sessao.assinaturas?.lista).length===0);
    });
    await h.step("Consultar ganhos no gratuito", "Adiar Pro não bloqueia ganhos", async () => {
      await h.send("meus ganhos");h.check("Consulta de ganhos responde",/ganhos|mês|líquido|R\$/i.test(await lastBot(h)));await h.capture("Joana: ganhos sem Pro");
    });
  }),

  attach("P04", "Conhecer o Pro ao tentar um recurso extra", ["A06"], ["M04"], "Ana habilitada sem assinatura; entrada por agenda em lote", async h => {
    await start(h);await profile(h,"ana");
    await h.step("Tentar agenda em lote no gratuito", "Explicar a condição e oferecer Conhecer o Pro", async () => {
      await h.send("agenda em lote");h.check("Recurso extra orienta para o plano",await visible(h,"Conhecer o Pro"));
      h.check("Ainda não há assinatura",values((await h.state()).sessao.assinaturas?.lista).length===0);await h.capture("Ana: recurso extra e explicação");
    });
    await h.step("Conhecer e adiar a assinatura", "Mostrar preço, vigência manual e manter o gratuito", async () => {
      await h.click("Conhecer o Pro");h.check("Oferta explica preço e renovação manual",/39,90/.test(await lastBot(h))&&/manual/.test(await lastBot(h)));
      await h.capture("Ana: oferta descoberta pelo recurso");await h.click("Agora não");
    });
    await h.step("Abrir agenda básica", "O recurso básico não depende de mensalidade", async () => {
      await h.send("minha agenda");await h.click("Abrir agenda");h.check("Formulário de agenda abre",await h.page.locator("#flow").isVisible());await h.capture("Ana: agenda básica disponível");await h.closeFlow();
    });
  }),

  attach("P05", "Alterar agenda com compromisso em Pomerode", ["A07","A06"], [], "Helena solicita Nina em Pomerode pela UI; depois Nina altera disponibilidade", async h => {
    let orderId;
    await start(h,"helena");
    await h.step("Receber e aceitar o serviço compatível", "Pedido de tomada em Pomerode chega a Nina", async () => {
      await h.send("A tomada da sala não funciona, só nesse ponto, em Pomerode, amanhã à tarde.");await h.click("Pedir à Nina");
      orderId=current((await h.state()).sessao).id;await h.click(/^Abrir conversa d[ao] Nina/,h.page.locator("#barra-demo"));await h.click("Aceitar");
      await h.click(/^Voltar para/,h.page.locator("#barra-demo"));await h.click("Seguir com a reserva");
      await pay(h);
      await waitProvider(h, state => state.pedidos.find(p => p.id === orderId)?.estado === "reserved");
      h.check("Serviço está reservado",(await h.state()).sessao.pedidos.find(p=>p.id===orderId)?.estado==="reserved");await h.capture("Nina: reserva recebida em Pomerode");
    });
    await h.step("Tirar quinta da disponibilidade semanal", "Prévia avisa que a reserva continua marcada", async () => {
      await profile(h,"nina");await h.send("minha agenda");await h.click("Abrir agenda");
      const f=h.page.locator("#flow");await f.getByLabel("Quinta").uncheck();await h.finishFlow("Revisar");
      h.check("Prévia informa consequência para serviço existente",/continua marcado|serviço|confirmado/.test(await f.innerText()));await h.capture("Nina: conflito de agenda na prévia");
    });
    await h.step("Salvar sem apagar o compromisso", "Reserva permanece ligada ao mesmo pedido", async () => {
      await h.finishFlow("Salvar agenda");h.check("Salvar agenda preserva a reserva",(await h.state()).sessao.pedidos.find(p=>p.id===orderId)?.estado==="reserved");await h.capture("Nina: compromisso preservado");
    });
  }),

  attach("P06", "Recusar pedido sem criar receita", ["A07","A05"], [], "Otávio solicita luminária em Curitiba; Rita decide na perspectiva profissional", async h => {
    let orderId;await start(h,"otavio");
    await h.step("Receber pedido com dados básicos", "Rita recebe serviço compatível em Curitiba", async () => {
      await h.send("Preciso instalar uma luminária no Centro de Curitiba amanhã à tarde.");await h.click("Pedir à Rita");orderId=current((await h.state()).sessao).id;
      await h.click(/^Abrir conversa d[ao] Rita/,h.page.locator("#barra-demo"));h.check("Pedido oferece decisão à profissional",await visible(h,"Recusar"));await h.capture("Rita: pedido recebido");
    });
    await h.step("Recusar e conferir o retorno ao cliente", "Pedido recusado sem reserva ou cobrança", async () => {
      await h.click("Recusar");const s=(await h.state()).sessao;h.check("Estado registra recusa",s.pedidos.find(p=>p.id===orderId)?.estado==="declined");
      h.check("Não há cobrança por pedido recusado",ofOrder(s.financeiro?.cobrancas,orderId).length===0);await h.capture("Rita: recusa registrada");
      await profile(h,"otavio");await h.capture("Otávio: retorno da recusa");
    });
    await h.step("Consultar ganhos sem transformar demanda em caixa", "Nenhum lançamento financeiro para o pedido recusado", async () => {
      await profile(h,"rita");await h.send("meus ganhos");h.check("Recusa não gera lançamento financeiro",ofOrder((await h.state()).sessao.financeiro?.lancamentos,orderId).length===0);await h.capture("Rita: ganhos após recusa");
    });
  }),

  attach("O01", "Jornada integral com valor contestado e corrigido", ["A01","A04","A10"], [], "Pedido começa em Mariana; toda a jornada até contestação é executada pela UI", async h => { await journey(h,{dispute:true}); }),

  attach("O02", "Revisão e habilitação de um cadastro recebido", ["A07","A08","A10"], ["M03"], "Carlos sem cadastro preparado apenas como identidade; formulário é preenchido nesta execução", async h => {
    await h.step("Receber uma ficha profissional", "Envio chega ao estado em análise", async () => {
      await h.scenario("Profissional novo se cadastra");await h.send("quero trabalhar com vocês");await professionalSignup(h);await h.capture("Felipe: cadastro recebido para análise");
    });
    await h.step("Pedir um ajuste pelo painel de Operação", "Pendência fica registrada e comunicada", async () => {
      await h.control("Operação ZeTech");const card=h.page.locator("#tela-operacao .operacao-cartao").filter({hasText:"Carlos Mendes"});await h.click("Pedir ajuste",card);
      h.check("Cadastro passa para pendência",(await h.state()).sessao.contas["conta-0003"].profissional.situacao==="pendencia");await h.capture("Felipe: ajuste solicitado");
      await profile(h,"carlos");await h.capture("Carlos: retorno da revisão");
    });
    await h.step("Habilitar no simulador e conferir comunicação", "Aprovação simulada tem estado identificável", async () => {
      h.note("A transição seguinte é decisão simulada da equipe. O ensaio não afirma que documentos reais foram verificados ou que houve revisão humana.");
      await h.control("Operação ZeTech");const card=h.page.locator("#tela-operacao .operacao-cartao").filter({hasText:"Carlos Mendes"});await h.click("Habilitar",card);
      h.check("Habilitação altera para aprovado",(await h.state()).sessao.contas["conta-0003"].profissional.situacao==="aprovado");await profile(h,"carlos");h.check("Profissional recebe aprovação",/aprovado/.test(await h.readText()));await h.capture("Felipe: habilitação e comunicação final");
    });
  }),

  attach("O03", "Falha de repasse e reenvio sem duplicidade", ["A05","A11"], [], "Atendimento pós-serviço preparado; pagamento e tratamento do repasse ocorrem nesta execução", async h => {
    let orderId;
    await h.step("Pagar com falha de repasse configurada", "Pagamento confirma, mas a transferência fica falha", async () => {
      await h.scenario("Pós-serviço: valor, pagamento e avaliação");orderId=current((await h.state()).sessao).id;await h.control("Falhar repasse");await h.click("Está certo");await pay(h);
      const s=await waitProvider(h,s=>ofOrder(s.financeiro?.repasses,orderId).some(r=>r.estado==="falhou"));
      const r=ofOrder(s.financeiro?.repasses,orderId).at(-1);
      h.check("Repasse possui estado de falha",r?.estado==="falhou");await h.capture("Aline: pagamento com repasse falho");
    });
    await h.step("Reenviar pela Operação", "Transferência é confirmada mantendo a mesma obrigação", async () => {
      await h.control("Confirmar normalmente");await h.control("Operação ZeTech");await h.capture("Aline: fila financeira");
      await h.click("Reenviar repasse",h.page.locator("#tela-operacao"));
      const s=await waitProvider(h,s=>ofOrder(s.financeiro?.repasses,orderId).some(r=>r.estado==="confirmado"));
      h.check("Um repasse confirmado",ofOrder(s.financeiro?.repasses,orderId).length===1&&ofOrder(s.financeiro?.repasses,orderId)[0].estado==="confirmado");
      h.check("Um único lançamento de repasse",(s.financeiro?.lancamentos||[]).filter(e=>e.pedidoId===orderId&&e.tipo==="repasse").length===1);await h.capture("Aline: repasse reenviado e conciliado");
    });
    await h.step("Conferir origem da evidência", "Roteiro continua script; eventos de preparação e provedor não viram participantes humanos", async () => {
      const s=(await h.state()).sessao;h.check("Rodada permanece script",s.rodada?.participante==="script");
      const active=(s.eventos||[]).filter(e=>e.origem!=="seed");h.check("Eventos da execução não são humanos",active.every(e=>e.participante==="script"));
      await h.capture("Aline: indicadores da rodada técnica");h.note("Este caso testa reenvio de repasse no simulador, não uma segunda execução integral nem conciliação bancária real.");
    });
  }),
];
