"use strict";

(function () {
  const serviceTerms = [
    {
      category: "Hidráulica",
      categoryName: /\b(?:hidraulic[ao]s?|encanador(?:a|es|as)?|bombeiro hidraulico)\b/,
      details: /\b(?:torneiras?|vazamentos?|vazando|pingando|canos?|encanamentos?|ralos?|sifao|sifoes|descargas?|registros?|infiltracao|infiltracoes)\b/,
    },
    {
      category: "Eletricidade",
      categoryName: /\b(?:eletricidade|eletricistas?|eletric[ao]s?)\b/,
      details: /\b(?:luminarias?|lampadas?|luzes?|tomadas?|interruptores?|chuveiros?|disjuntores?|curto circuito|energia|fiacao|painel eletrico)\b/,
    },
    {
      category: "Pequenos reparos",
      categoryName: /\b(?:pequenos? reparos?|faz tudo|marido de aluguel)\b/,
      details: /\b(?:prateleiras?|dobradicas?|suportes?|cortinas?|moveis|movel|pendurar (?:um |o )?quadro)\b/,
    },
  ];
  const serviceProblem = /\b(?:vaza|vazam|vazou|vazamento\w*|vazando|pingando|entupid\w*|entupimento|infiltracao|curto circuito|choque|queimad\w*|queimou|quebrad\w*|quebrou|estour\w*|nao \w+|sem energia|solt\w*|piscando)\b/;
  const serviceAction = /\b(?:instal\w*|troc\w*|consert\w*|ajust\w*|arrum\w*|fix\w*|monta\w*|pendur\w*|substitu\w*|desentup\w*|repar\w*)\b/;

  const today = /\b(?:hoje|hj|neste dia)\b/;
  const tomorrow = /\b(?:amanha|dia seguinte)\b/;
  const morning = /\b(?:manha|manhazinha|cedo|cedinho|matutin[ao]|antes do almoco)\b/;
  const afternoon = /\b(?:tarde|vespertin[ao]|depois do almoco|apos o almoco)\b/;

  const cancel = /^(?:(?:eu )?(?:quero|queria|gostaria de|preciso|desejo) (?:de )?|(?:pode|poderia) |por favor )?(?:cancelar|cancela|cancele|desistir|desisto)(?: (?:o |a |do |da )?(?:meu |minha )?(?:pedido|servico|reserva|atendimento|solicitacao))?(?: por favor)?$/;
  const stop = /^(?:eu )?nao quero (?:continuar|mais(?: (?:o|a) (?:pedido|servico|reserva|atendimento|solicitacao))?)$/;
  const human = /\b(?:falar com (?:alguem|(?:(?:o|a|um|uma) )?(?:atendente|humano|pessoa|suporte))|atendimento humano|pessoa de verdade|atendente humano|preciso de (?:um |uma )?atendente|quero (?:um |uma )?atendente)\b/;
  const rejectHuman = /\bnao (?:quero|preciso|desejo|gostaria de)\b/;
  const skipPhoto = /\b(?:sem (?:uma )?(?:foto|imagem)|(?:nao|nem) (?:tenho|quero|posso|vou) (?:uma |mandar |enviar |anexar )*(?:foto|imagem)|pular (?:a )?(?:foto|imagem)|prefiro nao (?:mandar|enviar|anexar))\b/;
  const greeting = /^(?:oi+|ola|opa|e ai|bom dia|boa tarde|boa noite|preciso de (?:uma )?ajuda|pode me ajudar|me ajuda)\b/;

  function normalize(value) {
    return String(value ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function serviceIntent(value) {
    const text = normalize(value);
    const matches = serviceTerms.filter(({ categoryName, details }) => categoryName.test(text) || details.test(text));
    if (matches.length !== 1) return null;

    const [{ category, details }] = matches;
    return { category, hasDescription: details.test(text) && (serviceProblem.test(text) || serviceAction.test(text)) };
  }

  function availability(value) {
    const text = normalize(value).replace(greeting, "").trim();
    const result = {};
    const sameDay = today.test(text);
    const nextDay = tomorrow.test(text);
    const early = morning.test(text);
    const late = afternoon.test(text);

    if (sameDay !== nextDay) result.day = sameDay ? "Hoje" : "Amanhã";
    if (early !== late) result.period = early ? "Manhã" : "Tarde";
    return result;
  }

  function commonIntent(value) {
    const text = normalize(value);
    const request = text.replace(greeting, "").trim();
    if (cancel.test(request) || stop.test(request)) return "cancel";
    if (human.test(text) && !rejectHuman.test(text)) return "human";
    if (skipPhoto.test(text)) return "skipPhoto";
    if (greeting.test(text)) return "greeting";
    return null;
  }

  const replies = { normalize, serviceIntent, availability, commonIntent };
  if (typeof module === "object" && module.exports) {
    module.exports = replies;
  } else {
    globalThis.SeuZeReplies = replies;
  }
})();
