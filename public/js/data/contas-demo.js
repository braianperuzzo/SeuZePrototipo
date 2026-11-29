"use strict";

/*
 * Perfis de demonstração (seção 6.4). Cada perfil representa um número de
 * WhatsApp fictício com um nome de perfil fictício; o identificador da conta
 * vem desse número, o que impede contas duplicadas para o mesmo perfil.
 *
 * Tudo aqui é inventado: nomes, números, PINs e históricos. Os PINs são
 * públicos de propósito (aparecem no painel Demo); no produto, cada pessoa
 * criaria o próprio PIN, guardado com proteção no servidor.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});

  const perfis = Object.freeze({
    ana: Object.freeze({
      id: "ana", tipo: "cliente", nomePerfil: "Ana Souza", numero: "0001", descricao: "Cliente novo, sem conta",
      conta: null,
    }),
    mariana: Object.freeze({
      id: "mariana", tipo: "cliente", nomePerfil: "Mariana Alves", numero: "0002", descricao: "Cliente com conta e histórico",
      conta: Object.freeze({
        nome: "Mariana Alves", regiao: "centro", preferencias: Object.freeze({ periodo: "tarde" }), lembrarPreferencias: true, pin: "2580",
        historico: Object.freeze([
          Object.freeze({ problemaId: "torneira", detalhes: ["lugar:cozinha"], profissionalId: "h2", diasAtras: 16, hora: "14:00", valorFinal: 175, avaliacao: 5 }),
          Object.freeze({ problemaId: "prateleira", detalhes: ["lugar:sala"], profissionalId: "r1", diasAtras: 39, hora: "10:00", valorFinal: 160, avaliacao: null }),
        ]),
      }),
    }),
    carlos: Object.freeze({
      id: "carlos", tipo: "profissional", nomePerfil: "Carlos Mendes", numero: "0003", descricao: "Profissional sem cadastro",
      conta: null,
    }),
    lia: Object.freeze({
      id: "lia", tipo: "profissional", nomePerfil: "Lia Nunes", numero: "0004", descricao: "Profissional aprovada",
      conta: Object.freeze({
        nome: "Lia Nunes", regiao: "centro", pin: "1357", profissionalId: "h4",
        // Serviços concluídos neste mês, com clientes fictícios de demonstração (valores simulados).
        historico: Object.freeze([
          Object.freeze({ problemaId: "torneira", detalhes: ["lugar:cozinha"], valorFinal: 190, fracaoMes: 0.2, regiao: "centro" }),
          Object.freeze({ problemaId: "descarga", detalhes: ["lugar:banheiro"], valorFinal: 220, fracaoMes: 0.5, regiao: "norte" }),
          Object.freeze({ problemaId: "registro", detalhes: [], valorFinal: 175, fracaoMes: 0.8, regiao: "centro" }),
        ]),
      }),
    }),
  });

  const ordem = Object.freeze(["ana", "mariana", "carlos", "lia"]);
  const nomesClientes = Object.freeze(["Ana Souza", "Bruno Lima", "Clara Ribeiro", "Diego Martins", "Elisa Rocha", "Fábio Teixeira"]);
  const nomesProfissionais = Object.freeze(["Carlos Mendes", "Paula Freitas", "Renato Dias", "Sílvia Moura"]);

  function contaIdDe(perfilId) {
    const perfil = perfis[perfilId];
    return perfil ? `conta-${perfil.numero}` : null;
  }

  function perfilDaConta(contaId) {
    return ordem.find((id) => contaIdDe(id) === contaId) || null;
  }

  // "(11) 9 0000-0001 (fictício)"
  function whatsappFicticio(perfilId) {
    const perfil = perfis[perfilId];
    return perfil ? `(11) 9 0000-${perfil.numero} (fictício)` : "";
  }

  // Identificador do profissional de um perfil (o do catálogo, ou um novo para quem se cadastra).
  function profissionalIdDe(perfilId) {
    const perfil = perfis[perfilId];
    if (!perfil || perfil.tipo !== "profissional") return null;
    return perfil.conta && perfil.conta.profissionalId ? perfil.conta.profissionalId : `p${perfil.numero}`;
  }

  const contasDemo = Object.freeze({
    perfis, ordem, nomesClientes, nomesProfissionais, contaIdDe, perfilDaConta, whatsappFicticio, profissionalIdDe,
  });
  SeuZe.contasDemo = contasDemo;
  if (typeof module === "object" && module.exports) module.exports = contasDemo;
})(globalThis);
