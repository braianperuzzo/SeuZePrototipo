"use strict";

const model = globalThis.SeuZeModel;
const replies = globalThis.SeuZeReplies;
const app = document.querySelector("#app");
const scenarios = document.querySelector("#scenarios");
const professionalOptions = document.querySelector("#professional-options");
const conversationList = document.querySelector("#conversation-list");
const businessProfile = document.querySelector("#business-profile");

const pictures = {
  torneira: '<img class="example-photo" src="assets/torneira.webp" width="680" height="453" alt="Foto de exemplo: gota na ponta de uma torneira">',
};

const icons = {
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  back: '<path d="M20 12H5m6 6-6-6 6-6"/>',
  reset: '<path d="M4 10a8 8 0 1 1 1.5 7M4 4v6h6"/>',
  layers: '<path d="m12 4 8 4-8 4-8-4 8-4Zm-8 8 8 4 8-4m-16 4 8 4 8-4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  pin: '<path d="M18 10c0 4-6 9-6 9s-6-5-6-9a6 6 0 1 1 12 0Z"/><circle cx="12" cy="10" r="2"/>',
  shield: '<path d="M12 3 5 6v5c0 4 2 7 7 10 5-3 7-6 7-10V6l-7-3Zm-3 9 2 2 4-4"/>',
  attach: '<path d="M8 14.5 14.7 7.8a2 2 0 0 1 2.8 2.8l-8.2 8.2a3.6 3.6 0 1 1-5.1-5.1l8.4-8.4a5 5 0 1 1 7.1 7.1l-7.4 7.4"/>',
  image: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m20 16-5-5-7 8"/>',
  send: '<path d="m4 5 16 7-16 7 3-7-3-7Zm3 7h13"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
};

