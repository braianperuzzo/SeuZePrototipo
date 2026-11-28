"use strict";

const model = globalThis.SeuZeModel;
const app = document.querySelector("#app");
const scenarios = document.querySelector("#scenarios");
const professionalOptions = document.querySelector("#professional-options");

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
  drop: '<path d="M12 3c3 5 6 8 6 12a6 6 0 0 1-12 0c0-4 3-7 6-12Z"/>',
  bolt: '<path d="m13 3-8 11h6l-1 7 9-11h-7l1-7Z"/>',
  tool: '<path d="M20 4a5 5 0 0 1-6 6l-7 8a2 2 0 0 1-3-3l8-7a5 5 0 0 1 6-6l-3 3 2 2z"/>',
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
  photo: { label: "Foto de exemplo", edit: "foto", prompt: "Quer incluir uma foto de exemplo?" },
  region: { label: "Região", edit: "região", prompt: "Em qual região você precisa do atendimento?", options: model.regions },
  day: { label: "Dia", edit: "dia", prompt: "Qual dia funciona melhor para você?", options: model.days },
  period: { label: "Período", edit: "período", prompt: "Em qual período você pode receber o profissional?", options: model.periods },
};
const steps = ["category", "description", "photo", "region", "day", "period"];
const greeting = "Oi! Eu sou o Seu Zé 👋 Posso te ajudar a encontrar um profissional para um reparo em casa.";
const categoryIcons = ["drop", "bolt", "tool"];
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
let editingOrder = false;
let showingMatches = false;
let photoAnswered = false;
let clientMessages = [{ content: greeting }];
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

function recap({ editable = false, photo = false } = {}) {
  const list = ["category", "description", "region", "day", "period"];
  if (order.category === "Hidráulica" && (editable || order.photo)) list.push("photo");
  return `<ul class="recap">${list.map((field) => `<li class="recap-row">
    <div><span class="recap-label">${fields[field].label}</span><span class="recap-value">${escapeText(fieldValue(field))}</span></div>
    ${editable ? button("Editar", "edit", { style: "text-button", value: field, accessible: `Editar ${fields[field].edit}` }) : ""}
  </li>`).join("")}</ul>${photo && order.photo ? pictures[order.photo] : ""}`;
}

