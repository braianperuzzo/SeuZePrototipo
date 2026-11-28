"use strict";

/*
 * Interpretação de mensagens (seções 6.1 e 6.2). Funções puras, sem DOM.
 * normalizar -> corrigir -> intenção global -> extratores.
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
    ta: "esta", tah: "esta", to: "estou", pq: "porque", q: "que", tb: "tambem", tbm: "tambem", blz: "beleza",
    td: "tudo", mto: "muito", msm: "mesmo", n: "nao", obg: "obrigado", obgd: "obrigado", vlw: "valeu",
    pfv: "por favor", pf: "por favor", qdo: "quando", qto: "quanto", qnt: "quanto", cmg: "comigo",
    eh: "e", tô: "estou", agr: "agora", dps: "depois", hrs: "horas", hr: "hora", min: "minutos",
    cm: "com", s: "sim", ss: "sim", sss: "sim", oie: "oi", ola: "ola", tbem: "tambem", entao: "entao",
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
    + "disponivel livre agenda marcar marcado confirmado novidade resposta respondeu aceitou").split(" "));

  // Vocabulário do catálogo usado para corrigir erros de digitação.
  const VOCABULARIO = (() => {
    const palavras = new Set();
    const adicionar = (texto) => texto.split(" ").forEach((palavra) => { if (palavra.length >= 5) palavras.add(palavra); });
    for (const problema of catalogo.problemas) problema.termos.forEach(adicionar);
    for (const categoria of Object.values(catalogo.categorias)) categoria.profissoes.forEach(adicionar);
    ("chuveiro pingando vazando escorrendo gotejando entupido entupida queimado queimada esquenta esquentando instalar "
      + "instalacao consertar conserto arrumar trocar urgente urgencia cancelar profissional eletricista encanador "
      + "amanha manha tarde segunda terca quarta quinta sexta sabado domingo disponivel obrigado funciona descricao "
      + "luminaria interruptor disjuntor prateleira fechadura dobradica torneira descarga registro tomada cortina "
      + "ventilador vazamento infiltracao resistencia problema servico pedido remarcar reagendar confirmar").split(" ").forEach(adicionar);
    return [...palavras];
  })();

  function normalizar(texto) {
    let resultado = String(texto ?? "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/(\d{1,2}):(\d{2})/g, "$1h$2")
      .replace(/(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?/g, "$1_$2")
      .replace(/[^a-z0-9_]+/g, " ")
      .replace(/([a-z])\1{2,}/g, "$1")
      .trim();
    resultado = resultado.split(/\s+/).filter(Boolean).map((palavra) => {
      if (/^o+i+e?$/.test(palavra)) return "oi";
      if (/^(ha|ka|rs|kk)+$/.test(palavra) && palavra.length > 3) return "";
      return Object.prototype.hasOwnProperty.call(ABREVIACOES, palavra) ? ABREVIACOES[palavra] : palavra;
    }).filter(Boolean).join(" ");
    return resultado;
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

  function corrigirPalavra(palavra) {
    if (palavra.length < 5 || /\d/.test(palavra) || COMUNS.has(palavra) || VOCABULARIO.includes(palavra)) return palavra;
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

  function contem(texto, termo) {
    return ` ${texto} `.includes(` ${termo} `);
  }

  // ---------- Emergência ----------

  function detectarEmergencia(texto) {
    for (const item of catalogo.emergencias) {
      if (item.testes.some((teste) => teste.test(texto))) return item.tipo;
    }
    return null;
  }

  // ---------- Extratores ----------

  const GENERICOS = new Set(["luz", "luzes", "vazando", "vaza", "vazou", "vazamento", "suporte", "pendurar", "goteira"]);
  const TERMOS = (() => {
    const lista = [];
    for (const problema of catalogo.problemas) {
      for (const termo of problema.termos) {
        const prioridade = GENERICOS.has(termo) ? 0.5 : problema.prioridade;
        lista.push({ termo, problema, pontos: prioridade * 10 + termo.split(" ").length });
      }
    }
    return lista.sort((a, b) => b.pontos - a.pontos);
  })();

  function categoriasPorProfissao(texto) {
    const encontradas = [];
    for (const id of catalogo.ordemCategorias) {
      if (catalogo.categorias[id].profissoes.some((termo) => contem(texto, termo))) encontradas.push(id);
    }
    return encontradas;
  }

  function extrairProblema(texto) {
    const resultado = { categoria: null, problemaId: null, ambiguo: null, servicoTermo: false };
    const profissoes = categoriasPorProfissao(texto);
    if (contem(texto, "chuveiro") || contem(texto, "chuveiros")) {
      resultado.servicoTermo = true;
      if (catalogo.chuveiro.eletrico.test(texto) || (profissoes.length === 1 && profissoes[0] === "eletricidade")) {
        Object.assign(resultado, { categoria: "eletricidade", problemaId: "chuveiro_eletrico" });
      } else if (catalogo.chuveiro.hidraulico.test(texto) || (profissoes.length === 1 && profissoes[0] === "hidraulica")) {
        Object.assign(resultado, { categoria: "hidraulica", problemaId: "chuveiro_vazando" });
      } else {
        resultado.ambiguo = "chuveiro";
      }
      return resultado;
    }
    const achado = TERMOS.find((item) => contem(texto, item.termo));
    if (achado) {
      resultado.servicoTermo = true;
      resultado.problemaId = achado.problema.id;
      resultado.categoria = achado.problema.categoria;
      if (profissoes.length === 1 && profissoes[0] !== achado.problema.categoria && achado.pontos < 20) {
        resultado.categoria = profissoes[0];
        resultado.problemaId = null;
      }
      return resultado;
    }
    if (profissoes.length === 1) {
      resultado.categoria = profissoes[0];
      resultado.servicoTermo = true;
    } else if (profissoes.length > 1) {
      resultado.servicoTermo = true;
    }
    return resultado;
  }

  const INSTALACAO = /\b(instal\w*|colocar|coloca|montar|montagem|monta|pendurar|fixar|furar|novo|nova)\b/;
  const REPARO = /\b(consert\w*|arrum\w*|repar\w*|quebr\w*|queim\w*|vaza\w*|pinga\w*|entup\w*|solt\w*|estrag\w*|nao (funciona|acende|liga|esquenta|fecha|abre|para)|parou|desarm\w*|caindo|cai|arrastando|emperr\w*|rangendo|torto|torta|troc\w*|estour\w*|escorr\w*|sem energia|sem luz)\b/;
  const DIAGNOSTICO = /\b(nao sei (o que|qual|porque|por que|direito|o motivo)|descobrir|diagnostic\w*|avaliar|avaliacao|verificar|dar uma olhada|ver o que (e|tem|esta))\b/;

  function extrairTipo(texto, problemaId) {
    if (DIAGNOSTICO.test(texto)) return "diagnostico";
    if (INSTALACAO.test(texto) && !/\b(quebr\w*|queim\w*|vaza\w*|solt\w*|nao funciona)\b/.test(texto)) return "instalacao";
    if (REPARO.test(texto)) return "reparo";
    const problema = problemaId && catalogo.problema(problemaId);
    return problema ? problema.tipo : null;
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
  const MARCA_DIA = /^(feira|de manha|pela manha|a tarde|de tarde|cedo|cedinho|as \d|a partir|depois|antes|que vem|agora|de noite|a noite|dia \d|\d)/;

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

  // Interpreta "16", "16h30", "4 da tarde", "10 e meia", "meio dia".
  function lerHora(trecho) {
    if (/^meio dia( e meia)?/.test(trecho)) return trecho.includes("e meia") ? "12:30" : "12:00";
    const partes = /^(\d{1,2})(?:h(\d{2})?| horas?| hrs?)?(?: e (meia|\d{2}))?(?: (da|de) (manha|tarde|noite))?/.exec(trecho);
    if (!partes) return null;
    let hora = Number(partes[1]);
    let minuto = partes[2] ? Number(partes[2]) : 0;
    if (partes[3]) minuto = partes[3] === "meia" ? 30 : Number(partes[3]);
    const periodo = partes[5];
    if ((periodo === "tarde" || periodo === "noite") && hora < 12) hora += 12;
    if (!periodo && hora >= 1 && hora <= 6) hora += 12;
    if (!horaValida(hora, minuto)) return null;
    return formatarHora(hora, minuto);
  }

  function extrairHorarios(texto) {
    const resultado = {};
    let resto = texto;
    const depois = /\b(?:depois|apos|a partir)(?: d[ae]s?| das| de| do)? (\d{1,2}(?:h\d{2}|h)?(?: horas?)?(?: e (?:meia|\d{2}))?(?: d[ae] (?:manha|tarde|noite))?|meio dia)/.exec(resto);
    if (depois) {
      const hora = lerHora(depois[1]);
      if (hora) resultado.depoisDe = hora;
      resto = resto.replace(depois[0], " ");
    }
    const antes = /\b(?:antes|ate)(?: d[ae]s?| das| de| do| as)? (\d{1,2}(?:h\d{2}|h)?(?: horas?)?(?: e (?:meia|\d{2}))?(?: d[ae] (?:manha|tarde|noite))?|meio dia)/.exec(resto);
    if (antes) {
      const hora = lerHora(antes[1]);
      if (hora) resultado.antesDe = hora;
      resto = resto.replace(antes[0], " ");
    }
    const exato = /\b(?:as |pras |para as |umas )(\d{1,2}(?:h\d{2}|h)?(?: horas?)?(?: e (?:meia|\d{2}))?(?: d[ae] (?:manha|tarde|noite))?|meio dia(?: e meia)?)\b/.exec(resto)
      || /\b(\d{1,2}h\d{2}|\d{1,2}h|\d{1,2} horas|\d{1,2} d[ae] (?:manha|tarde|noite)|meio dia(?: e meia)?)\b/.exec(resto);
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

  function extrairPreferencia(texto, agora, config) {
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

  function extrairUrgencia(texto) {
    if (/\b(nao (e|esta|eh|tem) urgente|sem pressa|nao (tenho|tem) pressa|nao e urgencia|pode agendar|pode ser (outro dia|depois)|com calma)\b/.test(texto)) return "normal";
    const limpo = texto.replace(/\bagora (nao|sim|ja|que|e|esta|deu|ficou|vai|faz|parou)\b/g, " ").replace(/\be agora\b/g, " ");
    if (catalogo.urgenciaExplicita.test(limpo)) return "urgente";
    return null;
  }

  const ORDENS = [
    { indice: 0, teste: /\b(a primeira|o primeiro|primeira opcao|primeiro da lista|primeira da lista|opcao 1|numero 1|a 1|o 1|1a|1o|a de cima)\b|^(primeira|primeiro|1)$/ },
    { indice: 1, teste: /\b(a segunda|o segundo|segunda opcao|segundo da lista|segunda da lista|opcao 2|numero 2|a 2|o 2|2a|2o|a do meio|o do meio)\b|^(segunda|segundo|2)$/ },
    { indice: 2, teste: /\b(a terceira|o terceiro|terceira opcao|terceiro da lista|terceira da lista|opcao 3|numero 3|a 3|o 3|3a|3o)\b|^(terceira|terceiro|3)$/ },
    { indice: -1, teste: /\b(a ultima|o ultimo|ultima opcao)\b/ },
  ];

  function extrairEscolha(texto) {
    const nomes = [];
    for (const pessoa of profissionais.lista) {
      const nome = normalizar(pessoa.nome);
      const primeiro = nome.split(" ")[0];
      if (contem(texto, nome) || contem(texto, primeiro)) nomes.push(pessoa.id);
    }
    if (nomes.length) return { ids: nomes };
    if (/\b(mais cedo|mais rapido|primeiro horario|horario mais cedo|que vem antes|chega antes)\b/.test(texto)) return { criterio: "cedo" };
    if (/\b(mais barat\w*|mais em conta|menor preco|menor valor|mais economic\w*)\b/.test(texto)) return { criterio: "barato" };
    if (/\b(melhor avaliad\w*|mais bem avaliad\w*|melhor nota|maior nota|mais estrelas|melhor de todos|o melhor|a melhor)\b/.test(texto)) return { criterio: "avaliacao" };
    for (const { indice, teste } of ORDENS) if (teste.test(texto)) return { indice };
    return null;
  }

  const CORRECAO = /\b(na verdade|nao e(?! urgent)|nao eh(?! urgent)|muda (pra|para|o|a)|mudar (pra|para|o|a|de)|mudei|troca (pra|para|o|a)|trocar (pra|para|o dia|a data|o horario|a regiao)|prefiro|melhor (seria|ser)|corrig\w*|altera\w*|em vez de|ao inves|errei|me enganei|quis dizer|digo|remarc\w*|reagend\w*|pode ser (na|no|em|as|amanha|hoje|sexta|segunda|terca|quarta|quinta|sabado)|passa (pra|para)|deixa (pra|para))\b/;
  const INTERROGATIVA = /^(como|quanto|quanta|qual|quais|quando|onde|quem|porque|por que|tem|pode|posso|sera|voces|e ai|e se|da pra|da para|consegue|existe|aceita|atende|faz|fazem|vem|vai)\b/;

  function extrair(texto, agora, config) {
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
      escolha: extrairEscolha(texto),
      correcao: CORRECAO.test(texto),
    };
  }

  // ---------- Intenções ----------

  const PADROES = {
    cancelar: /\b(cancelar|cancela|cancele|cancelo|cancelamento|desisto|desistir|desisti|nao quero mais|esquece|esquecer|deixa pra la|nao preciso mais)\b/,
    naoCancelar: /\b(nao (quero|precisa|vou|pode|e pra|e para) cancel\w*|nao cancel\w*|sem cancelar|cancelar edicao)\b/,
    trocar: /\b((trocar|troca|mudar|muda|outro|outra|outros|outras) (de |o |a |por )?(um |uma )?(profissional|profissionais|prestador|pessoa|encanador|encanadora|eletricista|tecnico|tecnica)|nao quero (ela|ele|esse profissional|essa profissional|essa pessoa)|quero outra pessoa|quero outro profissional|escolher outr[ao]|ver outr[ao]s (profissionais|opcoes|pessoas)|outras opcoes|outras pessoas)\b/,
    alterar: /\b(remarc\w*|reagend\w*|mudar (o|a) (dia|horario|data|hora|regiao|servico|periodo|pedido)|trocar (o|a) (dia|horario|data|hora|periodo|regiao)|outro (dia|horario)|outra (data|hora)|alterar (o|a)? ?(pedido|dia|horario|data)?|mudar (o )?pedido|corrigir|quero mudar|quero alterar|quero trocar o dia)\b/,
    status: /\b(e ai|ela respondeu|ele respondeu|respondeu|ja respondeu|como esta (o )?(meu )?pedido|como anda|status|situacao|alguma (novidade|resposta)|ja (aceitou|confirmou|tem resposta)|cade|tem novidade|novidades|em que pe|esta confirmado|ta confirmado|foi confirmado|esta marcado|foi aceito|meu pedido)\b/,
    comoFunciona: /\b(como funciona|como e que funciona|como que funciona|como voce funciona|como isso funciona|como (e|seria) o processo|o que voce faz|o que e (o )?seu ze|quem e voce|quem e o seu ze|como usa|como (eu )?(uso|faco)|explica (como|melhor)|me explica|e seguro usar|como contrato)\b/,
    maisBarato: /\b(mais barat\w*|mais em conta|menor preco|mais economic\w*)\b/,
    preco: /\b(quanto custa|quanto (e|fica|sai|vai ficar|vai sair|cobra|cobram|cobrar|seria)|qual (e )?(o )?(valor|preco|custo)|preco|precos|valores|custa|custo|caro|cobra|cobram|pagar|pago|taxa|gratis|de graca|tem custo)\b/,
    novo: /\b(outro servico|outro pedido|novo pedido|pedido novo|mais um (servico|pedido)|outra coisa|tambem preciso|outro problema|pedir outro|pedir mais|novo servico|abrir (um )?(novo|outro))\b/,
    humano: /\b(falar com (alguem|(o |a |um |uma )?(atendente|humano|pessoa|suporte|gerente|responsavel))|atendimento humano|pessoa de verdade|atendente humano|(preciso|quero|tem) (de )?(um |uma )?(atendente|humano)|e (um )?robo|voce e (um )?robo|e uma pessoa)\b/,
    naoHumano: /\bnao (quero|preciso|desejo|gostaria de) (falar|atendente)/,
    saudacao: /^(oi|ola|opa|eai|e ai|bom dia|boa tarde|boa noite|hey|hello|salve|tudo bem|tudo bom|oi tudo bem|ola tudo bem|ei)( (seu ze|ze|tudo bem|tudo bom|como vai|bom dia|boa tarde|boa noite))*( preciso de (uma )?ajuda| pode me ajudar| me ajuda| voce pode me ajudar)?$|^(preciso de (uma )?ajuda|pode me ajudar|me ajuda|ajuda|voce pode me ajudar|socorro)$/,
    agradecimento: /\b(obrigad\w*|valeu|brigad\w*|agradeco|grato|grata|muito obrigado|thanks)\b/,
    despedida: /\b(tchau|ate mais|ate logo|falou|flw|ate a proxima|bye|ate breve)\b/,
    seguro: /\b(ja (esta|estamos|estou) (seguro|segura|seguros|fora)|esta seguro|esta segura|estamos seguros|estamos seguras|estou seguro|estou segura|ja saimos|ja sai|local seguro|ja esta tudo bem|ja passou|ja resolveu|ja controlamos|bombeiros ja|ja ligamos|ja liguei|ja e seguro|seguro agora|tudo seguro|ja seguro)\b|^seguro$/,
    sim: /^(sim|pode|pode sim|isso|isso mesmo|claro|ok|okay|oks|certo|confirmo|confirmar|confirma|beleza|fechado|bora|vamos|manda|pode mandar|pode enviar|enviar|envia|pode confirmar|serve|perfeito|exato|uhum|aham|quero|quero sim|pode ser|com certeza|show|top|sim por favor|sim pode|ta bom|esta bom|esta otimo|otimo|combinado|positivo|s)( (por favor|obrigado|obrigada|pode|sim|enviar|confirmar|isso))*$/,
    nao: /^(nao|nao obrigado|nao obrigada|negativo|agora nao|deixa|nao quero|nem|nao precisa|melhor nao|ainda nao|nao por enquanto)( (por enquanto|obrigado|obrigada))?$/,
    pularFoto: /\b(sem (uma )?(foto|imagem)|(nao|nem) (tenho|quero|posso|vou|consigo) (uma |mandar |enviar |anexar |tirar )*(foto|imagem)|pular (a )?(foto|imagem)|prefiro nao (mandar|enviar|anexar)|seguir sem|continuar sem|sem foto|depois mando)\b/,
    naoSei: /^(nao sei|sei la|nao faco ideia|nao tenho certeza)$/,
  };

  function ehPergunta(original, texto) {
    return /\?\s*$/.test(String(original ?? "").trim()) || INTERROGATIVA.test(texto);
  }

  function intencaoGlobal(texto, campos) {
    const emergencia = detectarEmergencia(texto);
    if (emergencia) return { nome: "emergencia", tipo: emergencia };
    if (PADROES.cancelar.test(texto) && !PADROES.naoCancelar.test(texto)) return { nome: "cancelar" };
    if (PADROES.trocar.test(texto)) return { nome: "trocar_profissional" };
    const temCampos = Boolean(campos.regiao || campos.categoria || Object.keys(campos.preferencia).length || campos.urgencia);
    if (PADROES.alterar.test(texto) || (campos.correcao && temCampos)) return { nome: "alterar" };
    if (PADROES.status.test(texto) && !campos.servicoTermo) return { nome: "status" };
    if (PADROES.comoFunciona.test(texto)) return { nome: "como_funciona" };
    if (PADROES.maisBarato.test(texto) && (/^(tem|algum|alguem|existe|nao tem|e |ha )/.test(texto) || /\?/.test(texto) || texto.split(" ").length > 4)) return { nome: "mais_barato" };
    if (PADROES.preco.test(texto) && !campos.servicoTermo) return { nome: "preco" };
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

  /*
   * Analisa uma mensagem. Devolve { normal, corrigido, intencao, campos, pergunta, palavras }.
   * intencao: emergencia, cancelar, trocar_profissional, alterar, status, como_funciona, mais_barato,
   * preco, novo_pedido, humano, nao_atendido, saudacao, agradecimento, despedida, seguro, sim, nao,
   * pular_foto, nao_sei, escolha, dados ou desconhecido.
   */
  function analisar(original, opcoes = {}) {
    const agora = opcoes.agora;
    const normal = normalizar(original);
    const corrigido = corrigir(normal);
    const campos = extrair(corrigido, agora, opcoes.config);
    const pergunta = ehPergunta(original, corrigido);
    const palavras = corrigido ? corrigido.split(" ").length : 0;
    const resultado = { original: String(original ?? ""), normal, corrigido, campos, pergunta, palavras, intencao: { nome: "desconhecido" } };
    const global = intencaoGlobal(corrigido, campos);
    if (global) {
      resultado.intencao = global;
      return resultado;
    }
    if (PADROES.seguro.test(corrigido)) resultado.intencao = { nome: "seguro" };
    else if (PADROES.pularFoto.test(corrigido)) resultado.intencao = { nome: "pular_foto" };
    else if (PADROES.naoSei.test(corrigido)) resultado.intencao = { nome: "nao_sei" };
    else if (PADROES.sim.test(corrigido)) resultado.intencao = { nome: "sim" };
    else if (PADROES.nao.test(corrigido)) resultado.intencao = { nome: "nao" };
    else if (temDados(campos)) resultado.intencao = { nome: "dados" };
    else if (campos.escolha && opcoes.etapa === "opcoes") resultado.intencao = { nome: "escolha" };
    if (campos.escolha && ["opcoes", "selected", "declined"].includes(opcoes.etapa) && resultado.intencao.nome !== "dados") {
      resultado.intencao = { nome: "escolha" };
    }
    if (campos.escolha && campos.escolha.ids && opcoes.etapa === "opcoes") resultado.intencao = { nome: "escolha" };
    return resultado;
  }

  function temDados(campos) {
    return Boolean(campos.categoria || campos.problemaId || campos.ambiguo || campos.servicoTermo || campos.regiao
      || campos.urgencia || campos.sinal || Object.keys(campos.preferencia).length);
  }

  // A descrição só vira problema se não for intenção global, tiver 3 palavras ou um termo de serviço e não for só pergunta.
  function aceitaComoProblema(analise) {
    if (["emergencia", "cancelar", "trocar_profissional", "alterar", "status", "como_funciona", "preco", "mais_barato",
      "novo_pedido", "humano", "nao_atendido", "saudacao", "agradecimento", "despedida"].includes(analise.intencao.nome)) return false;
    const { campos } = analise;
    if (!campos.servicoTermo && analise.palavras < 3) return false;
    if (analise.pergunta && !campos.servicoTermo) return false;
    if (analise.pergunta && campos.servicoTermo && !campos.problemaId && !campos.ambiguo && analise.palavras <= 6
      && /^(tem|voces|atende|faz|fazem)\b/.test(analise.corrigido)) return false;
    return true;
  }

  // A mensagem descreve um problema (e não só a profissão ou o horário)?
  function descreveProblema(analise) {
    if (!aceitaComoProblema(analise)) return false;
    const { campos } = analise;
    if (campos.problemaId || campos.ambiguo) return true;
    if (REPARO.test(analise.corrigido) || /\b(instal\w*|montar|pendurar|fixar)\b/.test(analise.corrigido)) return true;
    if (campos.categoria) return false;
    return analise.palavras >= 3;
  }

  // Número inteiro digitado ("R$ 200", "200 reais").
  function lerValor(original) {
    const texto = String(original ?? "").replace(/\s/g, "");
    const partes = /^(?:r\$)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,00)?(?:reais|real)?$/i.exec(texto);
    if (!partes) return null;
    return Number(partes[1].replace(/\./g, ""));
  }

  const nlu = {
    normalizar, corrigir, corrigirPalavra, distancia, detectarEmergencia, extrair, extrairProblema, extrairTipo, extrairRegiao,
    extrairDia, extrairHorarios, extrairPeriodo, extrairPreferencia, extrairUrgencia, extrairEscolha, intencaoGlobal,
    analisar, aceitaComoProblema, descreveProblema, ehPergunta, temDados, lerValor, PADROES, VOCABULARIO,
  };

  SeuZe.nlu = nlu;
  if (typeof module === "object" && module.exports) module.exports = nlu;
})(globalThis);
