"use strict";

/*
 * Catálogo da simulação: categorias, problemas, léxico por conceito (objetos,
 * sintomas, ações e lugares), frases-modelo de resumo, perguntas de contexto,
 * perguntas sugeridas ao profissional, serviços não atendidos, gatilhos de
 * emergência e municípios reais dos recortes de avaliação (V5). Todos os termos estão normalizados
 * (minúsculas, sem acento), como o texto que sai de nlu.normalizar().
 *
 * O léxico guarda palavras e expressões curtas por conceito, nunca frases
 * inteiras de clientes: a interpretação combina objeto, sintoma e ação.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  const municipios = SeuZe.municipios || (typeof require === "function" ? require("./municipios.js") : undefined);

  const categorias = Object.freeze({
    hidraulica: Object.freeze({
      id: "hidraulica", nome: "Hidráulica", minuscula: "hidráulica", profissional: "encanador", plural: "encanadores",
      profissoes: ["encanador", "encanadora", "encanadores", "hidraulica", "hidraulico", "bombeiro hidraulico"],
    }),
    eletricidade: Object.freeze({
      id: "eletricidade", nome: "Eletricidade", minuscula: "eletricidade", profissional: "eletricista", plural: "eletricistas",
      profissoes: ["eletricista", "eletricistas", "eletricidade", "eletrica", "eletrico", "fiacao", "curto circuito"],
    }),
    reparos: Object.freeze({
      id: "reparos", nome: "Pequenos reparos", minuscula: "pequenos reparos", profissional: "profissional de reparos", plural: "profissionais de reparos",
      profissoes: ["pequenos reparos", "pequeno reparo", "faz tudo", "marido de aluguel", "montador", "montadora", "montador de moveis", "marceneiro", "reparos"],
    }),
  });
  const ordemCategorias = Object.freeze(["hidraulica", "eletricidade", "reparos"]);

  const tipos = Object.freeze({
    reparo: "reparo",
    instalacao: "instalação",
    troca: "troca",
    diagnostico: "avaliação",
  });

  /*
   * Problemas. resumo usa {lugar} ("da cozinha"); pergunta é a sugestão ao
   * profissional ("Pode ser bom confirmar: ..."); contexto aponta a pergunta
   * de contexto da seção 5.6 (ou null).
   */
  function problema(id, categoria, dados) {
    return Object.freeze({
      id, categoria, titulo: dados.titulo, descricao: dados.descricao, tipo: dados.tipo, especialidade: dados.especialidade,
      resumo: dados.resumo, pergunta: dados.pergunta, contexto: dados.contexto || null, generico: Boolean(dados.generico),
      exemploLinha: dados.exemploLinha || null,
    });
  }

  const problemas = Object.freeze([
    problema("torneira", "hidraulica", { titulo: "Torneira pingando", descricao: "Torneira com gota, vazando ou com a rosca gasta", tipo: "reparo", especialidade: "torneiras",
      resumo: "Torneira{lugar} pingando", pergunta: "tipo de torneira (parede ou bancada)" }),
    problema("vazamento", "hidraulica", { titulo: "Cano vazando", descricao: "Cano, conexão ou sifão com vazamento", tipo: "reparo", especialidade: "vazamentos",
      resumo: "Vazamento em cano ou sifão{lugar}", pergunta: "se o cano é aparente ou fica dentro da parede", contexto: "vazao" }),
    problema("descarga", "hidraulica", { titulo: "Descarga com defeito", descricao: "Caixa acoplada ou válvula que não para de correr", tipo: "reparo", especialidade: "descargas",
      resumo: "Descarga com defeito{lugar}", pergunta: "modelo da descarga (caixa acoplada ou válvula na parede)" }),
    problema("entupimento", "hidraulica", { titulo: "Pia ou ralo entupido", descricao: "Água demorando para descer, ou ralo com cheiro", tipo: "reparo", especialidade: "entupimentos",
      resumo: "Pia ou ralo entupido{lugar}", pergunta: "se a água volta por outro ralo da casa" }),
    problema("registro", "hidraulica", { titulo: "Registro com defeito", descricao: "Registro duro, pingando ou que não fecha", tipo: "reparo", especialidade: "registros",
      resumo: "Registro com defeito{lugar}", pergunta: "se o registro é de gaveta ou de pressão", contexto: "vazao" }),
    problema("chuveiro_vazando", "hidraulica", { titulo: "Chuveiro vazando", descricao: "Chuveiro pingando ou vazando na conexão", tipo: "reparo", especialidade: "chuveiros",
      resumo: "Chuveiro vazando{lugar}", pergunta: "se o vazamento é no cano ou no próprio chuveiro" }),
    problema("tomada", "eletricidade", { titulo: "Tomada sem energia", descricao: "Tomada solta, sem energia ou esquentando", tipo: "reparo", especialidade: "tomadas",
      resumo: "Tomada{lugar} com defeito", pergunta: "se é uma tomada só ou várias no mesmo cômodo", contexto: "alcance" }),
    problema("interruptor", "eletricidade", { titulo: "Troca de interruptor", descricao: "Interruptor quebrado ou que não acende a luz", tipo: "reparo", especialidade: "interruptores",
      resumo: "Interruptor{lugar} com defeito", pergunta: "se o interruptor é simples ou comanda a luz de dois pontos", contexto: "alcance" }),
    problema("luminaria", "eletricidade", { titulo: "Instalar luminária", descricao: "Luminária, lustre, plafon ou lâmpada", tipo: "instalacao", especialidade: "iluminacao",
      resumo: "Luminária ou lâmpada{lugar}", pergunta: "altura do teto e se a peça já está comprada" }),
    problema("chuveiro_eletrico", "eletricidade", { titulo: "Chuveiro não esquenta", descricao: "Resistência queimada ou chuveiro sem aquecer", tipo: "reparo", especialidade: "chuveiros",
      resumo: "Chuveiro elétrico{lugar} sem esquentar", pergunta: "potência do chuveiro e se a resistência já foi trocada antes" }),
    problema("disjuntor", "eletricidade", { titulo: "Disjuntor caindo", descricao: "Disjuntor desarmando ou falta de energia", tipo: "reparo", especialidade: "quadros",
      resumo: "Disjuntor desarmando ou falta de energia{lugar}", pergunta: "se o disjuntor cai com algum aparelho específico ligado", contexto: "alcance" }),
    problema("ventilador", "eletricidade", { titulo: "Ventilador de teto", descricao: "Instalação ou conserto de ventilador de teto", tipo: "instalacao", especialidade: "ventiladores",
      resumo: "Ventilador de teto{lugar}", pergunta: "se já existe ponto de energia no teto" }),
    problema("prateleira", "reparos", { titulo: "Instalar prateleira", descricao: "Prateleira, nicho ou suporte na parede", tipo: "instalacao", especialidade: "fixacao",
      resumo: "Prateleira ou nicho{lugar}", pergunta: "material da parede (alvenaria ou drywall) e o peso que vai apoiar" }),
    problema("porta", "reparos", { titulo: "Porta arrastando", descricao: "Porta raspando no chão, dobradiça solta ou rangendo", tipo: "reparo", especialidade: "portas",
      resumo: "Porta{lugar} arrastando ou com dobradiça solta", pergunta: "se a porta é de madeira maciça ou oca" }),
    problema("fechadura", "reparos", { titulo: "Trocar fechadura", descricao: "Fechadura emperrada, quebrada ou maçaneta solta", tipo: "reparo", especialidade: "fechaduras",
      resumo: "Fechadura{lugar} com defeito", pergunta: "se a fechadura nova já está comprada" }),
    problema("cortina", "reparos", { titulo: "Instalar cortina", descricao: "Varão, trilho ou persiana", tipo: "instalacao", especialidade: "fixacao",
      resumo: "Cortina ou persiana{lugar}", pergunta: "largura da janela e se o varão já está comprado" }),
    problema("tv", "reparos", { titulo: "Suporte de TV", descricao: "Fixar a TV na parede com suporte", tipo: "instalacao", especialidade: "fixacao",
      resumo: "Suporte de TV{lugar}", pergunta: "tamanho da TV e material da parede" }),
    problema("movel", "reparos", { titulo: "Montar ou ajustar móvel", descricao: "Montagem de móvel, gaveta ou armário desalinhado", tipo: "reparo", especialidade: "moveis",
      resumo: "Montagem ou ajuste de móvel{lugar}", pergunta: "se o móvel é novo (montagem) ou já está montado" }),
    problema("quadro", "reparos", { titulo: "Pendurar quadro", descricao: "Quadro, espelho ou relógio na parede", tipo: "instalacao", especialidade: "fixacao",
      resumo: "Quadro ou espelho para pendurar{lugar}", pergunta: "tamanho e peso da peça" }),
    problema("varal", "reparos", { titulo: "Instalar varal", descricao: "Varal de teto ou de parede", tipo: "instalacao", especialidade: "fixacao",
      resumo: "Varal{lugar}", pergunta: "se o varal é de teto ou de parede" }),
    problema("hidraulica_geral", "hidraulica", { titulo: "Outro serviço de hidráulica", descricao: "Detalhes com o cliente", tipo: "reparo", especialidade: null, generico: true,
      resumo: "Serviço de hidráulica{lugar}", pergunta: "o que exatamente precisa ser feito" }),
    problema("eletricidade_geral", "eletricidade", { titulo: "Outro serviço elétrico", descricao: "Detalhes com o cliente", tipo: "reparo", especialidade: null, generico: true,
      resumo: "Serviço de eletricidade{lugar}", pergunta: "o que exatamente precisa ser feito" }),
    problema("reparos_geral", "reparos", { titulo: "Outro pequeno reparo", descricao: "Detalhes com o cliente", tipo: "reparo", especialidade: null, generico: true,
      resumo: "Pequeno reparo{lugar}", pergunta: "o que exatamente precisa ser feito" }),
  ]);

  const genericoDaCategoria = Object.freeze({ hidraulica: "hidraulica_geral", eletricidade: "eletricidade_geral", reparos: "reparos_geral" });

  /*
   * Léxico por conceito. A ordem de "objetos" é a de especificidade: quando
   * dois objetos aparecem no mesmo trecho ("torneira da pia"), vence o primeiro.
   */
  const objetos = Object.freeze([
    ["fechadura", ["fechadura", "fechaduras", "macaneta", "macanetas", "trinco", "tranca", "cadeado", "chave", "chaves", "miolo"]],
    ["torneira", ["torneira", "torneiras", "bica", "misturador", "arejador"]],
    ["descarga", ["descarga", "descargas", "caixa acoplada", "valvula de descarga", "boia"]],
    ["registro", ["registro", "registros"]],
    ["resistencia", ["resistencia", "resistencias"]],
    ["chuveiro", ["chuveiro", "chuveiros", "ducha", "duchas"]],
    ["tomada", ["tomada", "tomadas", "plugue", "benjamim"]],
    ["interruptor", ["interruptor", "interruptores"]],
    ["luminaria", ["luminaria", "luminarias", "lustre", "lustres", "plafon", "plafons", "spot", "spots", "arandela"]],
    ["ventilador", ["ventilador de teto", "ventilador", "ventiladores"]],
    ["tv", ["suporte de tv", "tv", "televisao", "televisor"]],
    ["prateleira", ["prateleira", "prateleiras", "nicho", "nichos"]],
    ["cortina", ["cortina", "cortinas", "varao", "persiana", "persianas", "blackout"]],
    ["varal", ["varal", "varais"]],
    ["disjuntor", ["chave geral", "quadro de luz", "quadro de energia", "quadro eletrico", "quadro de forca", "quadro de disjuntores", "disjuntor", "disjuntores", "padrao de energia"]],
    ["movel", ["guarda roupa", "guarda roupas", "criado mudo", "movel", "moveis", "armario", "armarios", "gaveta", "gavetas", "estante", "rack", "comoda", "beliche", "escrivaninha", "cama"]],
    ["porta", ["porta", "portas", "dobradica", "dobradicas", "batente"]],
    ["quadro", ["relogio de parede", "quadro", "quadros", "espelho", "espelhos"]],
    ["vaso", ["vaso sanitario", "vaso", "privada", "bacia", "sanitario"]],
    ["ralo", ["ralo", "ralos", "esgoto", "grelha"]],
    ["cano", ["cano", "canos", "encanamento", "tubulacao", "conexao", "sifao", "flexivel"]],
    ["pia", ["pia", "pias", "tanque", "cuba", "lavatorio"]],
    ["lampada", ["lampada", "lampadas"]],
    ["luz", ["luz", "luzes", "iluminacao"]],
    ["energia", ["energia", "forca"]],
    ["suporte", ["suporte", "suportes"]],
    ["trilho", ["trilho", "trilhos"]],
    ["banho", ["banho", "banhos"]],
    ["parede", ["parede", "paredes"]],
  ].map(([id, termos]) => Object.freeze({ id, termos: Object.freeze(termos) })));

  // Sintomas: termos exatos e alguns padrões curtos (sem frases de clientes).
  const sintomas = Object.freeze({
    pingar: Object.freeze({ termos: ["pinga", "pingando", "pingar", "pingou", "pingam", "gota", "gotas", "gotejando", "goteja", "gotejar"], padroes: [] }),
    vazar: Object.freeze({ termos: ["vaza", "vazando", "vazamento", "vazou", "vazar", "escorrendo", "escorre", "umidade", "infiltracao", "mancha", "molhado", "molhada", "estourou", "estourado", "goteira", "jorrando", "alagando"], padroes: [/\bsaindo agua\b/] }),
    entupir: Object.freeze({ termos: ["entupido", "entupida", "entupiu", "entupimento", "entupindo", "desentupir", "transbordando", "transbordou"], padroes: [/\bdemora\w*\b.*\bdescer\b/, /\bnao (desce|escoa)\b/, /\bvolta agua\b/] }),
    cheiro: Object.freeze({ termos: ["mau cheiro", "fedendo", "fedor", "fedido"], padroes: [/\bcheir\w* (ruim|mal|de esgoto|forte|podre)\b/] }),
    correr: Object.freeze({ termos: ["correndo", "nao para", "barulho de agua", "nao puxa", "nao enche", "fraca"], padroes: [/\bnao para de (correr|encher|escorrer)\b/] }),
    frio: Object.freeze({ termos: ["nao esquenta", "nao esquentando", "nao aquece", "agua fria", "gelada", "gelado", "frio", "fria", "morno", "morna", "esquenta pouco"], padroes: [/\bnao (esta )?esquent\w*\b/] }),
    queimar: Object.freeze({ termos: ["queimou", "queimado", "queimada", "pifou", "pifado", "pifada"], padroes: [] }),
    desarmar: Object.freeze({ termos: ["desarma", "desarmando", "desarmou", "desarmar", "cai", "caindo", "caiu", "apaga", "apagou", "apagando", "desliga sozinho"], padroes: [] }),
    sem_energia: Object.freeze({ termos: ["sem energia", "sem luz", "sem forca", "nao funciona", "parou", "nao liga", "nao ligou", "morta"], padroes: [/\bparou de funcionar\b/] }),
    nao_acende: Object.freeze({ termos: ["nao acende", "nao acendeu", "nao faz nada", "pisca", "piscando"], padroes: [] }),
    esquentar: Object.freeze({ termos: ["esquentando", "derretendo", "derreteu", "preta", "escura"], padroes: [] }),
    solto: Object.freeze({ termos: ["solto", "solta", "soltou", "soltando", "bamba", "bambo", "frouxo", "frouxa", "pendurado", "pendurada", "torto", "torta"], padroes: [] }),
    emperrar: Object.freeze({ termos: ["emperrou", "emperrada", "emperrado", "emperrando", "nao fecha", "nao abre", "nao tranca", "raspando", "arrastando", "rangendo", "agarrando", "travando", "travou", "gira em falso"], padroes: [/\bpega no (piso|chao)\b/, /\bsaiu do trilho\b/] }),
    defeito: Object.freeze({ termos: ["quebrou", "quebrado", "quebrada", "estragou", "estragado", "estragada", "defeito", "problema", "ruim", "estranho", "estranha", "esquisito", "errada", "errado"], padroes: [] }),
    balancar: Object.freeze({ termos: ["balanca", "balancando", "tremendo", "barulho"], padroes: [] }),
    fechado: Object.freeze({ termos: [], padroes: [/\bmesmo fechad[oa]\b/, /\bfechad[oa] e (ainda )?(sai|pinga|vaza)\b/] }),
  });

  const acoes = Object.freeze({
    instalar: Object.freeze(["instalar", "instala", "instalam", "instalacao", "colocar", "coloca", "montar", "monta", "montagem", "fixar", "fixa", "pendurar", "pendura", "furar"]),
    trocar: Object.freeze(["trocar", "troca", "substituir", "substitui", "troco"]),
    consertar: Object.freeze(["consertar", "conserto", "conserta", "arrumar", "arruma", "reparar", "reparo", "ajustar", "regular"]),
  });

  const lugares = Object.freeze({
    cozinha: Object.freeze({ termos: ["cozinha"], texto: "da cozinha" }),
    banheiro: Object.freeze({ termos: ["banheiro", "lavabo", "box"], texto: "do banheiro" }),
    sala: Object.freeze({ termos: ["sala"], texto: "da sala" }),
    quarto: Object.freeze({ termos: ["quarto"], texto: "do quarto" }),
    area: Object.freeze({ termos: ["area de servico", "lavanderia"], texto: "da área de serviço" }),
    corredor: Object.freeze({ termos: ["corredor"], texto: "do corredor" }),
    varanda: Object.freeze({ termos: ["varanda", "sacada"], texto: "da varanda" }),
    quintal: Object.freeze({ termos: ["quintal", "garagem"], texto: "do quintal" }),
  });

  // Quando o cliente cita só o cômodo, estas são as dúvidas mais prováveis.
  const duvidasPorLugar = Object.freeze({
    banheiro: Object.freeze(["descarga", "entupimento", "chuveiro_eletrico"]),
    cozinha: Object.freeze(["torneira", "entupimento", "tomada"]),
    area: Object.freeze(["torneira", "entupimento", "tomada"]),
  });

  // Rótulos usados nas linhas de opções e nos detalhes do profissional.
  const especialidades = Object.freeze({
    torneiras: "torneiras e sifões",
    vazamentos: "vazamentos",
    descargas: "descargas",
    entupimentos: "desentupimento",
    registros: "registros",
    chuveiros: "chuveiros",
    tomadas: "tomadas",
    interruptores: "interruptores",
    iluminacao: "luminárias e lustres",
    quadros: "disjuntores e quadro de luz",
    ventiladores: "ventiladores de teto",
    fixacao: "prateleiras, cortinas e suportes",
    portas: "portas e dobradiças",
    fechaduras: "fechaduras",
    moveis: "montagem de móveis",
  });

  // Linhas da lista "Ver serviços" (no máximo 10 linhas no total).
  const servicosComuns = Object.freeze({
    hidraulica: Object.freeze(["torneira", "vazamento", "descarga"]),
    eletricidade: Object.freeze(["tomada", "luminaria", "chuveiro_eletrico"]),
    reparos: Object.freeze(["prateleira", "porta", "fechadura"]),
  });

  /*
   * Perguntas de contexto (seção 5.6). Só existem quando a resposta muda a
   * urgência; a resposta vira um código em pedido.detalhes.
   */
  const contexto = Object.freeze({
    vazao: Object.freeze({
      pergunta: "Está escorrendo sem parar ou só pingando?",
      respostas: Object.freeze([
        Object.freeze({ id: "sem_parar", titulo: "Sem parar", sinal: true }),
        Object.freeze({ id: "pingando", titulo: "Só pingando" }),
      ]),
    }),
    umidade: Object.freeze({
      pergunta: "A mancha está molhada ou só manchada?",
      respostas: Object.freeze([
        Object.freeze({ id: "mancha_molhada", titulo: "Está molhada" }),
        Object.freeze({ id: "mancha_seca", titulo: "Só manchada" }),
      ]),
    }),
    alcance: Object.freeze({
      pergunta: "É só nesse ponto ou na casa toda?",
      respostas: Object.freeze([
        Object.freeze({ id: "um_ponto", titulo: "Só nesse ponto" }),
        Object.freeze({ id: "casa_toda", titulo: "Casa toda", sinal: true }),
      ]),
    }),
  });

  // Perguntas de escolha quando a descrição pode ser mais de um problema.
  const escolhas = Object.freeze({
    "chuveiro_eletrico|chuveiro_vazando": Object.freeze({ pergunta: "A água sai fria ou o chuveiro está vazando?", pista: "No chuveiro, a água sai fria ou está vazando?", rotulos: Object.freeze({ chuveiro_eletrico: "Sai fria", chuveiro_vazando: "Está vazando" }) }),
    "chuveiro_vazando|registro": Object.freeze({ pergunta: "A água vem pelo chuveiro ou o registro não fecha direito?", rotulos: Object.freeze({ chuveiro_vazando: "Pelo chuveiro", registro: "Registro não fecha" }) }),
    "entupimento|torneira|vazamento": Object.freeze({ pergunta: "É a torneira pingando, a pia entupida ou o cano embaixo dela?", rotulos: Object.freeze({ torneira: "Torneira", entupimento: "Pia entupida", vazamento: "Cano embaixo" }) }),
    "interruptor|luminaria": Object.freeze({ pergunta: "É a lâmpada ou luminária, ou o interruptor que não funciona?", rotulos: Object.freeze({ luminaria: "Lâmpada", interruptor: "Interruptor" }) }),
    "disjuntor|interruptor|luminaria": Object.freeze({ pergunta: "É a lâmpada, o interruptor ou falta luz na casa?", rotulos: Object.freeze({ luminaria: "Lâmpada", interruptor: "Interruptor", disjuntor: "Falta luz" }) }),
    "descarga|entupimento": Object.freeze({ pergunta: "A descarga não funciona direito ou o vaso está entupido?", rotulos: Object.freeze({ descarga: "Descarga", entupimento: "Vaso entupido" }) }),
    "disjuntor|quadro": Object.freeze({ pergunta: "Foi um quadro de parede ou o quadro de luz?", rotulos: Object.freeze({ quadro: "Quadro de parede", disjuntor: "Quadro de luz" }) }),
    "movel|porta": Object.freeze({ pergunta: "É a porta da casa ou a porta de um móvel?", rotulos: Object.freeze({ porta: "Porta da casa", movel: "Porta de móvel" }) }),
    "prateleira|quadro|tv": Object.freeze({ pergunta: "É uma prateleira, um quadro ou um suporte de TV?", rotulos: Object.freeze({ prateleira: "Prateleira", quadro: "Quadro", tv: "Suporte de TV" }) }),
    "disjuntor|tomada": Object.freeze({ pergunta: "É uma tomada ou falta luz em algum lugar?", rotulos: Object.freeze({ tomada: "Tomada", disjuntor: "Falta luz" }) }),
    "torneira|vazamento": Object.freeze({ pergunta: "É uma torneira ou um cano pingando?", rotulos: Object.freeze({ torneira: "Torneira", vazamento: "Cano" }) }),
    "chuveiro_eletrico|descarga|entupimento": Object.freeze({ pergunta: "É a descarga, um ralo entupido ou o chuveiro?", rotulos: Object.freeze({ descarga: "Descarga", entupimento: "Ralo entupido", chuveiro_eletrico: "Chuveiro" }) }),
    "entupimento|tomada|torneira": Object.freeze({ pergunta: "É a torneira, a pia entupida ou uma tomada?", rotulos: Object.freeze({ torneira: "Torneira", entupimento: "Pia entupida", tomada: "Tomada" }) }),
  });

  // Pergunta específica quando só a área é conhecida (seção 5.1).
  const perguntaPorCategoria = Object.freeze({
    hidraulica: Object.freeze({ pergunta: "É torneira, cano vazando ou descarga? Se for outra coisa, me conta.", opcoes: Object.freeze(["torneira", "vazamento", "descarga"]), rotulos: Object.freeze({ torneira: "Torneira", vazamento: "Cano vazando", descarga: "Descarga" }) }),
    eletricidade: Object.freeze({ pergunta: "É uma tomada, um interruptor ou falta luz em algum lugar?", opcoes: Object.freeze(["tomada", "interruptor", "disjuntor"]), rotulos: Object.freeze({ tomada: "Tomada", interruptor: "Interruptor", disjuntor: "Falta luz" }) }),
    reparos: Object.freeze({ pergunta: "É porta, fechadura ou móvel? Se for para instalar algo, me conta o quê.", opcoes: Object.freeze(["porta", "fechadura", "movel"]), rotulos: Object.freeze({ porta: "Porta", fechadura: "Fechadura", movel: "Móvel" }) }),
  });

  const exemploPorCategoria = Object.freeze({
    hidraulica: "torneira pingando ou cano vazando",
    eletricidade: "tomada sem energia ou chuveiro que não esquenta",
    reparos: "porta arrastando ou prateleira para instalar",
  });

  // Sinais de contexto que sugerem atendimento rápido, sem marcar urgência sozinhos.
  const sinaisUrgencia = /\b(escorrendo sem parar|sem parar|jorrando|alagando|alagou|alagad\w*|inundando|inundou|casa toda sem (energia|luz)|sem (energia|luz) na casa (toda|inteira)|casa inteira sem (energia|luz)|estourou|estourado)\b/;

  // Urgência só por expressão explícita. "agora" sozinho nunca é urgência (B1).
  const urgenciaExplicita = /\b(urgente|urgencia|emergencial|o quanto antes|quanto antes|assim que (puder|possivel|der)|o mais rapido possivel|mais rapido possivel|o mais rapido|o mais cedo possivel|nao pode esperar|nao da pra esperar|nao da para esperar|primeiro horario|agora mesmo|pra ja|para ja|e pra agora|e para agora|preciso (de alguem |de um\w* |de uma )?agora|precisa ser agora|tem que ser agora)\b/;

  const naoAtendidos = Object.freeze([
    { termo: /\b(fogao a gas|fogoes a gas|aquecedor a gas|aquecedores a gas|gas encanado|ponto de gas|tubulacao de gas|cano de gas|mangueira de gas|registro de gas|botijao|instala\w* (o |um |uma |do |a )?(gas|fogao|aquecedor de agua|aquecedor)|liga\w* (o |do )?(fogao|gas))\b/, nome: "instalação de gás",
      frase: "Instalação de gás não é atendida nesta demonstração, por segurança. Esse serviço precisa de uma empresa credenciada pela distribuidora de gás." },
    { termo: /\b(pintor|pintora|pintura|pintar|pinta|pintando|pintado|pintada)\b/, nome: "pintura" },
    { termo: /\b(diarista|faxina|faxineira|limpeza)\b/, nome: "limpeza" },
    { termo: /\b(jardineiro|jardineira|jardim|jardinagem|grama|poda)\b/, nome: "jardinagem" },
    { termo: /\b(ar condicionado|ar condicionados|climatizacao|split)\b/, nome: "ar-condicionado" },
    { termo: /\b(dedetiza\w*|cupim|cupins|praga|pragas|desratiza\w*)\b/, nome: "dedetização" },
    { termo: /\b(geladeira|geladeiras|refrigerador|freezer|maquina de lavar|lava roupa\w*|lavadora|secadora|micro ondas|microondas|fogao|forno|lava loucas|eletrodomestico\w*)\b/, nome: "conserto de eletrodomésticos" },
    { termo: /\b(mudanca de casa|mudanca residencial|fazer (uma |a |minha )?mudanca|preciso de (uma )?mudanca|frete|carreto)\b/, nome: "mudança" },
    { termo: /\b(pedreiro|alvenaria|reforma|telhado|telhadista|vidraceiro|serralheiro)\b/, nome: "obra" },
  ]);

  // Palavras de serviços não atendidos que a correção de digitação nunca troca (C5: "pintar" não vira "pingar").
  const palavrasNaoAtendidas = Object.freeze(("pintor pintora pintura pintar pinta pintando pintado pintada pintei pintou portao muro "
    + "diarista faxina faxineira limpeza limpar jardineiro jardineira jardim jardinagem grama poda podar gesso marcenaria "
    + "dedetizar dedetizacao cupim cupins praga pragas geladeira freezer maquina lavadora secadora microondas fogao forno "
    + "mudanca frete carreto pedreiro alvenaria reforma telhado vidraceiro serralheiro botijao aquecedor").split(" "));

  // Gatilhos de emergência, avaliados antes de qualquer interpretação (regras da v2).
  const emergencias = Object.freeze([
    Object.freeze({
      tipo: "gas",
      testes: [/\bgas\b.*\b(cheiro|vaza\w*|escap\w*|sentindo)\b/, /\b(cheiro|vaza\w*|escap\w*)\b.*\bgas\b/, /\bbotijao\b.*\b(vaza\w*|escap\w*)\b/],
    }),
    Object.freeze({
      tipo: "fogo",
      testes: [/\b(fogo|chama|chamas|labareda\w*|fumaca|fumacando|fumegando|incendio)\b/, /\b(faisca|faiscas|faiscando|faiscou|faisquei)\b/,
        /\b(estalo|estalos|estalando|estalou)\b.*\bqueimad\w*\b/, /\bcheiro de queimado\b/],
    }),
    Object.freeze({
      tipo: "choque",
      testes: [/\b(levou|tomou|levei|tomei|levaram|tomaram|levando|tomando|pegou|leva) (um |uma )?(choque|choques|descarga eletrica)\b/,
        /\b(ferid[ao]s?|machucad[ao]s?|machucou|se feriu|desmaiou|desmaiad[ao]|eletrocutad\w*|sangrando)\b/],
    }),
    Object.freeze({
      tipo: "agua_energia",
      testes: [/\b(agua|alag\w*|inund\w*|molhad\w*|molhando|vazando|pingando|goteira|escorrendo)\b.*\b(tomada|tomadas|fio|fios|fiacao|quadro de (luz|energia)|quadro eletrico|disjuntor|disjuntores|interruptor|eletrica|aparelhos?)\b/,
        /\b(tomada|tomadas|fio|fios|fiacao|quadro de (luz|energia)|quadro eletrico|disjuntor|interruptor)\b.*\b(agua|alag\w*|inund\w*|molhad\w*|molhando)\b/],
    }),
  ]);

  /*
   * V5 (D6): regiões são municípios reais dos três recortes de avaliação,
   * pelo código IBGE (data/municipios.js). "Cidade reconhecida" não quer dizer
   * "profissional atende": a cobertura fica em cada profissional. Não há
   * bairros de catálogo; bairro é só o que a pessoa diz ou confirma.
   */
  const semAcento = (texto) => String(texto).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  // Apelidos comuns, sem ambiguidade com nomes de pessoas ou objetos do catálogo.
  const APELIDOS = Object.freeze({ 4305108: ["caxias"], 4125506: ["sjp", "sao jose"] });
  const recortes = Object.freeze({
    RS: Object.freeze({ id: "RS", nome: "Caxias do Sul e Serra Gaúcha", curto: "Serra Gaúcha (RS)", principal: "4305108" }),
    SC: Object.freeze({ id: "SC", nome: "Timbó e região", curto: "Vale do Itajaí (SC)", principal: "4218202" }),
    PR: Object.freeze({ id: "PR", nome: "Curitiba e região", curto: "Curitiba e região (PR)", principal: "4106902" }),
  });
  const ordemRecortes = Object.freeze(["RS", "SC", "PR"]);
  const regioes = Object.freeze(Object.fromEntries(municipios.lista.map((item) => [item.id, Object.freeze({
    id: item.id, nome: item.nome, uf: item.uf, recorte: item.recorte, rotulo: `${item.nome}/${item.uf}`, artigo: "", em: `em ${item.nome}`,
    sinonimos: Object.freeze([semAcento(item.nome), ...(APELIDOS[item.id] || [])]), bairros: Object.freeze([]),
  })])));

  /*
   * Cidades e estados reais fora dos recortes (normalizados): citar um deles
   * dá "fora da área" com o nome dito, nunca escolhe cidade parecida.
   */
  const cidades = Object.freeze(("porto alegre|rio grande do sul|santa catarina|florianopolis|parana|sao paulo|"
    + "rio de janeiro|belo horizonte|minas gerais|brasilia|distrito federal|salvador|bahia|recife|pernambuco|fortaleza|ceara|manaus|"
    + "amazonas|belem|goiania|goias|campinas|santos|niteroi|vitoria|espirito santo|joinville|londrina|maringa|pelotas|"
    + "santa maria|canoas|novo hamburgo|gramado|sao leopoldo|guarulhos|osasco|sorocaba|ribeirao preto|uberlandia|natal|joao pessoa|"
    + "maceio|aracaju|teresina|sao luis|cuiaba|campo grande|palmas|porto velho|rio branco|macapa|boa vista|juiz de fora|"
    + "sao jose dos campos|feira de santana|nova iguacu|duque de caxias|sao goncalo|contagem|campos dos goytacazes|"
    + "passo fundo|santa cruz do sul|chapeco|criciuma|itajai|balneario camboriu|cascavel|foz do iguacu|ponta grossa|"
    + "gaspar|brusque|jaragua do sul|carlos barbosa|nova petropolis|canela|vacaria|campo largo|almirante tamandare|fazenda rio grande|piraquara").split("|"));

  // V4 tinha zonas fictícias; na V5 não há zonas (fica a estrutura, vazia).
  const regioesInexistentes = Object.freeze([]);
  const ordemRegioes = Object.freeze(municipios.lista.map((item) => item.id));
  const regioesDoRecorte = (recorte) => ordemRegioes.filter((id) => regioes[id].recorte === recorte);

  function problemaPorId(id) {
    return problemas.find((item) => item.id === id) || null;
  }

  // Frase-modelo do resumo (seção 7.8), montada só a partir de dados estruturados.
  function resumir(problemaId, detalhes = [], tipo = null) {
    const item = problemaPorId(problemaId);
    if (!item) return "";
    const lugar = (detalhes.find((codigo) => codigo.startsWith("lugar:")) || "").slice(6);
    let texto = item.resumo.replace("{lugar}", lugares[lugar] ? ` ${lugares[lugar].texto}` : "");
    if (detalhes.includes("sem_parar")) texto += ", escorrendo sem parar";
    if (detalhes.includes("casa_toda")) texto += ", na casa toda";
    if (detalhes.includes("recorrente")) texto += ", de novo";
    const extras = detalhes.filter((codigo) => codigo.startsWith("mais:")).map((codigo) => problemaPorId(codigo.slice(5))).filter(Boolean);
    for (const extra of extras) texto += `; também ${extra.titulo.charAt(0).toLowerCase()}${extra.titulo.slice(1)}`;
    const tipoFinal = tipo || item.tipo;
    if (tipoFinal && tipos[tipoFinal]) texto += `, ${tipos[tipoFinal]}`;
    return texto;
  }

  const catalogo = Object.freeze({
    categorias, ordemCategorias, tipos, problemas, genericoDaCategoria, objetos, sintomas, acoes, lugares, duvidasPorLugar,
    especialidades, servicosComuns, contexto, escolhas, perguntaPorCategoria, exemploPorCategoria,
    sinaisUrgencia, urgenciaExplicita, naoAtendidos, palavrasNaoAtendidas, emergencias, regioes, ordemRegioes, cidades, regioesInexistentes, recortes, ordemRecortes, regioesDoRecorte,
    problema: problemaPorId,
    resumir,
  });

  SeuZe.catalogo = catalogo;
  if (typeof module === "object" && module.exports) module.exports = catalogo;
})(globalThis);