function icon(name) {
  return `<svg class="icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
}

const fields = {
  category: { label: "Categoria", edit: "categoria", prompt: "Que tipo de serviço você precisa?", options: model.categories },
  description: { label: "Descrição", edit: "descrição", prompt: "Me conta o que precisa ser feito?" },
  photo: { label: "Foto de exemplo", edit: "foto", prompt: "Se puder, me manda uma foto do problema. Ela pode ajudar o profissional a entender melhor o serviço." },
  region: { label: "Região", edit: "região", prompt: "Em qual região você precisa do atendimento?", options: model.regions },
  day: { label: "Dia", edit: "dia", prompt: "Qual dia funciona melhor para você?", options: model.days },
  period: { label: "Período", edit: "período", prompt: "Em qual período você pode receber o profissional?", options: model.periods },
};
const steps = ["category", "description", "photo", "region", "day", "period"];
const greeting = "Oi! Eu sou o Seu Zé 👋 Posso te ajudar a encontrar um profissional para um reparo em casa.";
const professionalReplies = ["Aceitar pedido", "Recusar pedido"];
const statusLabels = {
  selected: "Profissional selecionado",
  pending: "Aguardando resposta",
  declined: "Solicitação recusada",
  accepted: "Aceite recebido",
  reserved: "Reserva simulada confirmada",
  completed: "Serviço concluído",
  cancelled: "Pedido cancelado",
};

let order = model.createOrder();
let view = "client";
let editing = "";
let showingMatches = false;
let photoAnswered = false;
let clientMessages = [];
let professionalMessages = [];
let replyTimer;

function escapeText(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function button(label, action, options = {}) {
  const { style = "secondary", glyph, value, accessible } = options;
  return `<button class="button ${style}" type="button" data-action="${action}"${value === undefined ? "" : ` data-value="${escapeText(value)}"`}${accessible ? ` aria-label="${escapeText(accessible)}"` : ""}>${glyph ? icon(glyph) : ""}${escapeText(label)}</button>`;
}

function fieldValue(field) {
  if (field === "period" && order.period) return `${order.period} · ${model.periodHours[order.period]}`;
  if (field === "photo") return order.photo ? "Torneira pingando · foto de exemplo" : "Sem foto";
  return order[field];
}

function recap({ photo = false } = {}) {
  const list = ["category", "description", "region", "day", "period"];
  if (order.category === "Hidráulica" && order.photo) list.push("photo");
  return `<ul class="recap">${list.map((field) => `<li class="recap-row">
    <div><span class="recap-label">${fields[field].label}</span><span class="recap-value">${escapeText(fieldValue(field))}</span></div>
  </li>`).join("")}</ul>${photo && order.photo ? pictures[order.photo] : ""}`;
}

function clock(index) {
  const minutes = 9 * 60 + 41 + index;
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function messageMeta(index, outgoing = false, sending = false) {
  const time = clock(index);
  return `<span class="message-meta"><time datetime="${time}">${time}</time>${outgoing ? `<span class="ticks${sending ? ' sending' : ''}" aria-hidden="true">${sending ? '✓' : '✓✓'}</span>` : ""}</span>`;
}

function bubble({ content, outgoing, offer, image }, index, sending = false) {
  if (offer) return professionCard(offer, index, true);
  return `<div class="bubble ${outgoing ? "from-client" : "from-ze"}"><span class="sr-only">${outgoing ? "Você: " : "Seu Zé: "}</span>${image ? pictures[image] : ""}<p>${escapeText(content)}</p>${messageMeta(index, outgoing, sending)}</div>`;
}

function nextField() {
  if (order.status === "cancelled") return undefined;
  return steps.find((field) => field === "photo"
    ? order.category === "Hidráulica" && !photoAnswered
    : !order[field]);
}

function addMessage(content, outgoing = false, messages = clientMessages) {
  messages.push({ content, outgoing });
}

function fieldForm(field) {
  if (field === "description") {
    if (editing) return '<p class="muted">Envie a descrição atualizada.</p>';
    return `<p class="muted">Digite uma mensagem ou toque numa sugestão.</p>
      <div class="chips">${model.suggestions[order.category].map((suggestion) => button(suggestion, "answer", { style: "chip", value: suggestion })).join("")}</div>`;
  }
  if (field === "photo") {
    return `<p class="muted">Toque no clipe para enviar uma imagem simulada.</p>
      <div class="chips">${button("Continuar sem foto", "answer", { style: "chip", value: "" })}</div>`;
  }

  const hint = field === "category" && editing && order.photo
    ? '<p class="muted">Ao mudar de categoria, a foto de torneira será removida do pedido.</p>' : "";
  return `${hint}<div class="chips">${fields[field].options.map((option) => button(
    field === "period" ? `${option} · ${model.periodHours[option]}` : option,
    "answer",
    { style: "chip", value: option },
  )).join("")}</div>`;
}

function activeBlock(title, content, style = "") {
  const sequence = (view === "client" ? clientMessages : professionalMessages).length;
  return `<section class="active-block ${style}" id="active-step" aria-labelledby="step-title"><h2 id="step-title" tabindex="-1">${title}</h2>${content}${messageMeta(sequence)}</section>`;
}

function wizard(field) {
  if (editing) {
    const warning = ["selected", "pending", "accepted"].includes(order.status)
      ? '<p class="muted">Se você alterar a informação, a seleção e a resposta anteriores serão descartadas.</p>' : "";
    const back = field === "category"
      ? '<p class="muted">Digite “voltar” para sair da edição.</p>'
      : requestActions(button("Voltar sem alterar", "cancel-edit"));
    return activeBlock(`Editar ${fields[field].edit}`, `${warning}${fieldForm(field)}${back}`);
  }
  return activeBlock(fields[field].prompt, fieldForm(field), "question-bubble");
}

function professionCard(person, sequence, past = false) {
  const nameTag = past ? "p" : "h3";
  return `<article class="${past ? "past-offer" : "person-card"} bubble">
    <${nameTag} class="person-name">${person.name}</${nameTag}>
    <p>${person.category} · ${person.region}</p>
    <p>${person.day}, ${person.time} · <strong>${model.formatMoney(person.price)}</strong></p>
    <p class="offer-scope">${person.scope}</p>
    <p class="muted">${person.verification}. Categoria, região, dia e período compatíveis.</p>
    ${messageMeta(sequence)}
  </article>`;
}

function searchResult() {
  const matches = model.findMatches(order);
  const editActions = ["region", "day", "period"].map((field) => button(`Editar ${fields[field].edit}`, "edit", { value: field })).join("");
  if (!matches.length) {
    return activeBlock("Nenhum profissional disponível", `<p class="muted">Não encontrei ofertas para ${order.category} em ${order.region}, ${order.day.toLowerCase()} de ${order.period.toLowerCase()}. Você pode testar outra região, dia ou período.</p>
      <div class="actions">${editActions}</div>`);
  }

  const heading = matches.length === 1 ? "Encontrei 1 profissional" : `Encontrei ${matches.length} profissionais`;
  const alternative = order.declinedIds.length ? '<p class="muted">Quem recusou este pedido fica fora das próximas opções.</p>' : "";
  const sequence = clientMessages.length;
  return `${activeBlock(heading, `<p class="muted">Os valores são de mão de obra. Materiais, quando necessários, são cobrados à parte.</p>${alternative}`, "result-intro")}
    <div class="people">${matches.map((person, index) => professionCard(person, sequence + index + 1)).join("")}</div>
    <div class="bubble option-prompt"><p>Escolha quem você quer solicitar.</p>
      <div class="chips">${button("Ver opções", "open-options", { style: "chip", glyph: "list" })}</div>
      ${requestActions(button("Revisar pedido", "review", { style: "text-button", glyph: "back" }))}
      ${messageMeta(sequence + matches.length + 1)}
    </div>`;
}

function rememberResults() {
  const matches = model.findMatches(order);
  if (!matches.length) {
    addMessage("Não encontrei profissionais para o dia, período e região que você pediu.");
    return;
  }
  addMessage("Encontrei profissionais disponíveis. Os valores são de mão de obra, com materiais à parte quando necessários.");
  for (const offer of matches) clientMessages.push({ offer });
  addMessage("Escolha quem você quer solicitar.");
}

function conditions(person) {
  return `<div class="conditions">
    <p><strong>${person.name}</strong><span>${person.day}, ${person.time} · ${person.region}</span></p>
    <p><strong>${model.formatMoney(person.price)}</strong><span>Valor ilustrativo da mão de obra</span></p>
  </div>
  <p class="scope"><strong>Escopo</strong> ${person.scope} Materiais, quando necessários, à parte.</p>`;
}

function requestActions(...items) {
  return `<div class="actions">${items.join("")}</div>`;
}

function clientStatus() {
  const person = model.getProfessional(order.professionalId);
  const choices = button(model.isOrderComplete(order) ? "Voltar às opções" : "Continuar pedido", "options");
  const cancel = button("Cancelar pedido", "cancel-order", { style: "text-button danger" });
  const revise = button("Editar informações", "edit-current");
  let content;

  switch (order.status) {
    case "selected":
      content = `${conditions(person)}<p>Vou enviar seu pedido. A reserva só acontece depois do aceite e da sua confirmação.</p>
        ${requestActions(button("Solicitar profissional", "request", { style: "primary", glyph: "arrow" }), choices)}
        ${requestActions(revise)}`;
      break;
    case "pending":
      content = `<p>Enviei seu pedido para <strong>${person.name}</strong>. A reserva depende da resposta do profissional e da sua confirmação.</p>
        ${conditions(person)}
        ${requestActions(button("Ver resposta simulada", "auto", { style: "primary" }))}
        ${requestActions(revise, cancel)}`;
      break;
    case "declined":
      content = `<p><strong>${person.name}</strong> recusou este pedido. Suas informações estão salvas para você escolher outra opção.</p>
        ${requestActions(choices, revise, cancel)}`;
      break;
    case "accepted":
      content = `<p><strong>${person.name}</strong> aceitou o pedido. Confira as condições e confirme para reservar o atendimento.</p>
        ${conditions(person)}
        ${requestActions(button("Confirmar reserva", "confirm", { style: "primary", glyph: "check" }))}
        ${requestActions(revise, cancel)}`;
      break;
    case "reserved":
      content = `<p>O atendimento com <strong>${person.name}</strong> está reservado na simulação.</p>
        <p><strong>${escapeText(order.category)}</strong> · ${escapeText(order.description)}</p>
        ${conditions(person)}
        ${requestActions(button("Simular conclusão", "complete", { style: "primary", glyph: "check" }), cancel)}`;
      break;
    case "completed":
      content = `<p>O atendimento com <strong>${person.name}</strong> foi concluído na simulação. Nenhuma cobrança real ocorreu.</p>`;
      break;
    case "cancelled":
      content = `<p>O pedido foi cancelado. Nenhuma cobrança ou comissão foi gerada.</p>${requestActions(choices)}`;
      break;
  }

  return activeBlock(statusLabels[order.status], content);
}

function client() {
  const field = editing || nextField();
  let content;
  if (!clientMessages.length) {
    return "";
  }
  if (field) {
    content = wizard(field);
  } else if (order.status !== "draft") {
    content = clientStatus();
  } else if (showingMatches) {
    content = searchResult();
  } else {
    content = activeBlock("Confira seu pedido", `<p class="muted">Você pode corrigir qualquer informação antes de buscar.</p>${recap({ photo: true })}${requestActions(button("Buscar profissionais", "search", { style: "primary" }), button("Editar informações", "edit-current"), button("Cancelar pedido", "cancel-order", { style: "text-button danger" }))}`);
  }
  return content;
}

function monetization(person) {
  const completed = order.status === "completed";
  const cancelled = order.status === "cancelled";
  const feeLabel = completed ? "Comissão simulada pela conclusão" : cancelled ? "Comissão deste pedido" : "Comissão estimada se concluído";
  const fee = completed || cancelled ? model.earnedCommission(order) : model.commission(person.price);
  return `<section class="fees">
    <h3>Hipóteses de monetização</h3>
    <dl><div><dt>Comissão · 15% sobre o serviço concluído</dt><dd>${feeLabel}<strong>${model.formatMoney(fee)}</strong></dd></div>
    <div><dt>Plano Pro opcional</dt><dd><strong>${model.formatMoney(model.proPlanPrice)} por mês</strong></dd></div></dl>
    <p>Ticket médio de referência do projeto: ${model.formatMoney(190)}. O Plano Pro não interfere na classificação ou seleção. Valores ilustrativos, sem cobrança ou assinatura.</p>
  </section>`;
}

function professional() {
  const person = model.getProfessional(order.professionalId);
  if (!person || order.status === "selected") {
    return activeBlock("Nenhuma solicitação recebida", `<p class="muted">Assim que o cliente enviar um pedido, eu mando os detalhes por aqui.</p>`);
  }

  const pending = order.status === "pending";
  const title = pending ? "Pedido recebido" : statusLabels[order.status];
  const update = {
    declined: "O cliente pode escolher outro profissional com os mesmos dados.",
    accepted: "Agora o cliente precisa confirmar a reserva.",
    reserved: "O cliente confirmou a reserva na simulação.",
    completed: "O cliente concluiu o serviço na simulação. Nenhuma cobrança real ocorreu.",
    cancelled: "O pedido foi cancelado e não gera comissão.",
  };

  return activeBlock(title, `<p class="professional-recipient">${pending ? "Solicitação para" : "Pedido de atendimento com"} <strong>${person.name}</strong></p>
    ${update[order.status] ? `<p class="muted">${update[order.status]}</p>` : ""}
    ${recap({ photo: true })}
    <div class="conditions">
      <p><strong>${person.time}</strong><span>Horário proposto</span></p>
      <p><strong>${model.formatMoney(person.price)}</strong><span>Valor ilustrativo da mão de obra</span></p>
    </div>
    <p class="scope"><strong>Escopo</strong> ${person.scope} Materiais, quando necessários, à parte.</p>
    ${pending ? requestActions(button(professionalReplies[0], "accept", { style: "primary", glyph: "check" }), button(professionalReplies[1], "decline"))
      : ""}
    ${monetization(person)}`);
}

function composer() {
  const field = view === "client" ? editing || nextField() : "";
  const isDescription = field === "description";
  const value = isDescription && editing ? order.description : "";
  return `<form class="message-composer" novalidate>
    <div class="composer-row">
      <div class="composer-input">
        <label class="sr-only" for="description">${isDescription ? "Descreva o que precisa" : "Digite uma mensagem"}</label>
        <textarea id="description" name="description" rows="1" maxlength="${model.descriptionLimit}" placeholder="Mensagem"${isDescription ? ' aria-describedby="description-count"' : ""}>${escapeText(value)}</textarea>
        ${isDescription ? `<small id="description-count">${value.length}/${model.descriptionLimit}</small>` : ""}
        ${field === "photo" ? button("", "open-attachment", { style: "attach-button", glyph: "attach", accessible: "Anexar imagem" }) : ""}
      </div>
      <button class="send-button" type="submit" aria-label="${isDescription ? "Enviar descrição" : "Enviar mensagem"}" title="Enviar mensagem">${icon("send")}</button>
    </div>
    <p class="input-error" id="description-error" role="alert" hidden></p>
  </form>`;
}

function conversation() {
  const isClient = view === "client";
  const messages = isClient ? clientMessages : professionalMessages;
  const active = isClient ? client() : professional();
  return `<section class="chat-shell" aria-label="Conversa com o Seu Zé">
    <header class="chat-header">
      <h1 class="sr-only">Seu Zé</h1>
      <button class="contact-button" type="button" data-action="open-profile" aria-label="Perfil de Seu Zé, Conta comercial">
        <img src="assets/marca.png" alt="" width="38" height="38">
        <span><strong>Seu Zé</strong><small class="contact-subtitle">Conta comercial</small>
          <small class="typing-status" role="status" hidden>Digitando<span class="typing-dots" aria-hidden="true">…</span></small></span>
      </button>
    </header>
    <div class="chat-body" tabindex="0" role="region" aria-label="${isClient ? "Mensagens do atendimento" : "Mensagens do profissional"}">
      <div class="chat-thread" data-count="${messages.length}">
        ${active ? '<p class="day-label">Hoje</p>' : ""}
        ${messages.map((message, index) => bubble(message, index)).join("")}
        ${active}
      </div>
    </div>
    ${composer()}
  </section>`;
}

function render(moveFocus = true, keepComposerFocus = false) {
  app.innerHTML = conversation();
  resizeComposer(app.querySelector("#description"));
  document.querySelectorAll(".role-tab").forEach((control) => {
    control.setAttribute("aria-pressed", String(control.dataset.action === view));
  });
  const chat = app.querySelector(".chat-body");
  const active = app.querySelector("#active-step");
  if (active) {
    const gap = active.offsetHeight < chat.clientHeight * 0.72 ? 105 : 14;
    chat.scrollTop = Math.max(0, active.getBoundingClientRect().top - chat.getBoundingClientRect().top - gap);
  }
  if (moveFocus) {
    const target = keepComposerFocus ? "#description" : "#step-title, #description";
    app.querySelector(target).focus({ preventScroll: true });
  }
}

function renderReply() {
  const keepComposerFocus = document.activeElement?.id === "description";
  app.querySelector(".contact-subtitle").hidden = true;
  app.querySelector(".typing-status").hidden = false;
  const thread = app.querySelector(".chat-thread");
  const messages = view === "client" ? clientMessages : professionalMessages;
  const latest = messages.findLastIndex((message, index) => index >= Number(thread.dataset.count) && message.outgoing);
  if (latest >= 0) thread.insertAdjacentHTML("beforeend", bubble(messages[latest], latest, true));
  thread.inert = true;
  replyTimer = window.setTimeout(() => {
    const composer = app.querySelector("#description");
    const draft = composer.value;
    const keepFocus = keepComposerFocus || document.activeElement === composer;
    replyTimer = undefined;
    render(true, keepFocus);
    if (draft) {
      const updatedComposer = app.querySelector("#description");
      updatedComposer.value = draft;
      updatedComposer.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }, 235);
}

function openOptions() {
  professionalOptions.innerHTML = `<div class="dialog-content">
    <div class="dialog-header"><h2 id="options-title">Escolha um profissional</h2>${button("Fechar", "close-options", { style: "quiet", glyph: "close" })}</div>
    <div class="option-list">${model.findMatches(order).map((person) => `<button type="button" data-action="select" data-value="${person.id}">
      <span><strong><span class="sr-only">Selecionar </span>${person.name}</strong><small>${person.day}, ${person.time} · ${model.formatMoney(person.price)}</small></span>${icon("arrow")}</button>`).join("")}</div>
  </div>`;
  professionalOptions.showModal();
}

const demoOrder = {
  category: "Hidráulica", description: "Torneira pingando", region: "Centro", day: "Hoje", period: "Tarde",
};
const scenariosList = [
  { id: "success", title: "Contratação bem-sucedida", detail: "Pedido de hidráulica pronto para buscar. Escolha Joana ou Lia." },
  { id: "decline", title: "Recusa pelo profissional", detail: "Pedido já enviado a Rui. Veja a resposta simulada." },
  { id: "no-match", title: "Busca sem profissionais disponíveis", detail: "Eletricidade na Vila Nova, hoje de manhã. Mude apenas o dia." },
  { id: "edit", title: "Alteração de informações", detail: "Pedido preenchido para praticar a edição de um campo." },
  { id: "professional", title: "Experiência isolada do profissional", detail: "Lia recebeu um pedido sobre uma torneira pingando." },
];

function openScenarios() {
  if (scenarios.open) return;
  scenarios.innerHTML = `<div class="dialog-content">
    <div class="dialog-header"><h2 id="scenarios-title">Cenários de demonstração</h2>${button("Fechar", "close-scenarios", { style: "quiet", glyph: "close" })}</div>
    <p class="muted">Cada atalho inicia um novo pedido na simulação.</p>
    <div class="scenario-list">${scenariosList.map((scenario) => `<button type="button" data-action="load-scenario" data-value="${scenario.id}"><span><strong>${scenario.title}</strong><small>${scenario.detail}</small></span>${icon("arrow")}</button>`).join("")}</div>
  </div>`;
  scenarios.showModal();
}

function loadScenario(id) {
  if (scenarios.open) scenarios.close();
  photoAnswered = true;
  editing = "";
  showingMatches = id === "no-match";
  view = id === "professional" ? "professional" : "client";
  order = model.createOrder(demoOrder);
  if (id === "professional") order = model.createProfessionalDemo();
  if (id === "decline") order = model.requestProfessional(model.selectProfessional(order, "H02"));
  if (id === "no-match") order = model.createOrder({
    category: "Eletricidade", description: "Troca de luminária", region: "Vila Nova", day: "Hoje", period: "Manhã",
  });
  clientMessages = [{ content: greeting }];
  for (const field of steps) {
    if (field === "photo" && order.category !== "Hidráulica") continue;
    addMessage(fields[field].prompt);
    addMessage(fieldValue(field), true);
  }
  professionalMessages = [];
  const person = model.getProfessional(order.professionalId);
  if (person) {
    addMessage(`Pode enviar o pedido para ${person.name}.`, true);
    openProfessionalThread(person);
  }
  if (id === "no-match") addMessage("Buscar profissionais", true);
}

function answer(value, typed, additional = {}) {
  const field = editing || nextField();
  if (!field) return;
  const updated = model.updateOrder(order, { [field]: value, ...additional });

  if (field === "photo") photoAnswered = true;
  if (!editing) addMessage(fields[field].prompt);

  if (updated !== order) {
    if (showingMatches && order.status === "draft") rememberResults();
    if (field === "category") photoAnswered = Boolean(editing);
    if (order.professionalId && professionalMessages.length) {
      addMessage("O cliente alterou o pedido. Aguarde uma nova solicitação.", false, professionalMessages);
    }
    order = updated;
    showingMatches = false;
  }
  if (field === "photo" && order.photo && value === "torneira") {
    clientMessages.push({ content: "Foto simulada", outgoing: true, image: order.photo });
  } else {
    addMessage(typed || (editing ? `Quero corrigir ${fields[field].edit}: ${fieldValue(field)}` : fieldValue(field)), true);
  }
  editing = "";
}

function updateStatus(updated, outgoing) {
  if (updated === order) return false;
  order = updated;
  if (outgoing) addMessage(outgoing, true);
  return true;
}

function openProfessionalThread(person) {
  professionalMessages = [{ content: `Olá, ${person.name}! Tenho um pedido de atendimento para você.` }];
}

function respond(accepted, typed) {
  const next = accepted === undefined ? model.simulateResponse(order) : model.respondToRequest(order, accepted);
  if (!updateStatus(next)) return;
  if (accepted === undefined) addMessage(typed || "Ver resposta simulada", true);
  const person = model.getProfessional(order.professionalId);
  const acceptedOrder = order.status === "accepted";
  addMessage(`Pedido enviado a ${person.name}. Aguardando resposta.`);
  addMessage((accepted !== undefined && typed) || (acceptedOrder ? "Aceito o pedido." : "Recuso o pedido."), true, professionalMessages);
}

function reset() {
  view = "client";
  order = model.createOrder();
  editing = "";
  photoAnswered = false;
  showingMatches = false;
  clientMessages = [];
  professionalMessages = [];
}

function openProfile() {
  businessProfile.innerHTML = `<div class="profile-screen">
    <header class="profile-header">${button("Voltar à conversa", "close-profile", { style: "quiet", glyph: "back" })}</header>
    <div class="profile-identity"><img src="assets/marca.png" alt="" width="82" height="82">
    <h2 id="business-profile-title">Seu Zé</h2><p>Serviços residenciais</p></div>
    <div class="profile-details">
      <p>Ajudo você a encontrar profissionais para serviços de hidráulica, eletricidade e pequenos reparos em casa.</p>
      <p>O atendimento acontece por mensagens.</p>
    </div>
    <p class="profile-notice">Protótipo acadêmico · Dados fictícios · Nenhuma contratação real.</p>
  </div>`;
  businessProfile.showModal();
}

function openConversationList(type) {
  const isPhoto = type === "attachment";
  const title = isPhoto ? "Anexar imagem" : "Editar informações";
  const items = isPhoto
    ? button("Enviar foto simulada", "send-attachment")
    : steps.filter((field) => field !== "photo" || order.category === "Hidráulica")
      .map((field) => button(`Editar ${fields[field].edit}`, "edit", { value: field })).join("");
  conversationList.innerHTML = `<div class="dialog-content">
    <div class="dialog-header"><h2 id="conversation-list-title">${title}</h2>${button("Fechar", "close-list", { style: "quiet", glyph: "close" })}</div>
    ${isPhoto ? '<p class="muted">Imagem local para a demonstração.</p>' : ""}
    <div class="option-list">${items}</div>
  </div>`;
  conversationList.showModal();
}

function applyAction(action, value, typed) {
  if (replyTimer !== undefined) {
    if (action !== "reset") return;
    window.clearTimeout(replyTimer);
    replyTimer = undefined;
  }

  switch (action) {
    case "client":
    case "professional":
      if (view === action) return;
      view = action;
      editing = "";
      break;
    case "reset":
      reset();
      break;
    case "open-scenarios":
      openScenarios();
      return;
    case "close-scenarios":
      scenarios.close();
      return;
    case "open-profile":
      openProfile();
      return;
    case "close-profile":
      businessProfile.close();
      return;
    case "open-attachment":
      openConversationList("attachment");
      return;
    case "close-list":
      conversationList.close();
      return;
    case "send-attachment":
      conversationList.close();
      answer("torneira");
      renderReply();
      return;
    case "open-options":
      openOptions();
      return;
    case "close-options":
      professionalOptions.close();
      return;
    case "load-scenario":
      loadScenario(value);
      break;
    case "answer":
      answer(value, typed);
      break;
    case "edit":
      if (conversationList.open) conversationList.close();
      editing = value;
      break;
    case "cancel-edit":
      editing = "";
      break;
    case "review":
      if (showingMatches) rememberResults();
      showingMatches = false;
      break;
    case "edit-current":
      openConversationList("edit");
      return;
    case "search":
      addMessage(typed || "Buscar profissionais", true);
      showingMatches = true;
      break;
    case "select": {
      const person = model.getProfessional(value);
      const selected = model.selectProfessional(order, value);
      if (selected !== order) {
        rememberResults();
        updateStatus(selected, typed || `Quero atendimento com ${person.name}.`);
      }
      if (professionalOptions.open) professionalOptions.close();
      break;
    }
    case "request": {
      const requested = model.requestProfessional(order);
      if (requested !== order) {
        const person = model.getProfessional(order.professionalId);
        addMessage(`${person.name} pode atender ${person.day.toLowerCase()} às ${person.time}. Mão de obra ilustrativa: ${model.formatMoney(person.price)}.`);
        updateStatus(requested, typed || "Pode enviar o pedido.");
        openProfessionalThread(person);
      }
      break;
    }
    case "auto":
      respond(undefined, typed);
      break;
    case "accept":
    case "decline":
      respond(action === "accept", typed);
      break;
    case "confirm": {
      const reserved = model.confirmReservation(order);
      if (reserved !== order) {
        addMessage(`${model.getProfessional(order.professionalId).name} aceitou o pedido.`);
        updateStatus(reserved, typed || "Confirmo a reserva.");
      }
      break;
    }
    case "complete": {
      const completed = model.completeOrder(order);
      if (completed !== order) {
        addMessage("Reserva simulada confirmada.");
        updateStatus(completed, typed || "O serviço foi concluído.");
      }
      break;
    }
    case "cancel-order":
      if (showingMatches && order.status === "draft") rememberResults();
      updateStatus(model.cancelOrder(order), typed || "Quero cancelar o pedido.");
      editing = "";
      break;
    case "options": {
      const previous = order;
      if (updateStatus(model.returnToOptions(order), typed || "Quero ver as opções.")) {
        if (previous.status === "declined") {
          const person = model.getProfessional(previous.professionalId);
          clientMessages.splice(-1, 0, { content: `${person.name} recusou a solicitação.` });
        }
        showingMatches = model.isOrderComplete(order);
      }
      break;
    }
    default:
      return;
  }
  if (["answer", "search", "select", "request", "auto", "accept", "decline", "confirm", "complete", "cancel-order", "options"].includes(action)) renderReply();
  else render();
}

document.addEventListener("click", (event) => {
  const control = event.target.closest("[data-action]");
  if (control) applyAction(control.dataset.action, control.dataset.value);
});

function resizeComposer(input) {
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 85)}px`;
}

