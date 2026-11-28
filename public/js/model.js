"use strict";

(function () {
  const categories = Object.freeze(["Hidráulica", "Eletricidade", "Pequenos reparos"]);
  const regions = Object.freeze(["Centro", "Vila Nova"]);
  const days = Object.freeze(["Hoje", "Amanhã"]);
  const periods = Object.freeze(["Manhã", "Tarde"]);
  const periodHours = Object.freeze({
    Manhã: "8h às 12h",
    Tarde: "13h às 18h",
  });
  const suggestions = Object.freeze({
    Hidráulica: Object.freeze(["Torneira pingando", "Vazamento no sifão", "Troca de registro"]),
    Eletricidade: Object.freeze(["Troca de luminária", "Tomada sem energia", "Troca de interruptor"]),
    "Pequenos reparos": Object.freeze(["Instalação de prateleira", "Ajuste de dobradiça", "Fixação de suporte"]),
  });
  const commissionRate = 0.15;
  const proPlanPrice = 39.90;
  const descriptionLimit = 160;

  function professional(id, name, category, region, day, time, price, scope, enabled = true) {
    const [hour, minute] = time.split("h").map(Number);
    return Object.freeze({
      id, name, category, region, day, time, price, scope, enabled,
      period: hour < 12 ? "Manhã" : "Tarde",
      timeInMinutes: hour * 60 + minute,
      verification: "Identidade verificada (simulação)",
    });
  }

  const professionals = Object.freeze([
    professional("H00", "Nilo Vaz", "Hidráulica", "Centro", "Hoje", "13h30", 150,
      "Diagnóstico e reparo hidráulico simples.", false),
    professional("H01", "Joana Prado", "Hidráulica", "Centro", "Hoje", "14h", 175,
      "Diagnóstico e pequenos reparos em torneiras, sifões e conexões acessíveis."),
    professional("H02", "Rui Avelar", "Hidráulica", "Centro", "Hoje", "15h", 205,
      "Diagnóstico e reparo em torneiras e registros acessíveis."),
    professional("H03", "Lia Nunes", "Hidráulica", "Centro", "Hoje", "16h30", 190,
      "Diagnóstico e pequenos reparos em torneiras, registros e pontos de água acessíveis."),
    professional("H04", "Bento Reis", "Hidráulica", "Centro", "Hoje", "17h", 215,
      "Diagnóstico e correção de vazamentos simples em pontos acessíveis."),
    professional("E01", "Nina Valim", "Eletricidade", "Vila Nova", "Amanhã", "9h", 180,
      "Diagnóstico inicial e instalação ou troca de luminárias, tomadas e interruptores."),
    professional("E02", "Ivo Melo", "Eletricidade", "Vila Nova", "Amanhã", "10h30", 210,
      "Diagnóstico e pequenos reparos em pontos elétricos e iluminação."),
    professional("R01", "Dora Lima", "Pequenos reparos", "Centro", "Amanhã", "14h", 160,
      "Instalação de prateleiras e suportes ou ajuste de dobradiças."),
  ]);

  const criteria = { category: categories, region: regions, day: days, period: periods };
  const matchingFields = Object.keys(criteria);
  const editableFields = [...matchingFields, "description", "photo"];
  const editableStatuses = ["draft", "selected", "pending", "declined", "accepted", "cancelled"];
  const selectableStatuses = ["draft", "selected", "declined"];

  function createOrder(seed = {}) {
    return updateOrder({
      category: "",
      description: "",
      region: "",
      day: "",
      period: "",
      photo: "",
      status: "draft",
      professionalId: null,
      declinedIds: [],
    }, seed);
  }

  function validDescription(value) {
    return typeof value === "string" && value.length <= descriptionLimit && value.trim() !== "";
  }

  function updateOrder(order, patch) {
    if (!editableStatuses.includes(order.status)) return order;

    const updated = { ...order };
    for (const field of editableFields) {
      if (!Object.hasOwn(patch, field)) continue;
      const value = patch[field];
      if (field === "description") {
        if (!validDescription(value)) return order;
        updated.description = value.trim();
      } else if (field === "photo") {
        if (value !== "" && value !== "torneira") return order;
        updated.photo = value;
      } else {
        if (!criteria[field].includes(value)) return order;
        updated[field] = value;
      }
    }
    if (updated.category !== "Hidráulica") updated.photo = "";

    if (!editableFields.some((field) => updated[field] !== order[field])) return order;
    return { ...updated, status: "draft", professionalId: null };
  }

  function isOrderComplete(order) {
    return validDescription(order.description)
      && matchingFields.every((field) => criteria[field].includes(order[field]));
  }

  function findMatches(order) {
    if (!isOrderComplete(order)) return [];

    return professionals
      .filter((entry) => entry.enabled
        && !order.declinedIds.includes(entry.id)
        && matchingFields.every((field) => entry[field] === order[field]))
      .sort((first, second) => first.timeInMinutes - second.timeInMinutes
        || first.id.localeCompare(second.id))
      .slice(0, 3);
  }

  function getProfessional(id) {
    return professionals.find((entry) => entry.id === id);
  }

  function selectProfessional(order, id) {
    if (!selectableStatuses.includes(order.status)) return order;
    if (order.status === "selected" && order.professionalId === id) return order;
    if (!findMatches(order).some((entry) => entry.id === id)) return order;

    return { ...order, status: "selected", professionalId: id };
  }

  function requestProfessional(order) {
    if (order.status !== "selected") return order;
    return { ...order, status: "pending" };
  }

  function respondToRequest(order, accepted) {
    if (order.status !== "pending" || typeof accepted !== "boolean") return order;
    if (accepted) return { ...order, status: "accepted" };

    return {
      ...order,
      status: "declined",
      declinedIds: [...order.declinedIds, order.professionalId],
    };
  }

  function simulateResponse(order) {
    return respondToRequest(order, order.professionalId !== "H02");
  }

  function confirmReservation(order) {
    if (order.status !== "accepted") return order;
    return { ...order, status: "reserved" };
  }

  function completeOrder(order) {
    if (order.status !== "reserved") return order;
    return { ...order, status: "completed" };
  }

  function cancelOrder(order) {
    if (order.status === "completed" || order.status === "cancelled") return order;
    if (order.status === "selected") return { ...order, status: "cancelled", professionalId: null };
    return { ...order, status: "cancelled" };
  }

  function returnToOptions(order) {
    if (!["selected", "declined", "cancelled"].includes(order.status)) return order;
    return { ...order, status: "draft", professionalId: null };
  }

  function createProfessionalDemo() {
    const order = createOrder({
      category: "Hidráulica",
      description: "Torneira pingando",
      region: "Centro",
      day: "Hoje",
      period: "Tarde",
    });
    return requestProfessional(selectProfessional(order, "H03"));
  }

  const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

  function formatMoney(value) {
    return currency.format(value);
  }

  function commission(price) {
    return Math.round(price * commissionRate * 100) / 100;
  }

  function earnedCommission(order) {
    if (order.status !== "completed") return 0;
    return commission(getProfessional(order.professionalId).price);
  }

  const model = {
    categories, regions, days, periods, periodHours, suggestions, professionals,
    commissionRate, proPlanPrice, descriptionLimit, createOrder, updateOrder, isOrderComplete, findMatches,
    getProfessional, selectProfessional, requestProfessional, respondToRequest, simulateResponse,
    confirmReservation, completeOrder, cancelOrder, returnToOptions, createProfessionalDemo,
    formatMoney, commission, earnedCommission,
  };

  if (typeof module === "object" && module.exports) {
    module.exports = model;
  } else {
    globalThis.SeuZeModel = model;
  }
})();
