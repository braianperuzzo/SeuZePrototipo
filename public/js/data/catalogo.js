"use strict";

/*
 * Catálogo da simulação: categorias, problemas comuns, sinônimos, tipos de
 * serviço, perguntas de contexto, serviços não atendidos, gatilhos de
 * emergência e regiões fictícias. Todos os termos estão normalizados
 * (minúsculas, sem acento), como o texto que sai de nlu.normalizar().
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});

  const categorias = Object.freeze({
    hidraulica: Object.freeze({
      id: "hidraulica", nome: "Hidráulica", minuscula: "hidráulica",
      profissoes: ["encanador", "encanadora", "encanadores", "hidraulica", "hidraulico", "bombeiro hidraulico", "agua"],
    }),
    eletricidade: Object.freeze({
      id: "eletricidade", nome: "Eletricidade", minuscula: "eletricidade",
      profissoes: ["eletricista", "eletricistas", "eletricidade", "eletrica", "eletrico", "fiacao", "energia", "curto circuito"],
    }),
    reparos: Object.freeze({
      id: "reparos", nome: "Pequenos reparos", minuscula: "pequenos reparos",
      profissoes: ["pequenos reparos", "pequeno reparo", "faz tudo", "marido de aluguel", "montador", "montador de moveis", "marceneiro", "reparos"],
    }),
  });
  const ordemCategorias = Object.freeze(["hidraulica", "eletricidade", "reparos"]);

  const tipos = Object.freeze({
    reparo: "reparo",
    instalacao: "instalação",
    diagnostico: "diagnóstico",
  });

  // prioridade: 2 para objetos específicos, 1 para termos genéricos.
  function problema(id, categoria, titulo, descricao, termos, tipo, especialidade, prioridade = 2) {
    return Object.freeze({ id, categoria, titulo, descricao, termos: Object.freeze(termos), tipo, especialidade, prioridade });
  }

  const problemas = Object.freeze([
    problema("torneira", "hidraulica", "Torneira pingando", "Torneira com gota, vazando ou com a rosca gasta",
      ["torneira", "torneiras", "bica", "misturador"], "reparo", "torneiras"),
    problema("vazamento", "hidraulica", "Cano vazando", "Cano, conexão ou sifão com vazamento",
      ["cano", "canos", "encanamento", "sifao", "conexao", "tubulacao", "vazamento", "vazando", "vaza", "vazou", "goteira", "infiltracao", "cano estourou"],
      "reparo", "vazamentos", 1),
    problema("descarga", "hidraulica", "Descarga com defeito", "Caixa acoplada ou válvula que não para de correr",
      ["descarga", "caixa acoplada", "valvula", "privada", "vaso sanitario", "bacia"], "reparo", "descargas"),
    problema("entupimento", "hidraulica", "Pia ou ralo entupido", "Água demorando para descer na pia, no tanque ou no ralo",
      ["entupido", "entupida", "entupiu", "entupimento", "ralo", "desentupir"], "reparo", "entupimentos"),
    problema("registro", "hidraulica", "Registro com defeito", "Registro duro, pingando ou que não fecha",
      ["registro", "registros"], "reparo", "registros"),
    problema("chuveiro_vazando", "hidraulica", "Chuveiro vazando", "Chuveiro pingando ou vazando na conexão",
      [], "reparo", "chuveiros"),
    problema("tomada", "eletricidade", "Tomada sem energia", "Tomada solta, sem energia ou esquentando",
      ["tomada", "tomadas", "plugue"], "reparo", "tomadas"),
    problema("interruptor", "eletricidade", "Troca de interruptor", "Interruptor quebrado ou que não acende a luz",
      ["interruptor", "interruptores"], "reparo", "interruptores"),
    problema("luminaria", "eletricidade", "Instalar luminária", "Luminária, lustre ou plafon novo",
      ["luminaria", "luminarias", "lustre", "plafon", "lampada", "lampadas", "spot", "luz", "luzes"], "instalacao", "iluminacao"),
    problema("chuveiro_eletrico", "eletricidade", "Chuveiro não esquenta", "Resistência queimada ou chuveiro sem aquecer",
      ["resistencia"], "reparo", "chuveiros"),
    problema("disjuntor", "eletricidade", "Disjuntor caindo", "Disjuntor desarmando ou quadro de luz com defeito",
      ["disjuntor", "disjuntores", "quadro de luz", "quadro de energia", "quadro eletrico", "sem energia", "sem luz", "queda de energia"],
      "reparo", "quadros", 1),
    problema("ventilador", "eletricidade", "Ventilador de teto", "Instalação ou conserto de ventilador de teto",
      ["ventilador", "ventilador de teto"], "instalacao", "ventiladores"),
    problema("prateleira", "reparos", "Instalar prateleira", "Prateleira, nicho ou suporte na parede",
      ["prateleira", "prateleiras", "nicho", "nichos", "suporte"], "instalacao", "fixacao"),
    problema("porta", "reparos", "Porta arrastando", "Porta raspando no chão, dobradiça solta ou rangendo",
      ["porta", "portas", "dobradica", "dobradicas"], "reparo", "portas"),
    problema("fechadura", "reparos", "Trocar fechadura", "Fechadura emperrada, quebrada ou maçaneta solta",
      ["fechadura", "fechaduras", "macaneta", "trinco", "tranca"], "reparo", "fechaduras"),
    problema("cortina", "reparos", "Instalar cortina", "Varão, trilho ou persiana",
      ["cortina", "cortinas", "varao", "persiana", "persianas", "trilho"], "instalacao", "fixacao"),
    problema("tv", "reparos", "Suporte de TV", "Fixar a TV na parede com suporte",
      ["tv", "televisao", "televisor", "suporte de tv"], "instalacao", "fixacao"),
    problema("movel", "reparos", "Montar ou ajustar móvel", "Montagem de móvel, gaveta ou armário desalinhado",
      ["movel", "moveis", "armario", "armarios", "gaveta", "gavetas", "guarda roupa", "estante", "rack"], "reparo", "moveis"),
    problema("quadro", "reparos", "Pendurar quadro", "Quadro, espelho ou relógio na parede",
      ["quadro", "quadros", "espelho", "pendurar"], "instalacao", "fixacao", 1),
  ]);

  // Rótulos usados em "Faz: ..." no balão do profissional.
  const especialidades = Object.freeze({
    torneiras: "reparo de torneiras",
    vazamentos: "vazamentos em canos e sifões",
    descargas: "descargas e caixas acopladas",
    entupimentos: "desentupimento de pias e ralos",
    registros: "troca de registros",
    chuveiros: "chuveiros",
    tomadas: "tomadas",
    interruptores: "interruptores",
    iluminacao: "luminárias e lustres",
    quadros: "disjuntores e quadro de luz",
    ventiladores: "ventiladores de teto",
    fixacao: "prateleiras, cortinas e suportes",
    portas: "portas e dobradiças",
    fechaduras: "fechaduras",
    moveis: "montagem e ajuste de móveis",
  });

  // Linhas da lista "Ver serviços" (no máximo 10 linhas no total).
  const servicosComuns = Object.freeze({
    hidraulica: Object.freeze(["torneira", "vazamento", "descarga"]),
    eletricidade: Object.freeze(["tomada", "luminaria", "chuveiro_eletrico"]),
    reparos: Object.freeze(["prateleira", "porta", "fechadura"]),
  });

  const chuveiro = Object.freeze({
    termo: "chuveiro",
    eletrico: /\b(queim\w*|nao esquenta|nao esta esquentando|nao aquece|agua fria|frio|gelad\w*|resistencia|desarm\w*|esquenta pouco|esquentando pouco|morno)\b/,
    hidraulico: /\b(vaza\w*|pinga\w*|gotej\w*|escorr\w*|goteira|vazamento)\b/,
  });

  const contexto = Object.freeze({
    hidraulica: Object.freeze({
      pergunta: "Está pingando ou escorrendo sem parar?",
      respostas: Object.freeze([
        Object.freeze({ id: "pingando", titulo: "Pingando", texto: "pingando" }),
        Object.freeze({ id: "escorrendo", titulo: "Escorrendo", texto: "escorrendo sem parar", sinal: true }),
        Object.freeze({ id: "nao_sei", titulo: "Não sei", texto: "não sabe dizer" }),
      ]),
      ja_respondido: /\b(pingando|pinga|gotejando|escorrendo|jorrando|sem parar)\b/,
    }),
    eletricidade: Object.freeze({
      pergunta: "É só nesse ponto ou em mais lugares da casa?",
      respostas: Object.freeze([
        Object.freeze({ id: "um_ponto", titulo: "Só nesse ponto", texto: "só nesse ponto" }),
        Object.freeze({ id: "varios", titulo: "Em vários", texto: "em vários pontos da casa" }),
        Object.freeze({ id: "nao_sei", titulo: "Não sei", texto: "não sabe dizer" }),
      ]),
      ja_respondido: /\b(casa toda|casa inteira|varios (pontos|lugares|comodos)|so (nesse|neste|esse|este|um) ponto|so (na|no) )\b/,
    }),
    reparos: Object.freeze({
      pergunta: "Você já tem a peça ou o material?",
      respostas: Object.freeze([
        Object.freeze({ id: "tenho", titulo: "Já tenho", texto: "já tem a peça ou o material" }),
        Object.freeze({ id: "nao_tenho", titulo: "Não tenho", texto: "ainda não tem a peça ou o material" }),
        Object.freeze({ id: "nao_sei", titulo: "Não sei", texto: "não sabe dizer" }),
      ]),
      ja_respondido: /\b(ja (tenho|comprei)|nao tenho (a peca|o material)|comprei (a|o))\b/,
    }),
  });

  // Sinais de contexto que sugerem atendimento rápido, sem marcar urgência sozinhos.
  const sinaisUrgencia = /\b(escorrendo sem parar|sem parar|jorrando|alagando|alagou|alagad\w*|inundando|inundou|casa toda sem (energia|luz)|sem (energia|luz) na casa (toda|inteira)|casa inteira sem (energia|luz)|estourou|estourado)\b/;

  const urgenciaExplicita = /\b(urgente|urgencia|emergencial|o quanto antes|quanto antes|assim que (puder|possivel|der)|o mais rapido|mais rapido possivel|o mais cedo possivel|nao pode esperar|nao da pra esperar|nao da para esperar|primeiro horario|agora mesmo|pra ja|para ja|agora)\b/;

  const naoAtendidos = Object.freeze([
    { termo: /\b(pintor|pintora|pintura|pintar)\b/, nome: "pintura" },
    { termo: /\b(diarista|faxina|faxineira|limpeza)\b/, nome: "limpeza" },
    { termo: /\b(jardineiro|jardineira|jardim|jardinagem|grama|poda)\b/, nome: "jardinagem" },
    { termo: /\b(ar condicionado|ar condicionados|climatizacao|split)\b/, nome: "ar-condicionado" },
    { termo: /\b(dedetiza\w*|cupim|cupins|praga|pragas|desratiza\w*)\b/, nome: "dedetização" },
    { termo: /\b(mudanca de casa|mudanca residencial|fazer (uma |a |minha )?mudanca|preciso de (uma )?mudanca|frete|carreto)\b/, nome: "mudança" },
    { termo: /\b(pedreiro|alvenaria|reforma|telhado|telhadista|vidraceiro|serralheiro)\b/, nome: "obra" },
  ]);

  // Gatilhos de emergência, avaliados antes de tudo.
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

  const regioes = Object.freeze({
    centro: Object.freeze({ id: "centro", nome: "Centro", artigo: "o", em: "no Centro", sinonimos: ["centro", "centrinho", "regiao central"] }),
    norte: Object.freeze({ id: "norte", nome: "Zona Norte", artigo: "a", em: "na Zona Norte", sinonimos: ["zona norte", "norte", "zn"] }),
    sul: Object.freeze({ id: "sul", nome: "Zona Sul", artigo: "a", em: "na Zona Sul", sinonimos: ["zona sul", "sul", "zs"] }),
    leste: Object.freeze({ id: "leste", nome: "Zona Leste", artigo: "a", em: "na Zona Leste", sinonimos: ["zona leste", "leste", "zl"] }),
  });
  const ordemRegioes = Object.freeze(["centro", "norte", "sul", "leste"]);

  const catalogo = Object.freeze({
    categorias, ordemCategorias, tipos, problemas, especialidades, servicosComuns, chuveiro, contexto,
    sinaisUrgencia, urgenciaExplicita, naoAtendidos, emergencias, regioes, ordemRegioes,
    problema: (id) => problemas.find((item) => item.id === id) || null,
  });

  SeuZe.catalogo = catalogo;
  if (typeof module === "object" && module.exports) module.exports = catalogo;
})(globalThis);
