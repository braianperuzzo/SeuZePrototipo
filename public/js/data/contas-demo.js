"use strict";

/*
 * Perfis de demonstração (seções 5.2 e 6.4 da v4). Cada perfil representa um
 * número de WhatsApp fictício com um nome de perfil fictício; o identificador
 * da conta vem desse número, o que impede contas duplicadas para o mesmo perfil.
 *
 * Clientes: Bruno (novo, sem conta) e Mariana (com conta e histórico).
 * Profissionais: Carlos (novo, sem cadastro) e todos os profissionais do
 * catálogo, cada um com uma conta de demonstração aprovada (N3), criada com
 * sessão ativa na primeira vez em que o perfil é aberto.
 *
 * Tudo aqui é inventado: nomes, números, e-mails (domínio reservado .test) e
 * históricos. V5 (D5): não há PIN nem senha de exemplo. As contas de fábrica
 * começam com sessão aberta e sem senha; quem cria conta escolhe a própria
 * senha, e só um verificador derivado fica guardado.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const catalogo = dep("catalogo", "./catalogo.js");
  const profissionais = dep("profissionais", "./profissionais.js");


  const CAXIAS = "4305108";
  const TIMBO = "4218202";
  const CURITIBA = "4106902";
  // DDD fictício por recorte (o número continua inventado: 9 0000-XXXX).
  const DDD = Object.freeze({ RS: "54", SC: "47", PR: "41" });

  // Serviços concluídos da Lia neste mês, com clientes fictícios (para "quanto ganhei").
  const HISTORICO_LIA = Object.freeze([
    Object.freeze({ problemaId: "torneira", detalhes: ["lugar:cozinha"], valorFinal: 190, fracaoMes: 0.2, regiao: CAXIAS, bairro: "Centro" }),
    Object.freeze({ problemaId: "descarga", detalhes: ["lugar:banheiro"], valorFinal: 220, fracaoMes: 0.5, regiao: "4307906" }),
    Object.freeze({ problemaId: "registro", detalhes: [], valorFinal: 175, fracaoMes: 0.8, regiao: CAXIAS }),
  ]);

  function slug(nome) {
    return nome.split(" ")[0].normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  }

  const base = {
    bruno: Object.freeze({
      id: "bruno", tipo: "cliente", nomePerfil: "Bruno Lima", numero: "0001", genero: "m", descricao: "Cliente novo, sem conta", recorte: "RS",
      conta: null,
    }),
    mariana: Object.freeze({
      id: "mariana", tipo: "cliente", nomePerfil: "Mariana Alves", numero: "0002", genero: "f", descricao: "Cliente com conta e histórico", recorte: "RS",
      conta: Object.freeze({
        nome: "Mariana Alves", regiao: CAXIAS, preferencias: Object.freeze({ periodo: "tarde" }), lembrarPreferencias: true, email: "mariana.alves@exemplo.test",
        historico: Object.freeze([
          Object.freeze({ problemaId: "torneira", detalhes: ["lugar:cozinha"], profissionalId: "h2", diasAtras: 16, hora: "14:00", valorFinal: 175, avaliacao: 5 }),
          Object.freeze({ problemaId: "prateleira", detalhes: ["lugar:sala"], profissionalId: "r1", diasAtras: 39, hora: "10:00", valorFinal: 160, avaliacao: null }),
        ]),
      }),
    }),
    carlos: Object.freeze({
      id: "carlos", tipo: "profissional", nomePerfil: "Carlos Mendes", numero: "0003", genero: "m", descricao: "Profissional novo, sem cadastro", recorte: "RS",
      conta: null,
    }),
    prestador: Object.freeze({
      id: "prestador", tipo: "profissional", nomePerfil: "Novo prestador", numero: "0007", genero: "m",
      descricao: "Cadastro pelo canal de prestadores", recorte: "RS", conta: null,
    }),
    // V5 (D8): clientes complementares dos outros dois recortes, com conta e um serviço anterior.
    helena: Object.freeze({
      id: "helena", tipo: "cliente", nomePerfil: "Helena Martins", numero: "0005", genero: "f", descricao: "Cliente com conta, Timbó", recorte: "SC",
      conta: Object.freeze({
        nome: "Helena Martins", regiao: TIMBO, preferencias: Object.freeze({ periodo: "manha" }), lembrarPreferencias: true, email: "helena.martins@exemplo.test",
        historico: Object.freeze([
          Object.freeze({ problemaId: "torneira", detalhes: ["lugar:cozinha"], profissionalId: "h1", diasAtras: 21, hora: "09:00", valorFinal: 180, avaliacao: 5 }),
        ]),
      }),
    }),
    otavio: Object.freeze({
      id: "otavio", tipo: "cliente", nomePerfil: "Otávio Moreira", numero: "0006", genero: "m", descricao: "Cliente com conta, Curitiba", recorte: "PR",
      conta: Object.freeze({
        nome: "Otávio Moreira", regiao: CURITIBA, preferencias: Object.freeze({ periodo: null }), lembrarPreferencias: false, email: "otavio.moreira@exemplo.test",
        historico: Object.freeze([
          Object.freeze({ problemaId: "tomada", detalhes: ["lugar:sala"], profissionalId: "e4", diasAtras: 30, hora: "14:00", valorFinal: 195, avaliacao: null }),
        ]),
      }),
    }),
  };

  // Um perfil por profissional do catálogo; a Lia mantém o número 0004 da v3.
  let numero = 10;
  const doCatalogo = [];
  for (const item of profissionais.lista) {
    const id = slug(item.nome);
    const area = catalogo.categorias[item.categoria];
    const perfil = Object.freeze({
      id, tipo: "profissional", nomePerfil: item.nome, numero: item.id === "h4" ? "0004" : String(numero).padStart(4, "0"), genero: item.genero,
      descricao: `${area.nome} · conta aprovada`, categoria: item.categoria, catalogo: true, recorte: catalogo.regioes[item.regioes[0]].recorte,
      conta: Object.freeze({
        nome: item.nome, regiao: item.regioes[0] || null, email: `${id}.${item.id}@exemplo.test`, profissionalId: item.id, categoria: item.categoria,
        historico: item.id === "h4" ? HISTORICO_LIA : Object.freeze([]),
      }),
    });
    if (item.id !== "h4") numero += 1;
    base[id] = perfil;
    doCatalogo.push(id);
  }

  const perfis = Object.freeze(base);
  const ordem = Object.freeze(["bruno", "mariana", "helena", "otavio", "carlos", "prestador", ...doCatalogo]);
  const clientes = Object.freeze(ordem.filter((id) => perfis[id].tipo === "cliente"));
  const profissionaisDemo = Object.freeze(ordem.filter((id) => perfis[id].tipo === "profissional"));

  function contaIdDe(perfilId) {
    const perfil = perfis[perfilId];
    return perfil ? `conta-${perfil.numero}` : null;
  }

  function perfilDaConta(contaId) {
    return ordem.find((id) => contaIdDe(id) === contaId) || null;
  }

  // "(54) 9 0000-0001": número fictício (DDD do recorte), mostrado só para leitura.
  function whatsappFicticio(perfilId) {
    const perfil = perfis[perfilId];
    return perfil ? `(${DDD[perfil.recorte] || "54"}) 9 0000-${perfil.numero}` : "";
  }

  // Identificador do profissional de um perfil (o do catálogo, ou um novo para quem se cadastra).
  function profissionalIdDe(perfilId) {
    const perfil = perfis[perfilId];
    if (!perfil || perfil.tipo !== "profissional") return null;
    return perfil.conta && perfil.conta.profissionalId ? perfil.conta.profissionalId : `p${perfil.numero}`;
  }

  // Perfil de demonstração de um profissional (do catálogo ou cadastrado pelo Carlos).
  function perfilDoProfissional(profissionalId) {
    return profissionaisDemo.find((id) => profissionalIdDe(id) === profissionalId) || null;
  }

  const contasDemo = Object.freeze({
    perfis, ordem, clientes, profissionais: profissionaisDemo, contaIdDe, perfilDaConta, whatsappFicticio, profissionalIdDe, perfilDoProfissional,
  });
  SeuZe.contasDemo = contasDemo;
  if (typeof module === "object" && module.exports) module.exports = contasDemo;
})(globalThis);
