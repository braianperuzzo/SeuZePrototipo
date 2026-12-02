"use strict";

/*
 * Definições dos WhatsApp Flows do protótipo (seção 6.6), num formato
 * inspirado no Flow JSON: { id, titulo, exigeSessao, telas: [{ id, titulo,
 * componentes, rodape: { rotulo, acao } }] }.
 *
 * Na V5 (D5), nome e e-mail fictícios são digitados e guardados neste
 * navegador com ciência da pessoa; a senha é criada por ela e a interface só
 * passa adiante o verificador derivado (PBKDF2). Ponto de referência fica só
 * na memória da aba. Região, dias, períodos e preferências vêm de listas.
 * Textos com {{chave}} são preenchidos com os dados iniciais da mensagem
 * ou com os dados da conta (data_exchange simulado).
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const catalogo = dep("catalogo", "./data/catalogo.js");

  const regioes = catalogo.ordemRegioes.map((id) => ({ id, titulo: catalogo.regioes[id].rotulo }));
  const recortes = catalogo.ordemRecortes.map((id) => ({ id, titulo: catalogo.recortes[id].nome }));
  const areas = catalogo.ordemCategorias.map((id) => ({ id, titulo: catalogo.categorias[id].nome }));
  const DIAS = [
    { id: "1", titulo: "Segunda" }, { id: "2", titulo: "Terça" }, { id: "3", titulo: "Quarta" },
    { id: "4", titulo: "Quinta" }, { id: "5", titulo: "Sexta" }, { id: "6", titulo: "Sábado" },
  ];
  const PERIODOS = [{ id: "manha", titulo: "Manhã (8h às 12h)" }, { id: "tarde", titulo: "Tarde (13h às 18h)" }];
  const DATAS_ESPECIAIS = { sabado: "Sábado", domingo: "Domingo", feriado: "Feriado" };
  const MODOS_ESPECIAIS = [{ id: "indisponivel", titulo: "Não atender" }, { id: "normal", titulo: "Atender pelo preço normal" },
    { id: "acrescimo", titulo: "Atender com acréscimo fixo" }];
  const CAMPOS_AGENDA = ["dias", "periodos", ...Object.keys(DATAS_ESPECIAIS).flatMap((classe) => [classe, `${classe}Valor`])];
  const voltar = { rotulo: "Voltar", acao: { tipo: "navigate", tela: "__voltar__" } };
  const AJUDA_SENHA_NOVA = "Use uma frase de 15 a 128 caracteres. Evite senhas comuns e dados da conta.";
  const senhaConta = {
    id: "senha", titulo: "Alterar senha",
    componentes: [
      { tipo: "TextInput", entrada: "senha", nome: "senha", rotulo: "Senha atual", obrigatorio: true },
      { tipo: "TextInput", entrada: "senha", nova: true, nome: "novaSenha", rotulo: "Nova senha", obrigatorio: true, ajuda: AJUDA_SENHA_NOVA },
      { tipo: "TextInput", entrada: "senha", confirma: "novaSenha", nome: "novaConfirmacao", rotulo: "Confirme a senha", obrigatorio: true },
      { tipo: "TextCaption", texto: "Muitas tentativas. Tente novamente às {{bloqueadaAte}}.", visivelSe: "bloqueadaAte", regiaoViva: true },
    ],
    rodape: { rotulo: "Salvar nova senha", acao: { tipo: "complete", resposta: { acao: "senha" }, campos: ["senha", "novaSenha", "novaConfirmacao"] }, desabilitadoSe: "bloqueadaAte" },
  };

  const TERMOS = {
    id: "termos", titulo: "Termos",
    componentes: [
      { tipo: "TextHeading", texto: "Termos e privacidade" },
      { tipo: "TextBody", texto: "Não informe dados pessoais reais. Nome, e-mail, escolhas e pedidos ficam guardados só neste navegador." },
      { tipo: "TextBody", texto: "A senha não é guardada: fica só uma versão protegida dela. Quem usa este aparelho pode ver ou apagar os dados." },
      { tipo: "TextBody", texto: "Pagamentos e repasses não movimentam dinheiro." },
      { tipo: "TextBody", texto: "Mensagens, fotos, áudios, ponto de referência e localização precisa não são guardados. Você pode apagar tudo em Minha conta, em Excluir meus dados." },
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
          { tipo: "TextInput", entrada: "email", formato: "email", nome: "email", rotulo: "E-mail", obrigatorio: true, ajuda: "Para entrar de novo" },
          { tipo: "TextInput", entrada: "senha", nova: true, nome: "senha", rotulo: "Senha", obrigatorio: true, ajuda: AJUDA_SENHA_NOVA },
          { tipo: "TextInput", entrada: "senha", confirma: "senha", nome: "confirmacao", rotulo: "Confirme a senha", obrigatorio: true },
          { tipo: "Dropdown", nome: "regiao", rotulo: "Cidade", obrigatorio: true, opcoes: regioes, inicial: "regiao" },
          { tipo: "TextInput", entrada: "text", formato: "livre", maximo: 60, nome: "referencia", rotulo: "Ponto de referência", ajuda: "Opcional. Ex.: portão verde, casa 2" },
          { tipo: "TextCaption", texto: "Ao criar a conta, você recebe um código de recuperação. Ele aparece uma vez só." },
          { tipo: "OptIn", nome: "termos", rotulo: "Li e aceito os termos e a privacidade", obrigatorio: true },
          { tipo: "EmbeddedLink", rotulo: "Ler termos", destino: "termos" },
          { tipo: "OptIn", nome: "lembrar", rotulo: "Lembrar minhas preferências nos próximos pedidos" },
          { tipo: "OptIn", nome: "manterConectado", rotulo: "Manter conectado neste aparelho por 7 dias" },
        ],
        rodape: { rotulo: "Criar conta e enviar pedido", acao: { tipo: "complete", campos: ["nome", "email", "senha", "confirmacao", "regiao", "referencia", "termos", "lembrar", "manterConectado"] } },
      },
      TERMOS,
    ],
  };

  const acesso = {
    id: "acesso", titulo: "Acesso", exigeSessao: false,
    telas: [
      {
        id: "entrar", titulo: "Entrar",
        componentes: [
          { tipo: "TextBody", texto: "{{conta}}" },
          { tipo: "TextInput", entrada: "email", formato: "email", nome: "email", rotulo: "E-mail", obrigatorio: true, inicial: "email" },
          { tipo: "TextInput", entrada: "senha", nome: "senha", rotulo: "Senha", obrigatorio: true },
          { tipo: "OptIn", nome: "manterConectado", rotulo: "Manter conectado neste aparelho por 7 dias" },
          { tipo: "TextCaption", texto: "Muitas tentativas. Tente de novo às {{bloqueadaAte}}.", visivelSe: "bloqueadaAte", regiaoViva: true },
          { tipo: "EmbeddedLink", rotulo: "Esqueci a senha", destino: "recuperar" },
        ],
        rodape: { rotulo: "Entrar", acao: { tipo: "complete", resposta: { acao: "entrar" }, campos: ["email", "senha", "manterConectado"] }, desabilitadoSe: "bloqueadaAte" },
      },
      {
        id: "recuperar", titulo: "Esqueci a senha",
        componentes: [
          { tipo: "TextBody", texto: "Use o código de recuperação que apareceu quando você criou a conta. Nenhum e-mail é enviado neste teste." },
          { tipo: "TextInput", entrada: "email", formato: "email", nome: "email", rotulo: "E-mail", obrigatorio: true, inicial: "email" },
          { tipo: "TextInput", entrada: "text", formato: "livre", maximo: 14, nome: "codigo", rotulo: "Código", obrigatorio: true, ajuda: "Ex.: K7QP-2M9X-4R" },
          { tipo: "TextInput", entrada: "senha", nova: true, nome: "novaSenha", rotulo: "Nova senha", obrigatorio: true, ajuda: AJUDA_SENHA_NOVA },
          { tipo: "TextInput", entrada: "senha", confirma: "novaSenha", nome: "novaConfirmacao", rotulo: "Confirme a senha", obrigatorio: true },
        ],
        rodape: { rotulo: "Trocar senha e entrar", acao: { tipo: "complete", resposta: { acao: "recuperar" }, campos: ["email", "codigo", "novaSenha", "novaConfirmacao"] } },
      },
      {
        id: "sem_senha", titulo: "Conta de teste",
        componentes: [
          { tipo: "TextBody", texto: "Esta conta de teste ainda não tem senha, porque já vem pronta." },
          { tipo: "TextBody", texto: "Para continuar, use Restaurar acesso em Controles. Lá também dá para trocar de perfil." },
        ],
        rodape: null,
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
    componentes: [{ tipo: "TextBody", texto: "Seus pedidos e seu histórico continuam guardados. Na próxima ação da conta, eu peço seu e-mail e sua senha." }],
    rodape: { rotulo: "Encerrar sessão", acao: { tipo: "complete", resposta: { acao: "encerrar" } } },
  };

  const contaCliente = {
    id: "conta_cliente", titulo: "Minha conta", exigeSessao: true, dadosDaConta: true,
    telas: [
      {
        id: "inicio", titulo: "Minha conta",
        componentes: [
          { tipo: "TextCaption", texto: "{{nome}}" },
          {
            tipo: "NavigationList", nome: "menu",
            itens: [
              { id: "pedidos", titulo: "Pedidos em andamento", destino: "pedidos" },
              { id: "historico", titulo: "Histórico", destino: "historico" },
              { id: "dados", titulo: "Meus dados", destino: "dados" },
              { id: "preferencias", titulo: "Preferências", destino: "preferencias" },
              { id: "senha", titulo: "Alterar senha", destino: "senha", visivelSe: "senhaPropria" },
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
        rodape: { rotulo: "Enviar ao chat", acao: { tipo: "complete", resposta: { acao: "texto" }, campos: ["texto"], dados: ["vinculoPedido"] } },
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
          { tipo: "TextBody", texto: "E-mail de acesso: {{dados.email}}" },
          { tipo: "TextInput", entrada: "text", formato: "nome", nome: "nome", rotulo: "Nome", obrigatorio: true, inicial: "dados.nome", ajuda: "Como o profissional vai te chamar" },
          { tipo: "Dropdown", nome: "regiao", rotulo: "Cidade", obrigatorio: true, opcoes: regioes, inicial: "dados.regiao" },
          { tipo: "TextInput", entrada: "text", formato: "livre", maximo: 60, nome: "referencia", rotulo: "Ponto de referência", ajuda: "Opcional", inicial: "dados.referencia" },
          { tipo: "TextCaption", texto: "{{dados.aviso}}" },
        ],
        rodape: { rotulo: "Salvar", acao: { tipo: "complete", resposta: { acao: "dados" }, campos: ["nome", "regiao", "referencia"] } },
      },
      {
        id: "preferencias", titulo: "Preferências",
        componentes: [
          { tipo: "RadioButtonsGroup", nome: "periodo", rotulo: "Período preferido", obrigatorio: true, opcoes: [...PERIODOS, { id: "", titulo: "Sem preferência" }], inicial: "preferencias.periodo" },
          { tipo: "RadioButtonsGroup", nome: "lembrar", rotulo: "Lembrar minhas preferências", obrigatorio: true, opcoes: [{ id: "sim", titulo: "Sim" }, { id: "nao", titulo: "Não" }], inicial: "preferencias.lembrarTexto" },
        ],
        rodape: { rotulo: "Salvar", acao: { tipo: "complete", resposta: { acao: "preferencias" }, campos: ["periodo", "lembrar"] } },
      },
      senhaConta,
      encerrarTela,
      excluirTela("Isso cancela seus pedidos em andamento (avisando os profissionais) e apaga sua conta, suas preferências e seu histórico desta demonstração. Nos registros dos profissionais, seu nome vira cliente removido."),
    ],
  };

  const cadastroProfissional = {
    id: "cadastro_profissional", titulo: "Cadastro", exigeSessao: false,
    telas: [
      {
        id: "dados", titulo: "Seus dados", validarEmailCadastro: true,
        componentes: [
          { tipo: "TextBody", texto: "WhatsApp: {{whatsapp}}", visivelSe: "whatsapp" },
          { tipo: "TextBody", texto: "Use dados inventados. Nome, e-mail e senha são obrigatórios." },
          { tipo: "TextInput", entrada: "text", formato: "nome", nome: "nome", rotulo: "Nome", obrigatorio: true, inicial: "nome", ajuda: "Como os clientes vão te chamar" },
          { tipo: "TextInput", entrada: "email", formato: "email", nome: "email", rotulo: "E-mail", obrigatorio: true, ajuda: "Para entrar de novo" },
          { tipo: "TextInput", entrada: "senha", nova: true, nome: "senha", rotulo: "Senha", obrigatorio: true, ajuda: AJUDA_SENHA_NOVA },
          { tipo: "TextInput", entrada: "senha", confirma: "senha", nome: "confirmacao", rotulo: "Confirme a senha", obrigatorio: true },
          { tipo: "OptIn", nome: "manterConectado", rotulo: "Manter conectado neste aparelho por 7 dias" },
        ],
        rodape: { rotulo: "Continuar", acao: { tipo: "navigate", tela: "servicos" } },
      },
      {
        id: "servicos", titulo: "O que você faz",
        componentes: [
          { tipo: "TextBody", texto: "Marque pelo menos uma área. As especialidades são opcionais." },
          { tipo: "CheckboxGroup", nome: "areas", inicial: "areas", rotulo: "Áreas", obrigatorio: true, opcoes: areas },
          { tipo: "ChipsSelector", nome: "especialidades", rotulo: "Especialidades", fonte: "especialidadesDasAreas" },
        ],
        rodape: { rotulo: "Continuar", acao: { tipo: "navigate", tela: "onde" } },
      },
      {
        id: "onde", titulo: "Onde e quando",
        componentes: [
          { tipo: "TextBody", texto: "Escolha uma região e marque as cidades. Se mudar de região, selecione as cidades de novo." },
          { tipo: "Dropdown", nome: "recorte", inicial: "recorte", rotulo: "Região", obrigatorio: true, opcoes: recortes },
          { tipo: "CheckboxGroup", nome: "regioes", inicial: "regioes", rotulo: "Cidades que atende", obrigatorio: true, fonte: "cidadesDoRecorte", vazio: "Escolha a região acima." },
          { tipo: "TextBody", texto: "Marque os dias e períodos em que costuma atender. Você pode ajustar sua agenda depois." },
          { tipo: "CheckboxGroup", nome: "dias", inicial: "dias", rotulo: "Dias", obrigatorio: true, opcoes: DIAS },
          { tipo: "CheckboxGroup", nome: "periodos", inicial: "periodos", rotulo: "Períodos", obrigatorio: true, opcoes: PERIODOS },
        ],
        rodape: { rotulo: "Continuar", acao: { tipo: "navigate", tela: "valor" } },
      },
      {
        id: "valor", titulo: "Valor e termos",
        componentes: [
          { tipo: "TextInput", entrada: "number", nome: "valorBase", rotulo: "Valor base (R$)", obrigatorio: true, minimo: 80, maximo: 400, ajuda: "Informe de 80 a 400. O cliente vê uma estimativa da mão de obra." },
          { tipo: "TextBody", texto: "Comissão de 15% em atendimentos só com mão de obra aprovada. A política para materiais e outros valores está em estudo." },
          { tipo: "TextBody", texto: "A equipe da ZeTech analisa os dados antes de habilitar pedidos. Guarde o código de recuperação que aparece após o envio." },
          { tipo: "OptIn", nome: "termos", rotulo: "Aceito a comissão de 15% e os termos", obrigatorio: true },
          { tipo: "EmbeddedLink", rotulo: "Ler termos", destino: "termos" },
        ],
        rodape: { rotulo: "Enviar cadastro", acao: { tipo: "complete", campos: ["nome", "email", "senha", "confirmacao", "manterConectado", "areas", "especialidades", "recorte", "regioes", "dias", "periodos", "valorBase", "termos"] } },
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
          { tipo: "TextCaption", texto: "{{perfil.nome}}" },
          {
            tipo: "NavigationList", nome: "menu",
            itens: [
              { id: "pedidos", titulo: "Pedidos", destino: "pedidos" },
              { id: "agenda", titulo: "Minha agenda", destino: "agenda" },
              { id: "ganhos", titulo: "Ganhos", destino: "ganhos" },
              { id: "perfil", titulo: "Perfil", destino: "perfil" },
              { id: "plano", titulo: "Plano Pro", destino: "plano" },
              { id: "senha", titulo: "Alterar senha", destino: "senha", visivelSe: "senhaPropria" },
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
          { tipo: "CheckboxGroup", nome: "dias", rotulo: "Dias", obrigatorio: true, opcoes: [...DIAS, { id: "0", titulo: "Domingo" }], inicial: "agenda.diasTexto" },
          { tipo: "CheckboxGroup", nome: "periodos", rotulo: "Períodos", obrigatorio: true, opcoes: PERIODOS, inicial: "agenda.periodos" },
          { tipo: "TextBody", texto: "Datas especiais seguem os dias e períodos da agenda. Informe um valor apenas se escolher acréscimo fixo." },
          ...Object.entries(DATAS_ESPECIAIS).flatMap(([classe, nome]) => [
            { tipo: "Dropdown", nome: classe, rotulo: nome, opcoes: MODOS_ESPECIAIS, inicial: `agenda.${classe}` },
            { tipo: "TextInput", entrada: "text", formato: "moeda", nome: `${classe}Valor`, rotulo: `${nome} (R$)`, inicial: `agenda.${classe}Valor` },
          ]),
        ],
        rodape: { rotulo: "Revisar", acao: { tipo: "data_exchange", nome: "previa_agenda", campos: CAMPOS_AGENDA, tela: "agenda_confirmar" } },
      },
      {
        id: "agenda_confirmar", titulo: "Confira a mudança",
        componentes: [{ tipo: "TextBody", fonte: "previa" }],
        rodape: { rotulo: "Salvar agenda", acao: { tipo: "complete", resposta: { acao: "agenda" }, campos: CAMPOS_AGENDA } },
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
          { tipo: "TextBody", texto: "{{perfil.situacaoTexto}}" },
          { tipo: "CheckboxGroup", nome: "regioes", rotulo: "Cidades que atende", obrigatorio: true, fonte: "cidadesDoRecorte", inicial: "perfil.regioes", visivelSe: "perfil.editavel" },
          { tipo: "TextInput", entrada: "number", nome: "valorBase", rotulo: "Valor base (R$)", obrigatorio: true, minimo: 80, maximo: 400, ajuda: "Mão de obra, de 80 a 400. Aparece aos clientes como estimativa", inicial: "perfil.valorBase", visivelSe: "perfil.editavel" },
          { tipo: "TextBody", texto: "Nesta demonstração, o perfil dos profissionais de exemplo é fixo.", ocultoSe: "perfil.editavel" },
        ],
        rodape: { rotulo: "Salvar", acao: { tipo: "complete", resposta: { acao: "perfil" }, campos: ["regioes", "valorBase"] }, desabilitadoSe: "perfil.naoEditavel" },
      },
      senhaConta,
      {
        id: "plano", titulo: "Plano Pro",
        componentes: [
          { tipo: "TextBody", texto: "{{planoResumo}}" },
          { tipo: "TextBody", texto: "R$ 39,90 por mês, com renovação manual. Inclui agenda em lote, perfil ampliado e indicadores mensais. Você pode consultar as opções na conversa." },
        ],
        rodape: { rotulo: "Gerenciar plano", acao: { tipo: "complete", resposta: { acao: "texto", texto: "Meu Plano Pro" } } },
      },
      encerrarTela,
      excluirTela("Isso cancela seus pedidos em andamento (avisando os clientes) e apaga sua conta desta demonstração. Nos registros dos clientes, seu nome vira profissional removido."),
    ],
  };

  const contestacaoValor = {
    id: "contestacao_valor", titulo: "Conferir valor", exigeSessao: true, telas: [{
      id: "motivo", titulo: "Motivo da contestação",
      componentes: [
        { tipo: "TextBody", texto: "{{resumo}}" },
        { tipo: "Dropdown", nome: "motivo", rotulo: "Motivo", obrigatorio: true, fonte: "motivos" },
        { tipo: "TextInput", entrada: "text", formato: "livre", nome: "descricao", rotulo: "Detalhes (opcional)", maximo: 120, ocultoSe: "reabertura" },
        { tipo: "TextCaption", texto: "Os detalhes ficam nesta aba. Evite informar dados pessoais.", ocultoSe: "reabertura" },
      ],
      rodape: { rotulo: "Registrar", acao: { tipo: "complete", campos: ["motivo", "descricao"] } },
    }, {
      // Depois de confirmada a realização, a composição fora do acordo é regularizada
      // com a mesma conclusão da contestação; muda só a apresentação ao cliente.
      id: "revisao", titulo: "Solicitar revisão do valor",
      componentes: [
        { tipo: "TextBody", texto: "{{resumo}}" },
        { tipo: "TextBody", texto: "{{destino}}" },
        { tipo: "Dropdown", nome: "motivo", rotulo: "Motivo da revisão", obrigatorio: true, fonte: "motivos" },
        { tipo: "TextInput", entrada: "text", formato: "livre", nome: "descricao", rotulo: "Detalhes (opcional)", maximo: 120 },
        { tipo: "TextCaption", texto: "Nada é enviado antes de Enviar solicitação. Os detalhes ficam nesta aba. Evite informar dados pessoais." },
      ],
      rodape: { rotulo: "Enviar solicitação", acao: { tipo: "complete", campos: ["motivo", "descricao"] } },
    }],
  };

  const camposValor = [["maoDeObra", "Mão de obra (R$)"], ["deslocamento", "Deslocamento (R$)"], ["adicionais", "Adicionais (R$)"], ["materiais", "Materiais (R$)"], ["desconto", "Desconto (R$)"]];
  const camposRevisao = [...camposValor.map(([nome]) => nome), "justificativa"];
  const revisaoValor = {
    id: "revisao_valor", titulo: "Revisar composição", exigeSessao: true, telas: [{
      id: "editar", titulo: "Revisar composição",
      componentes: [
        { tipo: "TextBody", texto: "{{resumo}}" },
        { tipo: "TextBody", texto: "Os valores apresentados serão mantidos. Escolha a justificativa que o cliente vai conferir.", visivelSe: "manter" },
        ...camposValor.map(([nome, rotulo]) => ({ tipo: "TextInput", entrada: "text", formato: "moeda", nome, inicial: nome, rotulo, obrigatorio: true, ocultoSe: "manter" })),
        { tipo: "Dropdown", nome: "justificativa", rotulo: "Justificativa", obrigatorio: true, fonte: "justificativas" },
        { tipo: "TextCaption", texto: "Você confere a revisão antes do envio. O cliente só a recebe depois de Enviar revisão." },
      ],
      rodape: { rotulo: "Conferir revisão", acao: { tipo: "data_exchange", nome: "previa_revisao", tela: "conferir", campos: camposRevisao } },
    }, {
      id: "conferir", titulo: "Confira antes de enviar",
      componentes: [{ tipo: "TextBody", fonte: "previa" }],
      rodape: { rotulo: "Enviar revisão", acao: { tipo: "complete", campos: camposRevisao } },
    }],
  };

  const lista = Object.freeze([cadastroCliente, acesso, contaCliente, cadastroProfissional, contaProfissional, contestacaoValor, revisaoValor]);

  const definicoesFlows = Object.freeze({
    lista,
    porId: (id) => lista.find((item) => item.id === id) || null,
    DIAS, PERIODOS,
  });
  SeuZe.definicoesFlows = definicoesFlows;
  if (typeof module === "object" && module.exports) module.exports = definicoesFlows;
})(globalThis);
