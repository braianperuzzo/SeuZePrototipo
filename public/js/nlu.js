"use strict";

/*
 * Ferramentas de linguagem usadas pelo interpretador por regras (seções 7.3
 * e 7.4). Funções puras, sem DOM: normalização, correção de digitação,
 * extração de problema por conceitos (objeto + sintoma + ação), regiões,
 * dias, horários, urgência, escolhas e padrões de intenção.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const clock = dep("clock", "./clock.js");
  const catalogo = dep("catalogo", "./data/catalogo.js");
  const profissionais = dep("profissionais", "./data/profissionais.js");

  const ABREVIACOES = Object.freeze({
    vc: "voce", vcs: "voces", voce: "voce", hj: "hoje", amn: "amanha", amnh: "amanha", amanh: "amanha",
    ta: "esta", tah: "esta", to: "estou", pq: "porque", q: "que", tb: "tambem", tbm: "tambem", tmb: "tambem", blz: "beleza",
    td: "tudo", mto: "muito", mt: "muito", msm: "mesmo", n: "nao", obg: "obrigado", obgd: "obrigado", vlw: "valeu",
    pfv: "por favor", pf: "por favor", qdo: "quando", qnd: "quando", qndo: "quando", qto: "quanto", qnt: "quanto", cmg: "comigo",
    eh: "e", agr: "agora", dps: "depois", hrs: "horas", hr: "hora", min: "minutos", oq: "o que", c: "com",
    cm: "com", s: "sim", ss: "sim", sss: "sim", oie: "oi", tbem: "tambem", ctz: "certeza", nd: "nada", vdd: "verdade",
    dnv: "de novo", sla: "sei la",
  });

  // Palavras comuns que nunca são "corrigidas".
  const COMUNS = new Set(("a o e de da do das dos em no na nos nas um uma uns umas para pra pro por com sem que se nao sim mas mais "
    + "meu minha meus minhas seu sua voce voces ele ela eles elas eu nos isso isto esse essa este esta estou estava estao "
    + "esta tem tenho temos ter quero queria quer preciso precisa precisando gostaria pode posso podemos consegue consigo "
    + "hoje amanha agora depois antes cedo tarde noite manha dia dias semana hora horas horario quando onde como qual quais "
    + "quanto quem porque tambem ja ainda so muito pouco bem mal casa sala quarto cozinha banheiro area servico lavanderia "
    + "quintal garagem varanda escritorio parede teto chao janela agua ajuda obrigado obrigada valeu beleza tudo certo "
    + "favor ola bom boa tchau ate logo oi certa coisa coisas aqui ali la algum alguma alguem ninguem nada outro outra "
    + "primeiro primeira segundo segunda terceiro terceira ultimo ultima opcao opcoes pedido pedidos servico servicos "
    + "valor preco reais real problema problemas funciona funcionar mudar muda trocar troca cancelar cancela verdade "
    + "prefiro melhor perto longe cidade bairro regiao zona centro norte sul leste oeste rua numero foto fotos imagem "
    + "seguro segura saimos sai fora dentro todo toda todos todas casa apartamento predio cheiro sentindo filho filha "
    + "mae pai esposa marido vizinho vizinha urgente rapido logo vez vezes desde semanas meses tempo ontem tarde fim "
    + "sabe saber acho parece parecia ficou fica ficar deu dar faz fazer feito fez vai vou vamos veio vem ver olhar "
    + "esta quinta sexta sabado domingo segunda terca quarta feira mes ano proxima proximo noite dela dele delas deles "
    + "estourou estragou quebrou caiu soltou parou queimou molhou molhado molhada vazou entupiu pingou "
    + "custo custa custam custar cobrar cobra pagar pagamento barato barata caro cara gratis preco valor pessoa atende atender "
    + "disponivel livre agenda marcar marcado confirmado novidade resposta respondeu aceitou enganei mudei corrigindo "
    + "dizer quis desculpa passado gira abre fecha aperto ligo liga solta saindo fazendo barulho crescendo embaixo atras "
    + "chama chamar manda mandar repete repetir sempre contratei paguei montou instalou consertou novamente voltou moca "
    + "moco rapaz senhor senhora aquele aquela mesma mesmo minha conta dados plano comissao ganhos pensando pensei pensar "
    + "resolver resolve resolvido precisava chegando chegou ligando ligar ligou aparece apareceu mandei mandou falei falou "
    + "disse comprei fiquei esperando trabalhar cadastro cadastrar avaliado avaliada avaliados avaliadas "
    + "volta voltar ferido ferida feridos feridas machucado machucada choque sinto sente forte fogao cuidado perigo "
    + "sentir gelo pouca pouco tanto conta certo ponto pontos lugar lugares mesma vamos manda falta faltando "
    // D12c: continuidade da conversa. "continua" virava "cortina", "seguindo" virava "segunda" e "certinho" virava "cedinho".
    + "continua continuam continue continuando seguindo seguimos sigo aguardando aguardo conversa conversar certinho").split(" "));

  // Também nunca corrigidas: serviços que não atendemos (C5), bairros fictícios e cidades reais.
  const PROTEGIDAS = (() => {
    const lista = new Set(catalogo.palavrasNaoAtendidas);
    const separar = (texto) => texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z]+/).filter(Boolean);
    for (const id of catalogo.ordemRegioes) for (const bairro of catalogo.regioes[id].bairros) separar(bairro).forEach((palavra) => lista.add(palavra));
    for (const cidade of catalogo.cidades) separar(cidade).forEach((palavra) => lista.add(palavra));
    // V5: nomes das cidades dos recortes também nunca são corrigidos.
    for (const id of catalogo.ordemRegioes) for (const sinonimo of catalogo.regioes[id].sinonimos) separar(sinonimo).forEach((palavra) => lista.add(palavra));
    for (const item of catalogo.regioesInexistentes) item.termos.forEach((termo) => separar(termo).forEach((palavra) => lista.add(palavra)));
    return lista;
  })();

  // Vocabulário do léxico do catálogo usado para corrigir erros de digitação.
  const VOCABULARIO = (() => {
    const palavras = new Set();
    const adicionar = (texto) => texto.split(" ").forEach((palavra) => { if (palavra.length >= 5) palavras.add(palavra); });
    for (const objeto of catalogo.objetos) objeto.termos.forEach(adicionar);
    for (const sintoma of Object.values(catalogo.sintomas)) sintoma.termos.forEach(adicionar);
    for (const lista of Object.values(catalogo.acoes)) lista.forEach(adicionar);
    for (const lugar of Object.values(catalogo.lugares)) lugar.termos.forEach(adicionar);
    for (const categoria of Object.values(catalogo.categorias)) categoria.profissoes.forEach(adicionar);
    ("chuveiro pingando vazando escorrendo gotejando entupido entupida queimado queimada esquenta esquentando instalar "
      + "consertar conserto arrumar trocar urgente urgencia cancelar profissional eletricista encanador encanadora "
      + "amanha manha tarde segunda terca quarta quinta sexta sabado domingo disponivel obrigado funciona descricao "
      + "problema servico pedido remarcar reagendar confirmar furadeira almoco manhazinha cedinho endereco historico "
      + "secador eternidade avaliar avaliacao").split(" ").forEach(adicionar);
    return [...palavras];
  })();

  const NUMEROS = Object.freeze({ uma: 1, um: 1, duas: 2, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12 });
  const CONTEXTO_HORA = /\b(as|das|pelas|umas|pras|volta das|volta de|partir das|apos as|depois das|antes das) (uma|um|duas|dois|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)\b/g;

  // "às quatro e meia" vira "as 4 e meia"; só em contexto de horário, para não mexer em "uma torneira".
  function numerosPorExtenso(texto) {
    return texto.replace(CONTEXTO_HORA, (_, antes, numero) => `${antes} ${NUMEROS[numero]}`)
      .replace(/\b(\d{1,2}) e quinze\b/g, "$1h15");
  }

  const PAUSA = "xpausax";

  function normalizar(texto) {
    const resultado = String(texto ?? "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/(\d{1,2}):(\d{2})/g, "$1h$2")
      .replace(/(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?/g, "$1_$2")
      .replace(/[^a-z0-9_]+/g, " ")
      .replace(/([a-z])\1{2,}/g, "$1")
      .trim()
      .split(/\s+/).filter(Boolean).map((palavra) => {
        if (/^o+i+e?$/.test(palavra)) return "oi";
        if (/^(ha|ka|rs|kk)+$/.test(palavra) && palavra.length > 3) return "";
        return Object.prototype.hasOwnProperty.call(ABREVIACOES, palavra) ? ABREVIACOES[palavra] : palavra;
      }).filter(Boolean).join(" ");
    return numerosPorExtenso(resultado);
  }

  // Igual a normalizar, mas mantém as pausas (vírgula, ponto, quebra de linha) como marcador.
  function normalizarComPausas(texto) {
    return normalizar(String(texto ?? "").replace(/[,;.!?:\n]+/g, ` ${PAUSA} `));
  }

  // Distância de edição com transposição (Damerau, alinhamento ótimo).
  function distancia(a, b) {
    const linhas = a.length + 1;
    const colunas = b.length + 1;
    const d = Array.from({ length: linhas }, () => new Array(colunas).fill(0));
    for (let i = 0; i < linhas; i += 1) d[i][0] = i;
    for (let j = 0; j < colunas; j += 1) d[0][j] = j;
    for (let i = 1; i < linhas; i += 1) {
      for (let j = 1; j < colunas; j += 1) {
        const custo = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + custo);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[a.length][b.length];
  }

  // Distância 1 para palavras de 5 a 7 letras e 2 para 8 ou mais, só contra o léxico.
  function corrigirPalavra(palavra) {
    if (palavra.length < 5 || palavra === PAUSA || /\d/.test(palavra) || COMUNS.has(palavra) || PROTEGIDAS.has(palavra) || VOCABULARIO.includes(palavra)) return palavra;
    const limite = palavra.length >= 8 ? 2 : 1;
    let melhor = null;
    let menor = limite + 1;
    for (const candidata of VOCABULARIO) {
      if (Math.abs(candidata.length - palavra.length) > limite) continue;
      const valor = distancia(palavra, candidata);
      if (valor < menor) {
        menor = valor;
        melhor = candidata;
      }
    }
    return melhor || palavra;
  }

  function corrigir(normalizado) {
    return normalizado.split(" ").filter(Boolean).map(corrigirPalavra).join(" ");
  }

  function semPausas(texto) {
    return texto.split(` ${PAUSA} `).join(" ").split(PAUSA).join(" ").replace(/\s+/g, " ").trim();
  }

  function contem(texto, termo) {
    return ` ${texto} `.includes(` ${termo} `);
  }

  // ---------- Emergência (regras de risco, fora da interpretação) ----------

  function detectarEmergencia(texto) {
    for (const item of catalogo.emergencias) {
      if (item.testes.some((teste) => teste.test(texto))) return item.tipo;
    }
    return null;
  }

  // ---------- Negação ----------

  const VALORES_NEGAVEIS = "depois de amanha|amanha|hoje|segunda feira|terca feira|quarta feira|quinta feira|sexta feira|segunda|terca|quarta|quinta|sexta|sabado|domingo|de manha|pela manha|de tarde|a tarde|manha|tarde|a noite|de noite|zona norte|zona sul|zona leste|centro|cozinha|banheiro|sala|quarto";
  const NEGA_ANTES = new RegExp(`\\bnao (e|sera|precisa ser|vai ser|da|pode ser|quero) (mais )?(pra |para |na |no |em |de |a |o |as )?(${VALORES_NEGAVEIS})\\b`, "g");
  const NEGA_DEPOIS = new RegExp(`\\b(${VALORES_NEGAVEIS}) (nao (da|posso|consigo|rola|serve|pode|vai dar|fica bom|e bom))\\b`, "g");
  // "sexta em vez de amanhã": o valor depois de "em vez de" é o descartado.
  const NEGA_TROCA = new RegExp(`\\b(em vez|ao inves) d[eaos]{1,2} (${VALORES_NEGAVEIS})\\b`, "g");
  const MARCA_TROCA_OBJETO = /\b(nao e mais|nao quero mais|nao e|esquece|esquecer|deixa|em vez d[aoe]s?|ao inves d[aoe]s?) (a |o |as |os |um |uma |isso |essa |esse |de |do |da )?/g;

  const TERMOS_OBJETO = (() => {
    const lista = [];
    catalogo.objetos.forEach((objeto, rank) => objeto.termos.forEach((termo) => lista.push({ termo, objeto: objeto.id, rank })));
    for (const id of catalogo.ordemCategorias) {
      for (const termo of catalogo.categorias[id].profissoes) lista.push({ termo, profissao: id, rank: 99 });
    }
    return lista.sort((a, b) => b.termo.length - a.termo.length);
  })();

  /*
   * Tira do texto o que foi negado ("não é amanhã", "quinta não dá") e os
   * objetos que o cliente está descartando ("esquece a torneira").
   */
  function removerNegacoes(texto) {
    let resultado = ` ${texto} `.replace(NEGA_ANTES, " ").replace(NEGA_DEPOIS, " ").replace(NEGA_TROCA, " ");
    let marca;
    MARCA_TROCA_OBJETO.lastIndex = 0;
    const cortes = [];
    while ((marca = MARCA_TROCA_OBJETO.exec(resultado))) {
      const fim = marca.index + marca[0].length;
      const depois = resultado.slice(fim);
      const termo = TERMOS_OBJETO.find((item) => depois.startsWith(`${item.termo} `));
      if (termo) cortes.push([fim, fim + termo.termo.length]);
    }
    for (const [inicio, fim] of cortes.reverse()) resultado = `${resultado.slice(0, inicio)}${" ".repeat(fim - inicio)}${resultado.slice(fim)}`;
    return resultado.replace(/\s+/g, " ").trim();
  }

  // ---------- Problema por conceitos ----------

  function acharObjetos(texto) {
    let resto = ` ${texto} `;
    const objetos = [];
    const profissoes = [];
    for (const item of TERMOS_OBJETO) {
      const alvo = ` ${item.termo} `;
      if (!resto.includes(alvo)) continue;
      if (item.profissao) {
        if (!profissoes.includes(item.profissao)) profissoes.push(item.profissao);
      } else if (!objetos.some((achado) => achado.objeto === item.objeto)) {
        objetos.push({ objeto: item.objeto, rank: item.rank });
      }
      resto = resto.split(alvo).join(` ${"_".repeat(item.termo.length)} `);
    }
    return { objetos: objetos.sort((a, b) => a.rank - b.rank), profissoes };
  }

  function sintomasDe(texto) {
    const achados = new Set();
    for (const [id, sintoma] of Object.entries(catalogo.sintomas)) {
      if (sintoma.termos.some((termo) => contem(texto, termo)) || sintoma.padroes.some((padrao) => padrao.test(texto))) achados.add(id);
    }
    return achados;
  }

  function acoesDe(texto) {
    const achadas = new Set();
    for (const [id, termos] of Object.entries(catalogo.acoes)) if (termos.some((termo) => contem(texto, termo))) achadas.add(id);
    return achadas;
  }

  function lugarDe(texto) {
    for (const [id, lugar] of Object.entries(catalogo.lugares)) if (lugar.termos.some((termo) => contem(texto, termo))) return id;
    return null;
  }

  const ELETRICO = ["frio", "queimar", "desarmar", "sem_energia", "nao_acende"];

  function certo(problemaId, confianca) {
    return { problemaId, categoria: catalogo.problema(problemaId).categoria, opcoes: null, confianca };
  }

  function duvida(opcoes, confianca = 0.4, categoria = null) {
    const ids = [...opcoes].sort();
    return { problemaId: null, categoria, opcoes: ids, confianca };
  }

  function semObjeto(s, texto) {
    if (s.has("entupir")) return certo("entupimento", 0.75);
    if (s.has("cheiro") && /\besgoto\b/.test(texto)) return certo("entupimento", 0.7);
    if (s.has("sem_energia") && /\bsem (luz|energia|forca)\b/.test(texto)) return certo("disjuntor", 0.7);
    if (/\bdesarm\w*\b/.test(texto)) return certo("disjuntor", 0.65);
    if (s.has("vazar")) return certo("vazamento", 0.6);
    if (s.has("pingar")) return duvida(["torneira", "vazamento"], 0.45);
    return null;
  }

  // Decide o problema de um trecho a partir do objeto mais específico e dos sintomas e ações.
  function resolverTrecho(texto) {
    const { objetos, profissoes } = acharObjetos(texto);
    const s = sintomasDe(texto);
    const a = acoesDe(texto);
    const tem = (id) => objetos.some((item) => item.objeto === id);
    const forte = s.size > 0 || a.size > 0;
    let resultado = null;
    if (tem("porta") && tem("movel") && !tem("fechadura")) resultado = /\bportas?\b/.test(texto) ? duvida(["porta", "movel"]) : certo("movel", 0.85);
    else if (tem("chuveiro") && s.has("fechado")) resultado = duvida(["chuveiro_vazando", "registro"]);
    else if (objetos.length) {
      const principal = objetos[0].objeto;
      const nivel = forte ? 0.9 : 0.8;
      switch (principal) {
        case "fechadura": case "torneira": case "registro": case "tomada": case "interruptor": case "luminaria":
        case "ventilador": case "tv": case "prateleira": case "cortina": case "varal": case "disjuntor": case "movel": case "porta":
          resultado = certo(principal, nivel);
          break;
        case "descarga":
          resultado = certo(s.has("entupir") ? "entupimento" : "descarga", nivel);
          break;
        case "resistencia":
          resultado = certo("chuveiro_eletrico", 0.9);
          break;
        case "chuveiro":
          if (ELETRICO.some((id) => s.has(id)) || (profissoes.length === 1 && profissoes[0] === "eletricidade")) resultado = certo("chuveiro_eletrico", 0.9);
          else if (s.has("vazar") || s.has("pingar") || (profissoes.length === 1 && profissoes[0] === "hidraulica")) resultado = certo("chuveiro_vazando", 0.9);
          else resultado = duvida(["chuveiro_eletrico", "chuveiro_vazando"]);
          break;
        case "quadro":
          if (a.has("instalar")) resultado = certo("quadro", 0.9);
          else if (s.has("desarmar") || s.has("sem_energia")) resultado = duvida(["quadro", "disjuntor"]);
          else resultado = certo("quadro", 0.7);
          break;
        case "vaso":
          if (s.has("entupir") || s.has("cheiro")) resultado = certo("entupimento", 0.9);
          else if (s.has("correr") || s.has("vazar")) resultado = certo("descarga", 0.85);
          else resultado = duvida(["descarga", "entupimento"]);
          break;
        case "ralo":
          resultado = certo("entupimento", 0.85);
          break;
        case "cano":
          resultado = certo(s.has("entupir") ? "entupimento" : "vazamento", 0.85);
          break;
        case "pia":
          if (s.has("entupir") || s.has("cheiro")) resultado = certo("entupimento", 0.9);
          else if (s.has("pingar")) resultado = certo("torneira", 0.8);
          else if (s.has("vazar")) resultado = certo("vazamento", 0.8);
          else resultado = duvida(["torneira", "entupimento", "vazamento"]);
          break;
        case "lampada":
          if (s.has("nao_acende") || s.has("defeito")) resultado = duvida(["luminaria", "interruptor"]);
          else resultado = certo("luminaria", 0.8);
          break;
        case "luz":
          if (a.has("instalar")) resultado = certo("luminaria", 0.8);
          else if (s.has("desarmar") || s.has("sem_energia")) resultado = certo("disjuntor", 0.8);
          else if (s.has("nao_acende")) resultado = duvida(["luminaria", "interruptor"]);
          else resultado = duvida(["luminaria", "interruptor", "disjuntor"]);
          break;
        case "energia":
          resultado = s.has("sem_energia") || s.has("desarmar") ? certo("disjuntor", 0.8) : duvida(["tomada", "disjuntor"]);
          break;
        case "suporte":
          resultado = certo("prateleira", 0.65);
          break;
        case "trilho":
          resultado = certo("cortina", 0.65);
          break;
        case "banho":
          resultado = s.has("frio") || s.has("queimar") ? certo("chuveiro_eletrico", 0.85) : null;
          break;
        case "parede":
          if (s.has("vazar")) resultado = certo("vazamento", 0.75);
          else if (a.has("instalar")) resultado = duvida(["prateleira", "quadro", "tv"], 0.4, "reparos");
          break;
        default:
          break;
      }
    }
    if (!resultado && !objetos.length) resultado = semObjeto(s, texto);
    if (!resultado && !objetos.length && profissoes.length !== 1) {
      const lugar = lugarDe(texto);
      if (lugar && catalogo.duvidasPorLugar[lugar] && (s.has("defeito") || s.has("sem_energia"))) resultado = duvida(catalogo.duvidasPorLugar[lugar], 0.3);
    }
    // A profissão citada vence um objeto pouco específico de outra área.
    if (profissoes.length === 1) {
      const categoria = profissoes[0];
      if (!resultado) resultado = { problemaId: null, categoria, opcoes: null, confianca: 0.8 };
      else if (resultado.categoria && resultado.categoria !== categoria && resultado.confianca < 0.8) {
        resultado = { problemaId: null, categoria, opcoes: null, confianca: 0.8 };
      } else if (!resultado.categoria && resultado.opcoes) {
        const daCategoria = resultado.opcoes.filter((id) => catalogo.problema(id).categoria === categoria);
        resultado = daCategoria.length === 1 ? certo(daCategoria[0], 0.75) : { ...resultado, categoria, opcoes: daCategoria.length ? daCategoria : resultado.opcoes };
      }
    }
    if (resultado && !resultado.categoria && resultado.opcoes) {
      const categorias = new Set(resultado.opcoes.map((id) => catalogo.problema(id).categoria));
      if (categorias.size === 1) resultado.categoria = [...categorias][0];
    }
    if (!resultado) return null;
    return { ...resultado, objetos: objetos.map((item) => item.objeto), profissoes, servicoTermo: objetos.length > 0 || profissoes.length > 0 };
  }

  const SEPARADORES = new RegExp(` (${PAUSA}|e tambem|e|tambem|alem disso|mais uma coisa|outra coisa) `);

  /*
   * Divide a mensagem em trechos ("a pia entupiu e a tomada parou") e decide
   * um problema por trecho com objeto próprio. Trechos sem objeto (horário,
   * região, sintoma solto) se juntam ao trecho anterior.
   */
  function extrairProblemas(textoComPausas) {
    const partes = ` ${textoComPausas} `.split(SEPARADORES).filter((parte, indice) => indice % 2 === 0).map((parte) => parte.trim()).filter(Boolean);
    const trechos = [];
    for (const parte of partes) {
      const { objetos, profissoes } = acharObjetos(parte);
      if ((objetos.length || profissoes.length) || !trechos.length) trechos.push(parte);
      else trechos[trechos.length - 1] += ` ${parte}`;
    }
    const itens = [];
    for (const trecho of trechos) {
      const item = resolverTrecho(trecho);
      if (!item) continue;
      const repetido = itens.find((outro) => (item.problemaId && outro.problemaId === item.problemaId)
        || (!item.problemaId && !outro.problemaId && outro.categoria === item.categoria && String(outro.opcoes) === String(item.opcoes)));
      if (!repetido) itens.push({ ...item, trecho });
    }
    // Se algum trecho tem objeto, sintomas soltos de outros trechos não viram problema próprio.
    if (itens.some((item) => item.objetos.length)) {
      for (let indice = itens.length - 1; indice >= 0; indice -= 1) {
        if (!itens[indice].objetos.length && !itens[indice].profissoes.length) itens.splice(indice, 1);
      }
    }
    // Uma profissão sozinha num trecho só completa o trecho vizinho com problema.
    const comProblema = itens.filter((item) => item.problemaId || item.opcoes);
    if (comProblema.length && comProblema.length < itens.length) {
      return comProblema.map((item) => item);
    }
    return itens;
  }

  // Compatível com a v2: um único problema, a partir do texto sem pausas.
  function extrairProblema(texto) {
    const [item] = extrairProblemas(texto);
    const resultado = { categoria: null, problemaId: null, ambiguo: null, servicoTermo: false };
    if (!item) return { ...resultado, servicoTermo: acharObjetos(texto).objetos.length > 0 };
    return { categoria: item.categoria, problemaId: item.problemaId, ambiguo: item.opcoes ? item.opcoes.join("|") : null, servicoTermo: item.servicoTermo };
  }

  // Tomada, interruptor, fio ou plugue esquentando ou derretendo: orientação de segurança e prioridade (10.3).
  const AQUECENDO = /\b(derret\w*|(tomada|tomadas|interruptor|fio|fios|fiacao|plugue|benjamim|extensao)\b.{0,25}\b(esquent\w*|quente|quentes|escurecid\w*|preta|pretas)|(esquent\w*|quente|quentes)\b.{0,25}\b(tomada|tomadas|interruptor|fio|fios|fiacao|plugue|benjamim|extensao))\b/;

  // Códigos de detalhe guardados no pedido (nunca texto livre).
  function extrairDetalhes(texto) {
    const detalhes = [];
    const lugar = lugarDe(texto);
    if (lugar) detalhes.push(`lugar:${lugar}`);
    if (/\b(sem parar|jorrando|nao para de (escorrer|vazar)|escorrendo muito|alagando|estour\w*)\b/.test(texto)) detalhes.push("sem_parar");
    else if (sintomasDe(texto).has("pingar")) detalhes.push("pingando");
    if (/\b(casa toda|casa inteira|toda a casa|a casa toda|apartamento todo|tudo apagou|tudo sem (luz|energia))\b/.test(texto)) detalhes.push("casa_toda");
    else if (/\bso (nesse|neste|esse|este|um|uma|essa|nessa) (ponto|lugar|tomada|interruptor|comodo)\b|\bso (essa|esta|ela|ele|aqui)\b/.test(texto)) detalhes.push("um_ponto");
    if (/\b(mancha|manchas|manchada|manchado|umidade|umida|umido|infiltracao|mofo|bolor)\b/.test(texto) && !detalhes.includes("sem_parar")) detalhes.push("umidade");
    if (AQUECENDO.test(texto) && !/\bnao (esta )?esquent\w*\b/.test(texto)) detalhes.push("aquecendo");
    if (/\b(de novo|voltou a|outra vez|novamente|sempre volta)\b/.test(texto)) detalhes.push("recorrente");
    if (/\bja (tenho|comprei)\b/.test(texto)) detalhes.push("material_comprado");
    return detalhes;
  }

  const INSTALACAO = /\b(instal\w*|colocar|coloca|montar|montagem|monta|pendurar|fixar|furar|novo|nova)\b/;
  const TROCA = /\b(troc\w*|substitu\w*)\b/;
  const REPARO = /\b(consert\w*|arrum\w*|repar\w*|quebr\w*|queim\w*|vaza\w*|pinga\w*|entup\w*|solt\w*|estrag\w*|nao (funciona|acende|liga|esquenta|fecha|abre|para)|parou|desarm\w*|caindo|cai|arrastando|emperr\w*|rangendo|torto|torta|estour\w*|escorr\w*|sem energia|sem luz)\b/;
  const DIAGNOSTICO = /\b(nao sei (o que|qual|porque|por que|direito|o motivo)|descobrir|diagnostic\w*|verificar|dar uma olhada|ver o que (e|tem|esta))\b/;

  function extrairTipo(texto, problemaId) {
    if (DIAGNOSTICO.test(texto)) return "diagnostico";
    if (INSTALACAO.test(texto) && !/\b(quebr\w*|queim\w*|vaza\w*|solt\w*|nao funciona)\b/.test(texto)) return "instalacao";
    if (TROCA.test(texto)) return "troca";
    if (REPARO.test(texto)) return "reparo";
    const problema = problemaId && catalogo.problema(problemaId);
    return problema ? problema.tipo : null;
  }

  const TERMOS_BAIRROS = (() => {
    const lista = [];
    for (const id of catalogo.ordemRegioes) {
      for (const bairro of catalogo.regioes[id].bairros) lista.push({ id, termo: normalizar(bairro) });
    }
    return lista.sort((a, b) => b.termo.length - a.termo.length);
  })();
  const CIDADES = [...catalogo.cidades].sort((a, b) => b.length - a.length);

  /*
   * Lê o lugar citado (seção 10.4). Devolve { texto, regiao, foraDaArea }:
   * o texto sai com o bairro trocado pela região e sem a cidade, para que
   * "Jardim do Lago" não vire jardinagem nem "Caxias do Sul" vire Zona Sul.
   */
  function lerLugar(texto) {
    let resto = ` ${texto} `;
    let foraDaArea = null;
    for (const cidade of CIDADES) {
      if (resto.includes(` ${cidade} `)) {
        if (!foraDaArea) foraDaArea = { tipo: "cidade", nome: null };
        resto = resto.split(` ${cidade} `).join(" ");
      }
    }
    let regiaoBairro = null;
    for (const { id, termo } of TERMOS_BAIRROS) {
      if (resto.includes(` ${termo} `)) {
        regiaoBairro = regiaoBairro === null || regiaoBairro === id ? id : "varias";
        resto = resto.split(` ${termo} `).join(` ${catalogo.regioes[id].sinonimos[0]} `);
      }
    }
    if (!foraDaArea) {
      for (const item of catalogo.regioesInexistentes) {
        const termo = item.termos.find((candidato) => resto.includes(` ${candidato} `));
        if (termo) {
          foraDaArea = { tipo: "regiao", nome: item.nome };
          resto = resto.split(` ${termo} `).join(" ");
          break;
        }
      }
    }
    const limpo = resto.replace(/\s+/g, " ").trim();
    const regiao = foraDaArea && foraDaArea.tipo === "cidade" ? null : extrairRegiao(limpo);
    return { texto: limpo, regiao, foraDaArea };
  }

  function extrairRegiao(texto) {
    const opcoes = [];
    for (const id of catalogo.ordemRegioes) {
      for (const sinonimo of catalogo.regioes[id].sinonimos) opcoes.push({ id, sinonimo });
    }
    opcoes.sort((a, b) => b.sinonimo.length - a.sinonimo.length);
    const encontradas = new Set();
    let resto = ` ${texto} `;
    for (const { id, sinonimo } of opcoes) {
      if (resto.includes(` ${sinonimo} `)) {
        encontradas.add(id);
        resto = resto.split(` ${sinonimo} `).join("  ");
      }
    }
    return encontradas.size === 1 ? [...encontradas][0] : null;
  }

  const DIAS_SEMANA = [
    { dia: 0, termos: ["domingo", "dom"] },
    { dia: 1, termos: ["segunda feira", "segunda", "seg"] },
    { dia: 2, termos: ["terca feira", "terca", "ter"] },
    { dia: 3, termos: ["quarta feira", "quarta", "qua"] },
    { dia: 4, termos: ["quinta feira", "quinta", "qui"] },
    { dia: 5, termos: ["sexta feira", "sexta", "sex"] },
    { dia: 6, termos: ["sabado", "sab"] },
  ];
  const ORDINAIS = new Set(["segunda", "quarta", "quinta", "sexta"]);
  const MARCA_DIA = /^(feira|de manha|pela manha|a tarde|de tarde|cedo|cedinho|as \d|a partir|depois|antes|que vem|agora|de noite|a noite|dia \d|\d|qualquer hora)/;

  function proximoDiaDaSemana(hoje, alvo) {
    const atual = clock.diaDaSemana(hoje);
    return clock.somarDias(hoje, (alvo - atual + 7) % 7);
  }

  function extrairDia(texto, agora) {
    const hoje = clock.chaveDia(agora);
    const dias = new Set();
    let resto = ` ${texto} `;
    const tirar = (termo) => { resto = resto.split(` ${termo} `).join("  "); };

    if (/\bdepois de amanha\b/.test(texto)) {
      dias.add(clock.somarDias(hoje, 2));
      tirar("depois de amanha");
    }
    if (contem(resto.trim(), "amanha")) dias.add(clock.somarDias(hoje, 1));
    if (contem(resto.trim(), "hoje")) dias.add(hoje);
    if (/\b(fim de semana|final de semana|fds)\b/.test(texto)) dias.add(proximoDiaDaSemana(hoje, 6));
    if (/\b(semana que vem|proxima semana)\b/.test(texto) && !dias.size) {
      dias.add(clock.somarDias(hoje, ((8 - clock.diaDaSemana(hoje)) % 7) || 7));
    }

    for (const { dia, termos } of DIAS_SEMANA) {
      for (const termo of termos) {
        const padrao = new RegExp(`(^| )(\\w+ )?${termo}( (.*))?$`);
        const partes = padrao.exec(resto.replace(/\s+/g, " ").trim());
        if (!partes) continue;
        const antes = (partes[2] || "").trim();
        const depois = (partes[4] || "").trim();
        if (termo === "ter" && !["na", "ate", "pra", "para", "dia"].includes(antes)) continue;
        if (termo.length <= 3 && termo !== "ter" && !["na", "no", "ate", "pra", "para", "dia", "de", "nesta", "nessa", "proxima", "proximo"].includes(antes) && !MARCA_DIA.test(depois) && resto.trim() !== termo) continue;
        if (ORDINAIS.has(termo) && ["a", "o"].includes(antes) && !MARCA_DIA.test(depois)) continue;
        if (ORDINAIS.has(termo) && /^(opcao|pessoa|profissional|da lista)/.test(depois)) continue;
        dias.add(proximoDiaDaSemana(hoje, dia));
        break;
      }
    }

    const data = /\b(\d{1,2})_(\d{1,2})\b/.exec(texto);
    if (data) {
      const dia = Number(data[1]);
      const mes = Number(data[2]);
      const [ano] = hoje.split("-").map(Number);
      let chave = `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
      if (mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31 && clock.chaveDia(clock.dataDaChave(chave)) === chave) {
        if (chave < hoje) chave = `${ano + 1}${chave.slice(4)}`;
        dias.add(chave);
      }
    }
    const diaMes = /\bdia (\d{1,2})\b(?! h| horas| da )/.exec(texto);
    if (diaMes && !data) {
      const numero = Number(diaMes[1]);
      const [ano, mes] = hoje.split("-").map(Number);
      for (let incremento = 0; incremento < 2; incremento += 1) {
        const data2 = new Date(ano, mes - 1 + incremento, numero);
        if (data2.getDate() !== numero) continue;
        const chave = clock.chaveDia(data2.getTime());
        if (chave >= hoje) {
          dias.add(chave);
          break;
        }
      }
    }
    return dias.size === 1 ? [...dias][0] : null;
  }

  function horaValida(hora, minuto = 0) {
    return hora >= 0 && hora <= 23 && minuto >= 0 && minuto <= 59;
  }

  function formatarHora(hora, minuto = 0) {
    return `${String(hora).padStart(2, "0")}:${String(minuto).padStart(2, "0")}`;
  }

  // Interpreta "16", "16h30", "4 da tarde", "10 e meia", "meio dia". Sem período, 1 a 7 vira tarde.
  function lerHora(trecho) {
    if (/^meio dia( e meia)?/.test(trecho)) return trecho.includes("e meia") ? "12:30" : "12:00";
    const partes = /^(\d{1,2})(?:h(\d{2})?| horas?| hrs?)?(?: e (meia|\d{2}))?(?: (da|de) (manha|tarde|noite))?/.exec(trecho);
    if (!partes) return null;
    let hora = Number(partes[1]);
    let minuto = partes[2] ? Number(partes[2]) : 0;
    if (partes[3]) minuto = partes[3] === "meia" ? 30 : Number(partes[3]);
    const periodo = partes[5];
    if ((periodo === "tarde" || periodo === "noite") && hora < 12) hora += 12;
    if (!periodo && hora >= 1 && hora <= 7) hora += 12;
    if (!horaValida(hora, minuto)) return null;
    return formatarHora(hora, minuto);
  }

  const HORA = "(\\d{1,2}(?:h\\d{2}|h)?(?: horas?)?(?: e (?:meia|\\d{2}))?(?: d[ae] (?:manha|tarde|noite))?|meio dia(?: e meia)?)";
  const RE_DEPOIS = new RegExp(`\\b(?:depois|apos|a partir)(?: d[ae]s?| das| de| do)? ${HORA}`);
  const RE_ANTES = new RegExp(`\\b(?:antes|ate)(?: d[ae]s?| das| de| do| as)? ${HORA}`);
  const RE_EXATO = new RegExp(`\\b(?:as |pras |para as |umas |la pelas |pelas |por volta d[ae]s? |lá pelas )${HORA}\\b`);
  const RE_SOLTO = /\b(\d{1,2}h\d{2}|\d{1,2}h|\d{1,2} horas|\d{1,2} d[ae] (?:manha|tarde|noite)|meio dia(?: e meia)?)\b/;

  function extrairHorarios(texto) {
    const resultado = {};
    let resto = texto;
    if (/\b(depois|apos) (do|o) almoco\b/.test(resto)) {
      resultado.depoisDe = "13:00";
      resto = resto.replace(/\b(depois|apos) (do|o) almoco\b/, " ");
    }
    if (/\b(fim|final) da tarde\b/.test(resto)) {
      resultado.depoisDe = "16:00";
      resto = resto.replace(/\b(fim|final) da tarde\b/, " tarde ");
    }
    if (/\bantes do almoco\b/.test(resto)) {
      resultado.antesDe = "12:00";
      resto = resto.replace(/\bantes do almoco\b/, " ");
    }
    const depois = RE_DEPOIS.exec(resto);
    if (depois) {
      const hora = lerHora(depois[1]);
      if (hora) resultado.depoisDe = hora;
      resto = resto.replace(depois[0], " ");
    }
    const antes = RE_ANTES.exec(resto);
    if (antes) {
      const hora = lerHora(antes[1]);
      if (hora) resultado.antesDe = hora;
      resto = resto.replace(antes[0], " ");
    }
    const exato = RE_EXATO.exec(resto) || RE_SOLTO.exec(resto);
    if (exato) {
      const hora = lerHora(exato[1]);
      if (hora) resultado.horario = hora;
    }
    return resultado;
  }

  function extrairPeriodo(texto) {
    const limpo = texto.replace(/\b(boa tarde|boa noite|bom dia|mais tarde|mais cedo|o quanto antes)\b/g, " ");
    const manha = /\b(de manha|pela manha|manha|cedo|cedinho|manhazinha|antes do almoco|parte da manha)\b/.test(limpo);
    const tarde = /\b(a tarde|de tarde|pela tarde|tarde|tardinha|depois do almoco|apos o almoco|parte da tarde)\b/.test(limpo);
    const noite = /\b(a noite|de noite|noite|noitinha)\b/.test(limpo);
    const total = [manha, tarde, noite].filter(Boolean).length;
    if (total !== 1) return null;
    if (manha) return "manha";
    if (tarde) return "tarde";
    return "noite";
  }

  const MARCA_CONTRADICAO = /\b(?:mas|porem|alias|quer dizer|ou melhor|melhor|pensando bem|na verdade|na real)\b/;
  const CAMPOS_HORA = ["periodo", "horario", "depoisDe", "antesDe"];

  function temAlgo(preferencia) {
    return Object.keys(preferencia).some((campo) => campo !== "alternativas");
  }

  // Junta as partes de uma frase com contradição: cada campo citado depois vence o de antes.
  function juntarContradicao(partes) {
    const final = {};
    for (const parte of partes) {
      if (!temAlgo(parte)) continue;
      if (parte.dia) final.dia = parte.dia;
      if (CAMPOS_HORA.some((campo) => parte[campo])) {
        for (const campo of CAMPOS_HORA) delete final[campo];
        for (const campo of CAMPOS_HORA) if (parte[campo]) final[campo] = parte[campo];
      }
    }
    return final;
  }

  // Preferência de quando, com contradições resolvidas e alternativas ("sábado de manhã ou depois das 17h").
  function extrairPreferencia(texto, agora, config) {
    const lados = texto.split(/ ou (?!melhor\b)/).map((lado) => lerContradicao(lado, agora, config));
    const comDados = lados.filter(temAlgo);
    if (comDados.length >= 2) return { ...comDados[0], alternativas: comDados.slice(0, 3).map((item) => ({ ...item })) };
    return lerContradicao(texto, agora, config);
  }

  function lerContradicao(texto, agora, config) {
    const partes = texto.split(MARCA_CONTRADICAO);
    if (partes.length < 2) return lerPreferencia(texto, agora, config);
    return juntarContradicao(partes.map((parte) => lerPreferencia(parte, agora, config)));
  }

  function lerPreferencia(texto, agora, config) {
    const preferencia = {};
    const dia = extrairDia(texto, agora);
    if (dia) preferencia.dia = dia;
    const horarios = extrairHorarios(texto);
    Object.assign(preferencia, horarios);
    const periodo = extrairPeriodo(texto.replace(/\b(\d{1,2}) d[ae] (manha|tarde|noite)\b/g, " $1 "));
    if (periodo) preferencia.periodo = periodo;
    else if (horarios.horario || horarios.depoisDe || horarios.antesDe) {
      const periodos = config ? config.PERIODOS : { manha: { inicio: "08:00", fim: "12:00" }, tarde: { inicio: "13:00", fim: "18:00" } };
      const minutos = (hora) => clock.minutos(hora);
      const dentro = (hora) => Object.keys(periodos).find((id) => minutos(hora) >= minutos(periodos[id].inicio) && minutos(hora) < minutos(periodos[id].fim));
      if (horarios.horario) {
        preferencia.periodo = dentro(horarios.horario) || (minutos(horarios.horario) >= 18 * 60 ? "noite" : null);
        if (!preferencia.periodo) delete preferencia.periodo;
      } else if (horarios.depoisDe && minutos(horarios.depoisDe) >= 13 * 60) {
        preferencia.periodo = minutos(horarios.depoisDe) >= 18 * 60 ? "noite" : "tarde";
      } else if (horarios.antesDe && minutos(horarios.antesDe) <= 12 * 60) {
        preferencia.periodo = "manha";
      }
    }
    return preferencia;
  }

  // "urgente" só por expressão explícita (B1); "não é urgente" vale como "normal".
  function extrairUrgencia(texto) {
    if (/\b(nao (e|esta|tem|precisa ser) urgente|sem pressa|nao (tenho|tem) pressa|nao e urgencia|pode agendar|pode ser (outro dia|depois)|com calma|nao precisa ser (hoje|agora|ja))\b/.test(texto)) return "normal";
    if (catalogo.urgenciaExplicita.test(texto)) return "urgente";
    return null;
  }

  const ORDENS = [
    { indice: 0, teste: /\b(a primeira|o primeiro|primeira opcao|primeiro da lista|primeira da lista|opcao 1|numero 1|a 1|o 1|1a|1o|a de cima)\b|^(primeira|primeiro|1)$/ },
    { indice: 1, teste: /\b(a segunda|o segundo|segunda opcao|segundo da lista|segunda da lista|opcao 2|numero 2|a 2|o 2|2a|2o|a do meio|o do meio)\b|^(segunda|segundo|2)$/ },
    { indice: 2, teste: /\b(a terceira|o terceiro|terceira opcao|terceiro da lista|terceira da lista|opcao 3|numero 3|a 3|o 3|3a|3o)\b|^(terceira|terceiro|3)$/ },
    { indice: -1, teste: /\b(a ultima|o ultimo|ultima opcao)\b/ },
  ];

  function nomesCitados(texto, lista = profissionais.lista) {
    const nomes = [];
    for (const pessoa of lista) {
      const nome = normalizar(pessoa.nome);
      const primeiro = nome.split(" ")[0];
      if (contem(texto, nome) || contem(texto, primeiro)) nomes.push(pessoa.id);
    }
    return nomes;
  }

  function extrairEscolha(texto, lista) {
    const nomes = nomesCitados(texto, lista);
    if (nomes.length) return { ids: nomes };
    if (/\b(mais cedo|mais rapido|primeiro horario|horario mais cedo|que vem antes|chega antes)\b/.test(texto)) return { criterio: "cedo" };
    if (/\b(mais barat\w*|mais em conta|menor preco|menor valor|mais economic\w*)\b/.test(texto)) return { criterio: "barato" };
    if (/\b(melhor avaliad\w*|mais bem avaliad\w*|melhor nota|maior nota|mais estrelas|melhor de todos|o melhor|a melhor)\b/.test(texto)) return { criterio: "avaliacao" };
    if (/\b(mais experien\w*|mais anos|mais tempo de (servico|experiencia))\b/.test(texto)) return { criterio: "experiencia" };
    for (const { indice, teste } of ORDENS) if (teste.test(texto)) return { indice };
    return null;
  }

  const CORRECAO = /\b(na verdade|na real|quer dizer|nao e(?! urgent)|muda (pra|para|o|a)|mudar (pra|para|o|a|de)|mudei|troca (pra|para|o|a)|trocar (pra|para|o dia|a data|o horario|a regiao)|prefiro|melhor (seria|ser)|corrig\w*|altera\w*|em vez de|ao inves|errei|me enganei|quis dizer|digo|ops|opa|foi mal|desculpa|remarc\w*|reagend\w*|pode ser (na|no|em|as|amanha|hoje|sexta|segunda|terca|quarta|quinta|sabado)|passa (pra|para)|deixa (pra|para))\b/;
  const INTERROGATIVA = /^(como|quanto|quanta|qual|quais|quando|onde|quem|porque|por que|tem|pode|posso|sera|voces|e ai|e se|da pra|da para|consegue|existe|aceita|atende|faz|fazem|vem|vai)\b/;

  function extrair(texto, agora, config, lista) {
    const problema = extrairProblema(texto);
    return {
      categoria: problema.categoria,
      problemaId: problema.problemaId,
      ambiguo: problema.ambiguo,
      servicoTermo: problema.servicoTermo,
      tipo: problema.servicoTermo ? extrairTipo(texto, problema.problemaId) : null,
      urgencia: extrairUrgencia(texto),
      sinal: catalogo.sinaisUrgencia.test(texto),
      regiao: extrairRegiao(texto),
      preferencia: extrairPreferencia(texto, agora, config),
      escolha: extrairEscolha(texto, lista),
      correcao: CORRECAO.test(texto),
    };
  }

  // ---------- Padrões de intenção ----------

  const PADROES = {
    cancelar: /\b(cancelar|cancela|cancele|cancelo|cancelamento|desisto|desistir|desisti|nao quero mais|esquece|esquecer|deixa pra la|nao preciso mais)\b/,
    naoCancelar: /\b(nao (quero|precisa|vou|pode|e pra|e para) cancel\w*|nao cancel\w*|sem cancelar|cancelar edicao)\b/,
    trocar: /\b((trocar|troca|mudar|muda|outro|outra|outros|outras) (de |o |a |por )?(um |uma )?(profissional|profissionais|prestador|pessoa|encanador|encanadora|eletricista|tecnico|tecnica)|nao quero (ela|ele|esse profissional|essa profissional|essa pessoa)|quero outra pessoa|quero outro profissional|escolher outr[ao]|ver outr[ao]s (profissionais|opcoes|pessoas)|outras opcoes|outras pessoas)\b/,
    alterar: /\b(remarc\w*|reagend\w*|mudar (o|a) (dia|horario|data|hora|regiao|servico|periodo|pedido)|trocar (o|a) (dia|horario|data|hora|periodo|regiao)|outro (dia|horario)|outra (data|hora)|alterar (o|a)? ?(pedido|dia|horario|data)?|mudar (o )?pedido|corrigir|quero mudar|quero alterar|quero trocar o dia)\b/,
    status: /\b(e ai|ela respondeu|ele respondeu|respondeu|ja respondeu|como esta (o )?(meu )?pedido|como anda|status|situacao|alguma (novidade|resposta)|ja (aceitou|confirmou|tem resposta)|cade|tem novidade|novidades|em que pe|esta confirmado|foi confirmado|esta marcado|foi aceito|meu pedido|esta pendente|o que (esta|falta) pendente|o que falta|horario (esta )?garantido)\b/,
    comoFunciona: /\b(como funciona|como e que funciona|como que funciona|como voce funciona|como isso funciona|como (e|seria) o processo|o que voce faz|o que e (o )?seu ze|quem e voce|quem e o seu ze|como usa|como (eu )?(uso|faco)|explica (como|melhor)|me explica|e seguro usar|como contrato)\b/,
    maisBarato: /\b(mais barat\w*|mais em conta|menor preco|mais economic\w*)\b/,
    preco: /\b(quanto custa|quanto (e|fica|sai|vai ficar|vai sair|vai custar|vai dar|cobra|cobram|cobrar|seria)|qual (e )?(o )?(valor|preco|custo)|preco|precos|valores|custa|custar|custo|caro|cobra|cobram|pagar|pago|taxa|gratis|de graca|tem custo)\b/,
    novo: /\b(outro servico|outro pedido|novo pedido|pedido novo|mais um (servico|pedido)|tambem preciso|outro problema|pedir outro|pedir mais|novo servico|abrir (um )?(novo|outro))\b/,
    humano: /\b(falar com (alguem|(o |a |um |uma )?(atendente|humano|pessoa|suporte|gerente|responsavel))|atendimento humano|pessoa de verdade|atendente humano|(preciso|quero|tem) (de )?(um |uma )?(atendente|humano)|e (um )?robo|voce e (um )?robo|e uma pessoa)\b/,
    naoHumano: /\bnao (quero|preciso|desejo|gostaria de) (falar|atendente)/,
    saudacao: /^(oi|ola|opa|eai|e ai|bom dia|boa tarde|boa noite|hey|hello|salve|tudo bem|tudo bom|oi tudo bem|ola tudo bem|ei)( (seu ze|ze|tudo bem|tudo bom|como vai|bom dia|boa tarde|boa noite))*( preciso de (uma )?ajuda| pode me ajudar| me ajuda| voce pode me ajudar)?$|^(preciso de (uma )?ajuda|pode me ajudar|me ajuda|ajuda|voce pode me ajudar|socorro)$/,
    agradecimento: /\b(obrigad\w*|valeu|brigad\w*|agradeco|grato|grata|muito obrigado|thanks)\b/,
    despedida: /\b(tchau|ate mais|ate logo|falou|flw|ate a proxima|bye|ate breve)\b/,
    seguro: /\b(ja (esta|estamos|estou) (seguro|segura|seguros|fora)|esta seguro|esta segura|estamos seguros|estamos seguras|estou seguro|estou segura|ja saimos|ja sai|local seguro|ja esta tudo bem|ja passou|ja resolveu|ja controlamos|bombeiros ja|ja ligamos|ja liguei|ja e seguro|seguro agora|tudo seguro|ja seguro)\b|^seguro$/,
    sim: /^(sim|pode|pode sim|isso|isso mesmo|claro|ok|okay|oks|certo|confirmo|confirmar|confirma|beleza|fechado|bora|vamos|manda|pode mandar|pode enviar|enviar|envia|pode confirmar|serve|perfeito|exato|uhum|aham|quero|quero sim|pode ser|com certeza|show|top|sim por favor|sim pode|ta bom|esta bom|esta otimo|otimo|combinado|positivo|s|continuar)( (por favor|obrigado|obrigada|pode|sim|enviar|confirmar|isso))*$/,
    nao: /^(nao|nao obrigado|nao obrigada|negativo|agora nao|deixa|nao quero|nem|nao precisa|melhor nao|ainda nao|nao por enquanto)( (por enquanto|obrigado|obrigada))?$/,
    pularFoto: /\b(sem (uma )?(foto|imagem)|(nao|nem) (tenho|quero|posso|vou|consigo) (uma |mandar |enviar |anexar |tirar )*(foto|imagem)|pular (a )?(foto|imagem)|prefiro nao (mandar|enviar|anexar)|seguir sem|continuar sem|sem foto|depois mando)\b/,
    naoSei: /^(nao sei|sei la|nao faco ideia|nao tenho certeza)$/,
    historico: /\b(ultimo (servico|pedido)|ultima vez que (eu )?(pedi|chamei|contratei)|o que (foi que )?eu (pedi|contratei|chamei)|quanto (eu )?paguei|meu historico|historico|meus (servicos|pedidos) (anteriores|antigos|concluidos)|servicos que (eu )?(pedi|fiz))\b/,
    minhaConta: /\b(minha conta|meus dados|meus pedidos|meu cadastro|quero me cadastrar(?: como cliente)?$|minhas preferencias|excluir (meus dados|minha conta)|apagar (meus dados|minha conta)|encerrar (a )?sessao|sair da conta)\b/,
    avaliar: /\b(avaliar|quero dar (uma )?nota|dar (uma )?nota|deixar (uma )?avaliacao)\b/,
    detalhes: /\b(me fala (mais )?(da|do|sobre)|fala mais (da|do|sobre)|quem e (a|o)|mais sobre (a|o)|conta mais (da|do|sobre)|qual (tem|e o|e a) mais experien\w*|quem tem mais experien\w*)\b/,
    perguntaServico: /^(voces|vcs|voce|tem|atende|atendem|faz|fazem|trabalham com|tem alguem (que|pra|para))\b.*\b(faz|fazem|atende|atendem|trabalham|conserta|consertam|instala|instalam|tem)\b|^(voces|voce) (fazem|faz|atendem|atende|consertam|instalam|trabalham)\b/,
    comissao: /\b(comissao|quanto (voces|o seu ze) (ganha|cobra|fica)|taxa do seu ze)\b/,
    planoPro: /\b(plano|assinatura|assinar|(?:o|do|com o|sobre o) pro)\b/,
    perguntaConfianca: /\b(de confianca|confiavel|confiaveis|confiar|da pra confiar|sao seguros|e seguro (contratar|chamar|deixar)|como (voces )?(escolhem|selecionam|indicam|sabem)|quem (sao|e) (esses|essas|os|as) (profissionais|pessoas)|sao verificad\w*|verificam|checam|antecedentes|quem vem aqui)\b/,
    perguntaTempo: /\b(quanto tempo (demora|leva|eles levam|pra responder|para responder)|demora\w* (pra|para|a) (responder|aceitar|confirmar)|em quanto tempo|tempo de resposta|respondem rapido|eles respondem)\b/,
    perguntaPagamento: /\b(como (eu )?(pago|vou pagar|faco o pagamento|e o pagamento)|forma\w* de pagamento|pix|cartao|boleto|tem que pagar|tenho que pagar|preciso pagar|pagar alguma coisa|pago (pra|para) pedir|e gratis|e de graca|cobra (pra|para) pedir|pagamento)\b/,
    perguntaCobertura: /\b((quais|que) (regioes|bairros|lugares|cidades|zonas)|onde (voces )?(atendem|funciona|trabalham)|atend\w* (a |na |no |em )?(minha |toda a )?(regiao|cidade|bairro|zona)|voces (vem|vao|chegam) (ate|aqui|na|no|em))\b/,
    recomendacao: /\b((qual|quem) (voce )?(recomenda|indica|sugere|escolheria)|qual (e )?(o|a) melhor|quem (e )?(o|a) melhor|(ela|ele) e bo[am]|e bo[am]|e bom mesmo|e boa mesmo|vale a pena|o que voce acha (dela|dele|deles))\b/,
    pedidosNovos: /\b((tenho|tem|chegou|chegaram|ha|algum|alguma|novo|nova|novos) (algum |alguma |um |uns |novo |nova )?(pedido|pedidos|servico|servicos|trabalho|chamado|cliente)s?|pedidos? (novo|novos|pra mim|para mim|pendente\w*))\b/,
    ganhos: /\b(meus ganhos|quanto (eu )?ganhei|ganhos|quanto recebi|meu faturamento)\b/,
    agenda: /\b(minha agenda|meus horarios|agenda)\b/,
    cadastroProfissional: /\b(quero (trabalhar|ser profissional|atender|receber pedidos)|trabalhar (?:com voces|pel[oa] seu ze)|(?:ser|virar) (?:um[a]? )?(?:prestador[a]?(?: de servicos)?|profissional parceir[oa])|(?:oferecer|prestar|divulgar) (?:os |meus |os meus )?servicos|(?:cadastrar|cadastro) como (?:prestador|profissional)|sou (eletricista|encanador\w*|montador\w*|marceneir[oa]|profissional)(?!.*\b(?:preciso|procuro|contratar)\b))\b/,
  };

  function ehPergunta(original, texto) {
    return /\?\s*$/.test(String(original ?? "").trim()) || INTERROGATIVA.test(texto);
  }

  // Intenções que valem em qualquer etapa (sem emergência: ela fica nas regras de risco).
  function intencaoGlobal(texto, campos) {
    if (PADROES.cancelar.test(texto) && !PADROES.naoCancelar.test(texto)) return { nome: "cancelar" };
    if (PADROES.trocar.test(texto)) return { nome: "trocar_profissional" };
    const temCampos = Boolean(campos.regiao || campos.categoria || Object.keys(campos.preferencia).length || campos.urgencia);
    if (PADROES.alterar.test(texto) || (campos.correcao && temCampos)) return { nome: "alterar" };
    if (PADROES.status.test(texto) && !campos.servicoTermo) return { nome: "status" };
    if (PADROES.comoFunciona.test(texto)) return { nome: "como_funciona" };
    if (PADROES.maisBarato.test(texto) && (/^(tem|algum|alguem|existe|nao tem|e |ha )/.test(texto) || /\?/.test(texto) || texto.split(" ").length > 4)) return { nome: "mais_barato" };
    if (PADROES.preco.test(texto) && !campos.servicoTermo) return { nome: "preco" };
    if (/\b(quanto (custa|sai|fica|vai custar|vai sair|vai ficar|vai dar|cobra\w*|e)|qual (e )?(o )?(valor|preco|custo))\b/.test(texto) && campos.servicoTermo
      && !campos.regiao && !Object.keys(campos.preferencia).filter((campo) => campo !== "alternativas").length) return { nome: "preco" };
    if (PADROES.novo.test(texto)) return { nome: "novo_pedido" };
    if (PADROES.humano.test(texto) && !PADROES.naoHumano.test(texto)) return { nome: "humano" };
    if (!campos.servicoTermo) {
      const naoAtendido = catalogo.naoAtendidos.find((item) => item.termo.test(texto));
      if (naoAtendido) return { nome: "nao_atendido", servico: naoAtendido.nome };
    }
    if (PADROES.saudacao.test(texto)) return { nome: "saudacao" };
    const curto = texto.split(" ").length <= 5 && !campos.servicoTermo;
    if (PADROES.agradecimento.test(texto) && curto) return { nome: "agradecimento" };
    if (PADROES.despedida.test(texto) && curto) return { nome: "despedida" };
    return null;
  }

  // Valor em reais, com até dois centavos decimais ("R$ 200", "200 reais").
  function lerValor(original) {
    const texto = String(original ?? "").replace(/\s/g, "");
    const partes = /^(?:r\$)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?(?:reais|real)?$/i.exec(texto);
    if (!partes) return null;
    return Number(`${partes[1].replace(/\./g, "")}.${partes[2] || "0"}`);
  }

  // O preço sozinho não indica se a pessoa está oferecendo ou perguntando.
  function consultaComercial(normal) {
    if (/\b(feriados?|data especial)\b/.test(normal) && /\b(atende\w*|atendimento|dispon\w*|acrescimo|custa|cobr\w*|sera|cai|e)\b/.test(normal)) return { tipo: "data" };
    const rubricas = [];
    if (/\b(materia(?:l|is)|pecas?|insumos?)\b/.test(normal)) rubricas.push("materiais");
    if (/\b(deslocamento|transporte|viagem)\b/.test(normal)) rubricas.push("deslocamento");
    if ((rubricas.length && /\b(inclu\w*|contem|considera\w*|cobr\w*|quanto|custa\w*|a parte|por fora|compreende)\b/.test(normal))
        || /\b(explic\w*|esclarec\w*|detalh\w*|composicao)\b.*\b(preco|valor|orcamento)\b|\bo que (?:esta |vem )?inclus[oa]\b/.test(normal)) return { tipo: "composicao", rubricas };
    if (/\b(descontos?|negoci\w*|car[oa]|mais barat[oa]|(?:melhorar|baixar|reduzir|diminuir)\b.{0,22}\b(?:valor|preco))\b/.test(normal)) {
      return { tipo: /\b(horario|dia|tarde|manha|hora)\b/.test(normal) ? "horario" : "desconto" };
    }
    return null;
  }

  /*
   * Valor proposto num texto já normalizado: "consigo 150", "faz por 160?",
   * "ofereço 150 reais", "pode ser 140". Horas ("às 16", "16h") não contam.
   */
  const PROPOSTA = /\b(orcamento(?: maximo)?(?: e)?(?: de)?|meu limite(?: e)?|proponho|nao aceitar?|consigo|consegue|posso pagar|pago|ofere\w*|oferta|topo|topa|fecha\w*|faz(er)?( por)?|aceita\w* (fazer )?por|pode ser|que tal|por|da pra fazer por)\b[^0-9]{0,12}(?:r\$ ?)?(\d{2,4})(?![0-9]|h\b| ?horas?\b| ?hs?\b)/;
  function valorProposto(normal, original = normal) {
    const literal = original.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const mao = /\b(?:mao de obra|visita de diagnostico)\s*(?:de|por|:|=)?\s*(?:r\$\s*)?(\d{1,4}(?:,\d{1,2})?)(?!\d|[,.]\d)/.exec(literal);
    if (mao) {
      const valor = Number(mao[1].replace(",", "."));
      return valor >= 50 && valor <= 2000 ? valor : null;
    }
    const achado = PROPOSTA.exec(normal);
    if (!achado) return null;
    if (/\b(as|ate as|depois das|antes das)\s+\d/.test(normal.slice(Math.max(0, achado.index - 12), achado.index + achado[0].length))) return null;
    const inteiro = achado.at(-1);
    const fracao = new RegExp(`\\b${inteiro},(\\d{1,2})\\b`).exec(literal);
    const valor = Number(fracao ? `${inteiro}.${fracao[1]}` : inteiro);
    return valor >= 50 && valor <= 2000 ? valor : null;
  }

  // Nota de 1 a 5 ("5", "nota 4", "cinco estrelas").
  function lerNota(texto) {
    const extenso = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5 };
    const partes = /\b(?:nota |dou )?([1-5]|um|uma|dois|duas|tres|quatro|cinco)(?: estrelas?)?\b/.exec(texto);
    if (!partes || !/^(nota |dou )?([1-5]|um|uma|dois|duas|tres|quatro|cinco)( estrelas?)?$|\bnota\b|\bestrelas?\b/.test(texto)) return null;
    return Number(extenso[partes[1]] || partes[1]);
  }

  const nlu = {
    normalizar, normalizarComPausas, semPausas, corrigir, corrigirPalavra, distancia, detectarEmergencia, removerNegacoes,
    acharObjetos, sintomasDe, acoesDe, lugarDe, resolverTrecho, extrairProblemas, extrairProblema, extrairDetalhes, extrairTipo,
    extrairRegiao, lerLugar, extrairDia, extrairHorarios, extrairPeriodo, extrairPreferencia, extrairUrgencia, extrairEscolha, nomesCitados,
    extrair, intencaoGlobal, ehPergunta, lerValor, valorProposto, consultaComercial, lerNota, contem, PADROES, CORRECAO, VOCABULARIO, PAUSA,
  };

  SeuZe.nlu = nlu;
  if (typeof module === "object" && module.exports) module.exports = nlu;
})(globalThis);