app.addEventListener("input", (event) => {
  if (event.target.id !== "description") return;
  resizeComposer(event.target);
  const count = app.querySelector("#description-count");
  if (count) count.textContent = `${event.target.value.length}/${model.descriptionLimit}`;
  app.querySelector("#description-error").hidden = true;
  event.target.removeAttribute("aria-invalid");
});

app.addEventListener("keydown", (event) => {
  if (event.target.id !== "description" || event.key !== "Enter" || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  event.target.form.requestSubmit();
});

function clarify(message, response) {
  const messages = view === "client" ? clientMessages : professionalMessages;
  addMessage(message, true, messages);
  addMessage(response, false, messages);
  renderReply();
}

function receiveProfessional(message, text) {
  if (order.status === "pending") {
    if (/\b(recuso|recusar|nao (?:posso|consigo|vou poder)|nao aceito)\b/.test(text)) {
      applyAction("decline", undefined, message);
      return;
    }
    if (/\b(aceito|aceitar|posso atender|consigo atender)\b/.test(text)) {
      applyAction("accept", undefined, message);
      return;
    }
    clarify(message, "Você consegue atender? Pode responder “aceito” ou “recuso”.");
    return;
  }
  clarify(message, "Por aqui você pode responder quando receber uma nova solicitação.");
}

function beginConversation(message, intent) {
  addMessage(message, true);
  addMessage(intent === "human"
    ? "Esta simulação não encaminha mensagens a um atendente. Posso guiar você na busca por um profissional."
    : greeting);
  const service = replies.serviceIntent(message);
  if (service) {
    order = model.updateOrder(order, { category: service.category });
    addMessage(`Vou buscar ajuda para ${service.category.toLowerCase()}.`);
    if (service.hasDescription) order = model.updateOrder(order, { description: message });
  }
  renderReply();
}

function pendingClientAction(text) {
  if (/^nao\b/.test(text)) return undefined;
  switch (order.status) {
    case "selected":
      if (/^(sim|pode enviar|enviar|solicitar|quero solicitar)( |$)/.test(text)) return "request";
      break;
    case "pending":
      if (/^(ver|simular|mostrar) (?:a )?resposta/.test(text)) return "auto";
      break;
    case "accepted":
      if (/^(sim|confirmo|confirmar|reservar|pode reservar)( |$)/.test(text)) return "confirm";
      break;
    case "reserved":
      if (/\b(conclui|concluir|conclusao|finalizar|finalizado|terminou)\b/.test(text)) return "complete";
      break;
    case "declined":
    case "cancelled":
      if (/\b(outra|outro|opcoes|continuar|retomar)\b/.test(text)) return "options";
      break;
    case "draft":
      if (!showingMatches && /^(sim|buscar|procurar|pesquisar|confirmar pedido)( |$)/.test(text)) return "search";
      break;
  }
  return undefined;
}

function receiveClient(message, text, intent) {
  if (!clientMessages.length) {
    beginConversation(message, intent);
    return;
  }
  if (intent === "human") {
    clarify(message, "Esta simulação não encaminha mensagens a um atendente. Posso continuar ajudando com o pedido por aqui.");
    return;
  }
  if (intent === "cancel") {
    if (order.status === "cancelled" || order.status === "completed") {
      clarify(message, order.status === "cancelled" ? "Seu pedido já foi cancelado." : "O serviço já foi concluído na simulação.");
    } else {
      applyAction("cancel-order", undefined, message);
    }
    return;
  }
  if (editing && /^(voltar|cancelar edicao|voltar sem alterar)$/.test(text)) {
    applyAction("cancel-edit");
    return;
  }

  const field = editing || nextField();
  if (field) {
    const service = field === "category" ? replies.serviceIntent(message) : null;
    const when = ["day", "period"].includes(field) ? replies.availability(message) : {};
    const option = fields[field].options?.find((name) => replies.normalize(name) === text);
    const region = field === "region" && model.regions.find((name) => ` ${text} `.includes(` ${replies.normalize(name)} `));
    const choice = option || region || (field === "category" ? service?.category : when[field]);
    if (field === "description") {
      answer(message, message);
    } else if (field === "category" && service?.hasDescription && !editing) {
      answer(service.category, message, { description: message });
    } else if (field === "photo" && intent === "skipPhoto") {
      answer("", message);
    } else if (choice) {
      answer(choice, message, !editing && ["day", "period"].includes(field) ? when : {});
    } else {
      const options = fields[field].options;
      clarify(message, options
        ? `Não entendi dessa vez. Pode digitar ou escolher uma destas opções: ${options.join(", ")}?`
        : "Se preferir, pode responder “sem foto” e a gente continua.");
      return;
    }
    renderReply();
    return;
  }

  if (showingMatches && order.status === "draft" && !/^nao\b/.test(text)) {
    const person = model.findMatches(order).find(({ name }) => {
      const full = replies.normalize(name);
      return ` ${text} `.includes(` ${full} `) || ` ${text} `.includes(` ${full.split(" ")[0]} `);
    });
    if (person) {
      applyAction("select", person.id, message);
      return;
    }
  }

  const editMatch = /^(?:quero )?(?:corrigir|mudar|trocar|editar|alterar) (?:o |a )?(categoria|descricao|regiao|dia|periodo|foto)$/.exec(text);
  if (editMatch && !["reserved", "completed", "cancelled"].includes(order.status)) {
    const fieldToEdit = steps.find((key) => replies.normalize(fields[key].edit) === editMatch[1]);
    if (fieldToEdit !== "photo" || order.category === "Hidráulica") {
      addMessage(message, true);
      applyAction("edit", fieldToEdit);
      return;
    }
  }
  const action = pendingClientAction(text);
  if (action) applyAction(action, undefined, message);
  else clarify(message, "Não entendi dessa vez. Você pode usar uma das opções da mensagem para continuar.");
}

app.addEventListener("submit", (event) => {
  if (!event.target.matches(".message-composer")) return;
  event.preventDefault();
  if (replyTimer !== undefined) return;
  const input = event.target.elements.description;
  const message = input.value.trim();
  if (!message || input.value.length > model.descriptionLimit) {
    const error = app.querySelector("#description-error");
    const isDescription = view === "client" && (editing || nextField()) === "description";
    error.textContent = !message ? (isDescription ? "Escreva uma descrição para continuar." : "Digite uma mensagem para enviar.") : "Use até 160 caracteres.";
    error.hidden = false;
    input.setAttribute("aria-invalid", "true");
    input.focus();
    return;
  }
  const text = replies.normalize(message);
  input.value = "";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  if (view === "professional") receiveProfessional(message, text);
  else receiveClient(message, text, replies.commonIntent(message));
});

document.querySelector(".scenarios-button").insertAdjacentHTML("afterbegin", icon("layers"));
document.querySelector(".reset-button").insertAdjacentHTML("afterbegin", icon("reset"));
window.visualViewport?.addEventListener("resize", () => {
  const viewport = window.visualViewport;
  if (viewport.scale === 1 && window.innerHeight - viewport.height > 65) {
    document.body.style.setProperty("--usable-height", `${Math.round(viewport.height)}px`);
  } else {
    document.body.style.removeProperty("--usable-height");
  }
});
render(false);
