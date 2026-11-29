"use strict";

/*
 * Definições dos WhatsApp Flows do protótipo (seção 6.6), num formato
 * inspirado no Flow JSON: { id, titulo, exigeSessao, telas: [{ id, titulo,
 * componentes, rodape: { rotulo, acao } }] }.
 *
 * Na v4, nome, e-mail e ponto de referência são campos digitáveis (seção 9,
 * N1 com o ajuste do responsável): ficam só na memória da aba e nunca são
 * guardados no navegador. Região, dias, períodos e preferências vêm de
 * listas; o endereço é o de demonstração, só para leitura; o PIN é atribuído.
 * Textos com {{chave}} são preenchidos com os dados iniciais da mensagem
 * ou com os dados da conta (data_exchange simulado).
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const catalogo = dep("catalogo", "./data/catalogo.js");

  const regioes = catalogo.ordemRegioes.map((id) => ({ id, titulo: catalogo.regioes[id].nome }));
  const areas = catalogo.ordemCategorias.map((id) => ({ id, titulo: catalogo.categorias[id].nome }));
  const DIAS = [
    { id: "1", titulo: "Segunda" }, { id: "2", titulo: "Terça" }, { id: "3", titulo: "Quarta" },
    { id: "4", titulo: "Quinta" }, { id: "5", titulo: "Sexta" }, { id: "6", titulo: "Sábado" },
  ];
  const PERIODOS = [{ id: "manha", titulo: "Manhã (8h às 12h)" }, { id: "tarde", titulo: "Tarde (13h às 18h)" }];
  const voltar = { rotulo: "Voltar", acao: { tipo: "navigate", tela: "__voltar__" } };

  const TERMOS = {
    id: "termos", titulo: "Termos",
    componentes: [
      { tipo: "TextHeading", texto: "Termos e privacidade da demonstração" },
      { tipo: "TextBody", texto: "Este é um protótipo acadêmico. Profissionais, valores, avaliações, contas e PINs são fictícios, e nenhum serviço é contratado de verdade." },
      { tipo: "TextBody", texto: "Use dados fictícios. O nome, o e-mail e o ponto de referência que você digitar ficam só nesta aba: somem ao recarregar a página e nunca saem do seu navegador." },
      { tipo: "TextBody", texto: "Ficam guardados neste navegador só os dados da demonstração escolhidos em listas (região e preferências), o PIN atribuído e os pedidos. Mensagens, fotos e localização nunca são guardadas." },
      { tipo: "TextBody", texto: "Você pode apagar tudo em Minha conta, em Excluir meus dados. No produto, cadastro e acesso teriam um servidor próprio, com o PIN protegido e limite de tentativas." },
    ],
    rodape: voltar,
  };

  const cadastroCliente = {
    id: "cadastro_cliente", titulo: "Cadastro", exigeSessao: false,
    telas: [
      {
        id: "conta", titulo: "Sua conta",
        componentes: [
          { tipo: "TextBody", texto: "WhatsApp: {{whatsapp}}" },
          { tipo: "TextInput", entrada: "text", formato: "nome", nome: "nome", rotulo: "Nome", obrigatorio: true, inicial: "nome", ajuda: "Como o profissional vai te chamar" },
          { tipo: "TextInput", entrada: "email", formato: "email", nome: "email", rotulo: "E-mail (opcional)", ajuda: "Use um e-mail fictício nesta demonstração" },
          { tipo: "Dropdown", nome: "regiao", rotulo: "Região", obrigatorio: true, opcoes: regioes, inicial: "regiao" },
          { tipo: "TextInput", entrada: "text", formato: "livre", maximo: 60, nome: "referencia", rotulo: "Ponto de referência", ajuda: "Opcional. Ex.: portão verde, casa 2. Use dados fictícios" },
          { tipo: "TextBody", texto: "Endereço de demonstração: {{endereco}}" },
          { tipo: "TextCaption", texto: "Seu PIN de demonstração: {{pinEspacado}}" },
          { tipo: "OptIn", nome: "termos", rotulo: "Li e aceito os termos e a privacidade da demonstração", obrigatorio: true },
          { tipo: "EmbeddedLink", rotulo: "Ler termos", destino: "termos" },
          { tipo: "OptIn", nome: "lembrar", rotulo: "Lembrar minhas preferências nos próximos pedidos" },
        ],
        rodape: { rotulo: "Criar conta e enviar pedido", acao: { tipo: "complete", campos: ["nome", "email", "regiao", "referencia", "termos", "lembrar"], dados: ["pin"] } },
      },
      TERMOS,
    ],
  };

  const acesso = {
    id: "acesso", titulo: "Acesso", exigeSessao: false,
    telas: [
      {
        id: "pin", titulo: "Confirme que é você",
        componentes: [
          { tipo: "TextBody", texto: "{{conta}}" },
          { tipo: "TextInput", entrada: "passcode", nome: "pin", rotulo: "PIN", obrigatorio: true, comprimento: 4, ajuda: "PIN de demonstração. Ele aparece no painel Demo." },
          { tipo: "TextCaption", texto: "Tente de novo às {{bloqueadaAte}}.", visivelSe: "bloqueadaAte", regiaoViva: true },
          { tipo: "EmbeddedLink", rotulo: "Esqueci o PIN", destino: "esqueci" },
        ],
        rodape: { rotulo: "Entrar", acao: { tipo: "complete", campos: ["pin"] }, desabilitadoSe: "bloqueadaAte" },
      },
      {
        id: "esqueci", titulo: "Esqueci o PIN",
        componentes: [
          { tipo: "TextBody", texto: "No produto, o acesso seria recuperado por uma verificação com a equipe." },
          { tipo: "TextBody", texto: "Nesta demonstração, o PIN de cada perfil aparece no painel Demo, em Quem está usando." },
        ],
        rodape: voltar,
      },
    ],
  };

  function excluirTela(texto) {
    return {
      id: "excluir", titulo: "Excluir meus dados",
      componentes: [
        { tipo: "TextBody", texto },
        { tipo: "OptIn", nome: "entendi", rotulo: "Entendi e quero excluir meus dados desta demonstração", obrigatorio: true },
      ],
      rodape: { rotulo: "Excluir meus dados", acao: { tipo: "complete", resposta: { acao: "excluir" }, campos: ["entendi"] } },
    };
  }

  const encerrarTela = {
    id: "encerrar", titulo: "Encerrar sessão",
    componentes: [{ tipo: "TextBody", texto: "Seus pedidos e seu histórico continuam guardados. Na próxima ação da conta, eu peço seu PIN de demonstração." }],
    rodape: { rotulo: "Encerrar sessão", acao: { tipo: "complete", resposta: { acao: "encerrar" } } },
  };

  const contaCliente = {
    id: "conta_cliente", titulo: "Minha conta", exigeSessao: true, dadosDaConta: true,
    telas: [
      {
        id: "inicio", titulo: "Minha conta",
        componentes: [
          { tipo: "TextCaption", texto: "{{nome}} · dados fictícios desta demonstração" },
          {
            tipo: "NavigationList", nome: "menu",
            itens: [
              { id: "pedidos", titulo: "Pedidos em andamento", destino: "pedidos" },
              { id: "historico", titulo: "Histórico", destino: "historico" },
              { id: "dados", titulo: "Meus dados", destino: "dados" },
              { id: "preferencias", titulo: "Preferências", destino: "preferencias" },
              { id: "encerrar", titulo: "Encerrar sessão", destino: "encerrar" },
              { id: "excluir", titulo: "Excluir meus dados", destino: "excluir" },
            ],
          },
        ],
        rodape: null,
      },
      {
        id: "pedidos", titulo: "Pedidos em andamento",
        componentes: [
          { tipo: "NavigationList", nome: "pedido", fonte: "emAndamento", destino: "pedido", vazio: "Nenhum pedido em andamento." },
        ],
        rodape: voltar,
      },
      {
        id: "pedido", titulo: "Pedido",
        componentes: [
          { tipo: "TextBody", fonte: "pedidoSelecionado.linhas" },
          { tipo: "RadioButtonsGroup", nome: "texto", rotulo: "O que você quer fazer?", fonte: "pedidoSelecionado.acoes", obrigatorio: true },
        ],
        rodape: { rotulo: "Enviar ao chat", acao: { tipo: "complete", resposta: { acao: "texto" }, campos: ["texto"] } },
      },
      {
        id: "historico", titulo: "Histórico",
        componentes: [{ tipo: "TextBody", fonte: "historicoLinhas", vazio: "Nenhum serviço concluído ainda." }],
        rodape: voltar,
      },
      {
        id: "dados", titulo: "Meus dados",
        componentes: [
          { tipo: "TextBody", texto: "WhatsApp: {{dados.whatsapp}}" },
          { tipo: "TextInput", entrada: "text", formato: "nome", nome: "nome", rotulo: "Nome", obrigatorio: true, inicial: "dados.nome", ajuda: "Como o profissional vai te chamar" },
          { tipo: "TextInput", entrada: "email", formato: "email", nome: "email", rotulo: "E-mail (opcional)", ajuda: "Use um e-mail fictício nesta demonstração", inicial: "dados.email" },
          { tipo: "Dropdown", nome: "regiao", rotulo: "Região", obrigatorio: true, opcoes: regioes, inicial: "dados.regiao" },
          { tipo: "TextInput", entrada: "text", formato: "livre", maximo: 60, nome: "referencia", rotulo: "Ponto de referência", ajuda: "Opcional. Use dados fictícios", inicial: "dados.referencia" },
          { tipo: "TextBody", texto: "Endereço de demonstração: {{dados.endereco}} (só para leitura)" },
          { tipo: "TextCaption", texto: "{{dados.aviso}}" },
        ],
        rodape: { rotulo: "Salvar", acao: { tipo: "complete", resposta: { acao: "dados" }, campos: ["nome", "email", "regiao", "referencia"] } },
      },
      {
        id: "preferencias", titulo: "Preferências",
        componentes: [
          { tipo: "RadioButtonsGroup", nome: "periodo", rotulo: "Período preferido", obrigatorio: true, opcoes: [...PERIODOS, { id: "", titulo: "Sem preferência" }], inicial: "preferencias.periodo" },
          { tipo: "RadioButtonsGroup", nome: "lembrar", rotulo: "Lembrar minhas preferências", obrigatorio: true, opcoes: [{ id: "sim", titulo: "Sim" }, { id: "nao", titulo: "Não" }], inicial: "preferencias.lembrarTexto" },
        ],
        rodape: { rotulo: "Salvar", acao: { tipo: "complete", resposta: { acao: "preferencias" }, campos: ["periodo", "lembrar"] } },
      },
      encerrarTela,
      excluirTela("Isso cancela seus pedidos em andamento (avisando os profissionais) e apaga sua conta, suas preferências e seu histórico desta demonstração. Nos registros dos profissionais, seu nome vira cliente removido."),
    ],
  };

  const cadastroProfissional = {
    id: "cadastro_profissional", titulo: "Cadastro", exigeSessao: false,
    telas: [
      {
        id: "dados", titulo: "Seus dados",
        componentes: [
          { tipo: "TextBody", texto: "WhatsApp: {{whatsapp}}" },
          { tipo: "TextInput", entrada: "text", formato: "nome", nome: "nome", rotulo: "Nome", obrigatorio: true, inicial: "nome", ajuda: "Como os clientes vão te chamar" },
          { tipo: "TextInput", entrada: "email", formato: "email", nome: "email", rotulo: "E-mail (opcional)", ajuda: "Use um e-mail fictício nesta demonstração" },
        ],
        rodape: { rotulo: "Continuar", acao: { tipo: "navigate", tela: "servicos" } },
      },
      {
        id: "servicos", titulo: "O que você faz",
        componentes: [
          { tipo: "CheckboxGroup", nome: "areas", rotulo: "Áreas", obrigatorio: true, opcoes: areas },
          { tipo: "ChipsSelector", nome: "especialidades", rotulo: "Especialidades", fonte: "especialidadesDasAreas" },
        ],
        rodape: { rotulo: "Continuar", acao: { tipo: "navigate", tela: "onde" } },
      },
      {
        id: "onde", titulo: "Onde e quando",
        componentes: [
          { tipo: "CheckboxGroup", nome: "regioes", rotulo: "Regiões", obrigatorio: true, opcoes: regioes },
          { tipo: "CheckboxGroup", nome: "dias", rotulo: "Dias", obrigatorio: true, opcoes: DIAS },
          { tipo: "CheckboxGroup", nome: "periodos", rotulo: "Períodos", obrigatorio: true, opcoes: PERIODOS },
        ],
        rodape: { rotulo: "Continuar", acao: { tipo: "navigate", tela: "valor" } },
      },
      {
        id: "valor", titulo: "Valor e termos",
        componentes: [
          { tipo: "TextInput", entrada: "number", nome: "valorBase", rotulo: "Valor base (R$)", obrigatorio: true, minimo: 80, maximo: 400, ajuda: "Mão de obra, de 80 a 400. Aparece aos clientes como estimativa" },
          { tipo: "TextCaption", texto: "Seu PIN de demonstração: {{pinEspacado}}" },
          { tipo: "TextBody", texto: "Depois do envio, a equipe confere seus documentos antes de liberar pedidos." },
          { tipo: "OptIn", nome: "termos", rotulo: "Aceito a comissão de 15% sobre serviços concluídos e os termos da demonstração", obrigatorio: true },
          { tipo: "EmbeddedLink", rotulo: "Ler termos", destino: "termos" },
        ],
        rodape: { rotulo: "Enviar cadastro", acao: { tipo: "complete", campos: ["nome", "email", "areas", "especialidades", "regioes", "dias", "periodos", "valorBase", "termos"], dados: ["pin"] } },
      },
      TERMOS,
    ],
  };

  const contaProfissional = {
    id: "conta_profissional", titulo: "Conta do profissional", exigeSessao: true, dadosDaConta: true,
    telas: [
      {
        id: "inicio", titulo: "Sua conta",
        componentes: [
          { tipo: "TextCaption", texto: "{{perfil.nome}} · dados fictícios desta demonstração" },
          {
            tipo: "NavigationList", nome: "menu",
            itens: [
              { id: "pedidos", titulo: "Pedidos", destino: "pedidos" },
              { id: "agenda", titulo: "Minha agenda", destino: "agenda" },
              { id: "ganhos", titulo: "Ganhos", destino: "ganhos" },
              { id: "perfil", titulo: "Perfil", destino: "perfil" },
              { id: "plano", titulo: "Plano Pro", destino: "plano" },
              { id: "encerrar", titulo: "Encerrar sessão", destino: "encerrar" },
              { id: "excluir", titulo: "Excluir meus dados", destino: "excluir" },
            ],
          },
        ],
        rodape: null,
      },
      {
        id: "pedidos", titulo: "Pedidos",
        componentes: [{ tipo: "TextBody", fonte: "pedidosLinhas", vazio: "Nenhum pedido em andamento." }],
        rodape: voltar,
      },
      {
        id: "agenda", titulo: "Minha agenda",
        componentes: [
          { tipo: "TextBody", texto: "Horário com serviço confirmado não sai da agenda: antes, remarque ou cancele esse serviço." },
          { tipo: "CheckboxGroup", nome: "dias", rotulo: "Dias", obrigatorio: true, opcoes: DIAS, inicial: "agenda.diasTexto" },
          { tipo: "CheckboxGroup", nome: "periodos", rotulo: "Períodos", obrigatorio: true, opcoes: PERIODOS, inicial: "agenda.periodos" },
        ],
        rodape: { rotulo: "Revisar", acao: { tipo: "data_exchange", nome: "previa_agenda", campos: ["dias", "periodos"], tela: "agenda_confirmar" } },
      },
      {
        id: "agenda_confirmar", titulo: "Confira a mudança",
        componentes: [{ tipo: "TextBody", fonte: "previa" }],
        rodape: { rotulo: "Salvar agenda", acao: { tipo: "complete", resposta: { acao: "agenda" }, campos: ["dias", "periodos"] } },
      },
      {
        id: "ganhos", titulo: "Ganhos",
        componentes: [
          { tipo: "TextBody", fonte: "ganhos.linhas", vazio: "Nenhum serviço concluído neste mês." },
          { tipo: "TextBody", texto: "{{ganhos.total}}" },
          { tipo: "TextCaption", texto: "Comissão calculada sobre o valor final informado." },
        ],
        rodape: voltar,
      },
      {
        id: "perfil", titulo: "Perfil",
        componentes: [
          { tipo: "TextBody", texto: "{{perfil.verificadoTexto}}" },
          { tipo: "CheckboxGroup", nome: "regioes", rotulo: "Regiões", obrigatorio: true, opcoes: regioes, inicial: "perfil.regioes", visivelSe: "perfil.editavel" },
          { tipo: "TextInput", entrada: "number", nome: "valorBase", rotulo: "Valor base (R$)", obrigatorio: true, minimo: 80, maximo: 400, ajuda: "Mão de obra, de 80 a 400. Aparece aos clientes como estimativa", inicial: "perfil.valorBase", visivelSe: "perfil.editavel" },
          { tipo: "TextBody", texto: "Nesta demonstração, o perfil dos profissionais de exemplo é fixo.", ocultoSe: "perfil.editavel" },
        ],
        rodape: { rotulo: "Salvar", acao: { tipo: "complete", resposta: { acao: "perfil" }, campos: ["regioes", "valorBase"] }, desabilitadoSe: "perfil.naoEditavel" },
      },
      {
        id: "plano", titulo: "Plano Pro",
        componentes: [
          { tipo: "TextBody", texto: "O Plano Pro é uma proposta em estudo: um plano opcional de R$ 39,90 por mês, com perfil e agenda." },
          { tipo: "TextBody", texto: "Ele nunca muda a ordem em que você aparece para os clientes. Nesta demonstração nada é cobrado e não existe assinatura." },
        ],
        rodape: voltar,
      },
      encerrarTela,
      excluirTela("Isso cancela seus pedidos em andamento (avisando os clientes) e apaga sua conta desta demonstração. Nos registros dos clientes, seu nome vira profissional removido."),
    ],
  };

  const lista = Object.freeze([cadastroCliente, acesso, contaCliente, cadastroProfissional, contaProfissional]);

  const definicoesFlows = Object.freeze({
    lista,
    porId: (id) => lista.find((item) => item.id === id) || null,
    DIAS, PERIODOS,
  });
  SeuZe.definicoesFlows = definicoesFlows;
  if (typeof module === "object" && module.exports) module.exports = definicoesFlows;
})(globalThis);