function clock(index) {
  const minutes = 9 * 60 + 41 + index;
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function messageMeta(index, outgoing = false) {
  const time = clock(index);
  return `<span class="message-meta"><time datetime="${time}">${time}</time>${outgoing ? '<span class="ticks" aria-hidden="true">✓✓</span>' : ""}</span>`;
}

function bubble({ content, outgoing, offer }, index) {
  if (offer) return professionCard(offer, index, true);
  return `<div class="bubble ${outgoing ? "from-client" : "from-ze"}"><span class="sr-only">${outgoing ? "Você: " : "Seu Zé: "}</span><p>${escapeText(content)}</p>${messageMeta(index, outgoing)}</div>`;
}

function nextField() {
  return steps.find((field) => field === "photo"
    ? order.category === "Hidráulica" && !photoAnswered
    : !order[field]);
}

function addMessage(content, outgoing = false, messages = clientMessages) {
  messages.push({ content, outgoing });
}

function fieldForm(field) {
  if (field === "description") {
    return `<p class="muted">Digite uma mensagem ou toque numa sugestão.</p>
      <div class="chips">${model.suggestions[order.category].map((suggestion) => button(suggestion, "answer", { style: "chip", value: suggestion })).join("")}</div>`;
  }
  if (field === "photo") {
    return `<p class="muted">Opcional. Você pode usar a imagem abaixo para experimentar como o pedido chega ao profissional.</p>
      ${pictures.torneira}
      <div class="actions">${button("Usar foto de exemplo", "answer", { value: "torneira", glyph: "image" })}
      ${button("Continuar sem foto", "answer", { value: "" })}</div>`;
  }

  const hint = field === "category" && editing && order.photo
    ? '<p class="muted">Ao mudar de categoria, a foto de torneira será removida do pedido.</p>' : "";
  return `${hint}<div class="chips">${fields[field].options.map((option, index) => button(
    field === "period" ? `${option} · ${model.periodHours[option]}` : option,
    "answer",
    { style: "chip", value: option, glyph: field === "category" ? categoryIcons[index] : undefined },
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
    return activeBlock(`Editar ${fields[field].edit}`, `${warning}${fieldForm(field)}<div class="actions">${button("Voltar sem alterar", "cancel-edit", { style: "text-button", glyph: "back" })}</div>`);
  }
  return activeBlock(fields[field].prompt, fieldForm(field), "question-bubble");
}

function professionCard(person, sequence, past = false) {
  const initials = person.name.split(" ").map((part) => part[0]).join("");
  const nameTag = past ? "p" : "h3";
  return `<article class="${past ? "past-offer" : "person-card"} bubble">
    <div class="person-top">
      <span class="initials" aria-hidden="true">${initials}</span>
      <div><${nameTag} class="person-name">${person.name}</${nameTag}><p class="person-category">${person.category}</p></div>
      <strong class="person-price">${model.formatMoney(person.price)}</strong>
    </div>
    <div class="card-details">
      <span>${icon("pin")} ${person.region}</span><span>${icon("clock")} ${person.day}, ${person.time}</span>
    </div>
    <p>${person.scope}</p>
    <p class="compatibility">Atende à categoria e à região no dia e período solicitados.</p>
    <span class="verification">${icon("shield")} ${person.verification}</span>
    ${messageMeta(sequence)}
  </article>`;
}

function searchResult() {
  const matches = model.findMatches(order);
  const editActions = ["region", "day", "period"].map((field) => button(`Editar ${fields[field].edit}`, "edit", { value: field })).join("");
  if (!matches.length) {
    return activeBlock("Nenhum profissional disponível", `<p class="muted">Não encontrei ofertas para ${order.category} em ${order.region}, ${order.day.toLowerCase()} de ${order.period.toLowerCase()}. Você pode testar outra região, dia ou período.</p>
      <div class="actions">${editActions}</div><div class="actions">${button("Revisar pedido", "review", { style: "text-button", glyph: "back" })}</div>`);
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
  const choices = button("Voltar às opções", "options", { glyph: "back" });
  const cancel = button("Cancelar pedido", "cancel-order", { style: "text-button danger" });
  const revise = button("Editar informações", "edit-current", { style: "text-button" });
  let content;

  switch (order.status) {
    case "selected":
      content = `${conditions(person)}<p>Vou enviar seu pedido. A reserva só acontece depois do aceite e da sua confirmação.</p>
        ${requestActions(button("Solicitar profissional", "request", { style: "primary", glyph: "arrow" }), choices)}
        ${requestActions(revise, cancel)}`;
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
      content = `<p>O pedido foi cancelado. Nenhuma cobrança ou comissão foi gerada.</p>${requestActions(choices, revise)}`;
      break;
  }

  return activeBlock(statusLabels[order.status], content);
}

function client() {
  const field = editing || nextField();
  let content;
  if (field) {
    content = wizard(field);
  } else if (editingOrder) {
    content = activeBlock("Editar informações do pedido", `<p class="muted">Escolha a informação que deseja alterar.</p>${recap({ editable: true, photo: true })}${requestActions(button("Voltar ao pedido", "close-order-editor", { style: "text-button", glyph: "back" }))}`);
  } else if (order.status !== "draft") {
    content = clientStatus();
  } else if (showingMatches) {
    content = searchResult();
  } else {
    content = activeBlock("Confira seu pedido", `<p class="muted">Você pode corrigir qualquer informação antes de buscar.</p>${recap({ editable: true, photo: true })}${requestActions(button("Buscar profissionais", "search", { style: "primary", glyph: "arrow" }), button("Cancelar pedido", "cancel-order", { style: "text-button danger" }))}`);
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
  const canType = Boolean(fields[field]?.options || isDescription || (view === "professional" && order.status === "pending"));
  const value = isDescription && editing ? order.description : "";
  const limit = isDescription ? model.descriptionLimit : 40;
  const placeholder = canType ? "Digite uma mensagem" : "Use as opções na conversa";
  return `<form class="message-composer" novalidate>
    <div class="composer-row">
      <div class="composer-input">
        <label class="sr-only" for="description">${isDescription ? "Descreva o que precisa" : "Digite uma mensagem"}</label>
        <textarea id="description" name="description" rows="1" maxlength="${limit}" placeholder="${placeholder}" aria-describedby="${isDescription ? "description-count " : ""}description-error"${canType ? "" : " disabled"}>${escapeText(value)}</textarea>
        ${isDescription ? `<small id="description-count">${value.length}/${limit}</small>` : ""}
      </div>
      <button class="send-button" type="submit" aria-label="${isDescription ? "Enviar descrição" : "Enviar mensagem"}" title="Enviar mensagem"${canType ? "" : " disabled"}>${icon("send")}</button>
    </div>
    <p class="input-error" id="description-error" role="alert" hidden></p>
  </form>`;
}

function conversation() {
  const isClient = view === "client";
  const messages = isClient ? clientMessages : professionalMessages;
  return `<section class="chat-shell" aria-label="Conversa com o Seu Zé">
    <header class="chat-header">
      <img src="assets/marca.png" alt="" width="44" height="44">
      <div><h1>Seu Zé</h1><p class="contact-subtitle">${isClient ? "Atendimento residencial" : "Pedidos de atendimento"}</p>
        <p class="typing-status" role="status" hidden>Digitando<span class="typing-dots" aria-hidden="true">…</span></p></div>
    </header>
    <div class="chat-body" tabindex="0" role="region" aria-label="${isClient ? "Mensagens do atendimento" : "Mensagens do profissional"}">
      <div class="chat-thread">
        <p class="day-label">Hoje</p>
        ${messages.map(bubble).join("")}
        ${isClient ? client() : professional()}
      </div>
    </div>
    ${composer()}
  </section>`;
}

function render(moveFocus = true) {
  app.innerHTML = conversation();
  resizeComposer(app.querySelector("#description"));
  document.querySelectorAll(".role-tab").forEach((control) => {
    control.setAttribute("aria-pressed", String(control.dataset.action === view));
  });
  const chat = app.querySelector(".chat-body");
  const active = app.querySelector("#active-step");
  const gap = active.offsetHeight < chat.clientHeight * 0.72 ? 105 : 14;
  chat.scrollTop = Math.max(0, active.getBoundingClientRect().top - chat.getBoundingClientRect().top - gap);
  if (moveFocus) app.querySelector("#step-title").focus({ preventScroll: true });
}

function renderReply() {
  app.querySelector(".contact-subtitle").hidden = true;
  app.querySelector(".typing-status").hidden = false;
  app.querySelector(".chat-thread").inert = true;
  app.querySelector(".message-composer").inert = true;
  replyTimer = window.setTimeout(() => {
    replyTimer = undefined;
    render();
  }, 180);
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
  editingOrder = false;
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

function answer(value) {
  const field = editing || nextField();
  if (!field) return;
  const updated = model.updateOrder(order, { [field]: value });

  if (field === "photo") photoAnswered = true;
  if (!editing) {
    addMessage(fields[field].prompt);
  }

  if (updated !== order) {
    if (showingMatches && order.status === "draft") rememberResults();
    if (field === "category") photoAnswered = Boolean(editing);
    if (order.professionalId && professionalMessages.length) {
      addMessage("O cliente alterou o pedido. Aguarde uma nova solicitação.", false, professionalMessages);
    }
    order = updated;
    showingMatches = false;
    if (editing) addMessage(`Quero corrigir ${fields[field].edit}: ${fieldValue(field)}`, true);
    editingOrder = false;
  }
  if (!editing) addMessage(fieldValue(field), true);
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

function respond(accepted) {
  const next = accepted === undefined ? model.simulateResponse(order) : model.respondToRequest(order, accepted);
  if (!updateStatus(next)) return;
  const person = model.getProfessional(order.professionalId);
  const acceptedOrder = order.status === "accepted";
  addMessage(`Pedido enviado a ${person.name}. Aguardando resposta.`);
  addMessage(acceptedOrder ? "Aceito o pedido." : "Recuso o pedido.", true, professionalMessages);
}

function reset() {
  view = "client";
  order = model.createOrder();
  editing = "";
  editingOrder = false;
  photoAnswered = false;
  showingMatches = false;
  clientMessages = [{ content: greeting }];
  professionalMessages = [];
}

document.addEventListener("click", (event) => {
  const control = event.target.closest("[data-action]");
  if (!control) return;
  const { action, value } = control.dataset;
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
      editingOrder = false;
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
      answer(value);
      break;
    case "edit":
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
      editingOrder = true;
      break;
    case "close-order-editor":
      editingOrder = false;
      break;
    case "search":
      addMessage("Buscar profissionais", true);
      showingMatches = true;
      break;
    case "select": {
      const person = model.getProfessional(value);
      const selected = model.selectProfessional(order, value);
      if (selected !== order) {
        rememberResults();
        updateStatus(selected, `Quero atendimento com ${person.name}.`);
      }
      professionalOptions.close();
      break;
    }
    case "request": {
      const requested = model.requestProfessional(order);
      if (requested !== order) {
        const person = model.getProfessional(order.professionalId);
        addMessage(`${person.name} pode atender ${person.day.toLowerCase()} às ${person.time}. Mão de obra ilustrativa: ${model.formatMoney(person.price)}.`);
        updateStatus(requested, "Pode enviar o pedido.");
        openProfessionalThread(person);
      }
      break;
    }
    case "auto":
      respond();
      break;
    case "accept":
    case "decline":
      respond(action === "accept");
      break;
    case "confirm": {
      const reserved = model.confirmReservation(order);
      if (reserved !== order) {
        addMessage(`${model.getProfessional(order.professionalId).name} aceitou o pedido.`);
        updateStatus(reserved, "Confirmo a reserva.");
      }
      break;
    }
    case "complete": {
      const completed = model.completeOrder(order);
      if (completed !== order) {
        addMessage("Reserva simulada confirmada.");
        updateStatus(completed, "O serviço foi concluído.");
      }
      break;
    }
    case "cancel-order":
      updateStatus(model.cancelOrder(order), "Quero cancelar o pedido.");
      break;
    case "options": {
      const previous = order;
      if (updateStatus(model.returnToOptions(order), "Quero ver as opções.")) {
        if (previous.status === "declined") {
          const person = model.getProfessional(previous.professionalId);
          clientMessages.splice(-1, 0, { content: `${person.name} recusou a solicitação.` });
        }
        showingMatches = true;
      }
      break;
    }
    default:
      return;
  }
  if (["answer", "search", "select", "request", "auto", "accept", "decline", "confirm", "complete", "cancel-order", "options"].includes(action)) renderReply();
  else render();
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

function normalizeReply(value) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase();
}

app.addEventListener("submit", (event) => {
  if (!event.target.matches(".message-composer")) return;
  event.preventDefault();
  if (replyTimer !== undefined) return;
  const input = event.target.elements.description;
  if (input.disabled) return;
  const isProfessional = view === "professional";
  const field = isProfessional ? "" : editing || nextField();
  let value = input.value.trim();
  let message = "";
  if (!value) {
    message = field === "description" ? "Escreva uma descrição para continuar." : "Digite uma resposta ou escolha uma das opções.";
  } else if (field === "description") {
    if (input.value.length > model.descriptionLimit) message = "Use até 160 caracteres.";
  } else {
    const options = isProfessional ? professionalReplies : fields[field].options;
    value = options.find((option) => normalizeReply(option) === normalizeReply(value));
    if (!value) message = `Escolha ou digite uma das opções: ${options.join(", ")}.`;
  }

  if (message) {
    const error = app.querySelector("#description-error");
    error.textContent = message;
    error.hidden = false;
    input.setAttribute("aria-invalid", "true");
    input.focus();
    return;
  }
  if (isProfessional) respond(value === professionalReplies[0]);
  else answer(value);
  renderReply();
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
