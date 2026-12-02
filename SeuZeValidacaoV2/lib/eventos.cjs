// Contrato da evidência baixada pela interface. O relatório preserva cada divergência.
"use strict";
const matriz = require("../expectativas-eventos.json");

function lerCsv(texto) {
  const linhas = [];
  let linha = [], campo = "", citado = false;
  const fonte = texto.replace(/^\uFEFF/, "");
  for (let i = 0; i < fonte.length; i++) {
    const c = fonte[i];
    if (c === '"') {
      if (citado && fonte[i+1] === '"') { campo += '"'; i++; }
      else citado = !citado;
    } else if (!citado && c === ",") { linha.push(campo); campo = ""; }
    else if (!citado && (c === "\n" || c === "\r")) {
      if (c === "\r" && fonte[i+1] === "\n") i++;
      linha.push(campo); linhas.push(linha); linha = []; campo = "";
    } else campo += c;
  }
  if (citado) throw new Error("Campo CSV sem fechamento");
  if (campo || linha.length) linhas.push([...linha, campo]);
  const cabecalho = linhas.shift();
  if (!cabecalho?.includes("schemaCsv") || new Set(cabecalho).size !== cabecalho.length) throw new Error("Cabeçalho incompatível");
  return linhas.map((celulas) => {
    if (celulas.length !== cabecalho.length) throw new Error("Número de colunas divergente");
    return Object.fromEntries(cabecalho.map((chave, i) => [chave, celulas[i]]));
  });
}

// Executada na página. Somente projeções pseudonimizadas chegam ao relatório.
function observarDominio() {
  const { app, eventos } = window.SeuZe;
  const s = app.sessao(), fin = s.financeiro || {};
  const pseudo = (id) => eventos.pseudonimo(id, s.rodada.runId);
  const mapa = (colecao, valor) => Object.fromEntries(Object.values(colecao || {}).map((x) => [pseudo(x.id), valor(x)]));
  return { runId: s.rodada.runId, perdas: s.eventosPerdidos || 0, total: s.eventos?.length || 0,
    pedidos: Object.fromEntries((s.eventos || []).map((e) => [e.id, eventos.pseudonimo(e.pedidoId, e.runId)])),
    metadados: Object.fromEntries((s.eventos || []).map(e => [e.id, { build: e.build, ambiente: e.ambiente }])),
    lancamentos: mapa(fin.lancamentos, (l) => ({ tipo: l.tipo, valor: l.valor })),
    cobrancas: mapa(fin.cobrancas, (c) => ({ valor: c.valor, obrigacao: pseudo(c.obrigacaoId), transacao: pseudo(c.transacaoId) })),
    obrigacoes: mapa(fin.obrigacoes, (o) => o.valor), repasses: mapa(fin.repasses, (r) => r.valor),
    estornos: mapa(fin.estornos, (e) => e.valor), ciclos: mapa(s.assinaturas?.lista, (a) => a.valor) };
}

const obrigatorias = {
  devolucao_pedida: ["pedido","tentativa","estorno"],
  sinal_confirmado: ["pedido","tentativa","obrigacao","transacao","eventoProvedor","lancamento","hold"],
  pagamento_confirmado: ["pedido","tentativa","obrigacao","transacao","eventoProvedor","lancamento"],
  comissao_recebida: ["pedido","lancamento"], comissao_reconhecida: ["pedido","lancamento","revisao"],
  obrigacao_profissional: ["pedido","lancamento","revisao"], liquidacao: ["tentativa","transacao","eventoProvedor"],
  obrigacao_criada: ["obrigacao"], cobranca_criada: ["tentativa","obrigacao"], pagamento_solicitado: ["tentativa","obrigacao"],
  estorno: ["tentativa","estorno","lancamento","eventoProvedor"], estorno_solicitado: ["tentativa","estorno"],
  repasse: ["pedido","repasse","lancamento","eventoProvedor"], repasse_solicitado: ["pedido","repasse"],
  repasse_falhou: ["pedido","repasse","eventoProvedor"], repasse_reenviado: ["pedido","repasse"],
  pro_ativacao: ["ciclo","tentativa","lancamento","eventoProvedor"], pro_renovacao: ["ciclo","tentativa","lancamento","eventoProvedor"],
  reversao_comissao: ["pedido","lancamento","lancamentoOriginal"], reversao_obrigacao: ["pedido","lancamento","lancamentoOriginal"],
  reversao_comissao_recebida: ["pedido","lancamento","lancamentoOriginal"], quitacao: ["pedido","revisao"]
};

function auditar(id, registros, dominio, candidateId) {
  const esperados = matriz[id];
  if (!esperados) throw new Error("Cenário fora da matriz: " + id);
  const ativos = registros.filter((e) => e.origem !== "seed");
  const tipos = new Set(ativos.map((e) => e.tipo));
  const ausentes = esperados.filter((t) => !tipos.has(t));
  const duplicados = [], invalidos = [], divergencias = [], chaves = new Set();
  function unico(chave) {
    if (chaves.has(chave)) duplicados.push(chave);
    chaves.add(chave);
  }
  if (registros.length !== dominio.total || dominio.perdas) divergencias.push("coleta_incompleta");
  if (!esperados.length && registros.length) divergencias.push("transicao_inesperada");
  for (const e of registros) {
    unico("evento:"+e.eventoId);
    if (e.runId !== dominio.runId || dominio.pedidos[e.eventoId] !== e.pedido || e.schemaCsv !== "2") divergencias.push(e.eventoId+":escopo");
    const meta = dominio.metadados?.[e.eventoId];
    if (meta && e.ambiente !== (meta.ambiente || "")) divergencias.push(e.eventoId+":ambiente");
    if (candidateId && (e.build !== candidateId || meta?.build !== candidateId)) divergencias.push(e.eventoId+":build");
    if (e.origem === "seed") continue;
    if (e.participante !== "script" || e.evidencia !== "tecnica_automatizada" || e.agente === "humano" || e.relogioOcorrencia !== "kit") divergencias.push(e.eventoId+":origem");
    const refs = obrigatorias[e.tipo];
    if (refs && (!/^-?\d+$/.test(e.centavos) || e.moeda !== "BRL" || refs.some((c) => !e[c]))) invalidos.push(e.eventoId+":"+e.tipo);
    const valor = Number(e.centavos);
    if (e.lancamento && dominio.lancamentos[e.lancamento]?.valor !== (e.tipo === "estorno" ? -valor : valor)) divergencias.push(e.eventoId+":lancamento");
    if (e.tentativa && !dominio.cobrancas[e.tentativa]) divergencias.push(e.eventoId+":tentativa");
    const cobranca = dominio.cobrancas[e.tentativa];
    if (["cobranca_criada", "pagamento_solicitado", "sinal_confirmado", "pagamento_confirmado", "liquidacao", "pro_ativacao", "pro_renovacao"].includes(e.tipo)
        && cobranca?.valor !== valor) divergencias.push(e.eventoId+":valor_cobranca");
    if (e.transacao && cobranca && ["sinal_confirmado", "pagamento_confirmado", "liquidacao"].includes(e.tipo)
        && cobranca.transacao !== e.transacao) divergencias.push(e.eventoId+":transacao");
    if (e.tipo === "obrigacao_criada" && dominio.obrigacoes[e.obrigacao] !== valor) divergencias.push(e.eventoId+":valor_obrigacao");
    if (e.obrigacao && (dominio.obrigacoes[e.obrigacao] == null || (e.tentativa && dominio.cobrancas[e.tentativa]?.obrigacao !== e.obrigacao))) divergencias.push(e.eventoId+":obrigacao");
    if (e.tipo === "repasse" && dominio.repasses[e.repasse] !== valor) divergencias.push(e.eventoId+":repasse");
    if (e.estorno && dominio.estornos[e.estorno] !== valor && !e.tipo.startsWith("reversao")) divergencias.push(e.eventoId+":estorno");
    if (["pro_ativacao","pro_renovacao"].includes(e.tipo) && dominio.ciclos[e.ciclo] !== valor) divergencias.push(e.eventoId+":ciclo");
    const unidade = { conclusao_fisica: e.pedido, quitacao: e.pedido, sinal_confirmado: e.obrigacao, pagamento_confirmado: e.obrigacao,
      liquidacao: e.tentativa, repasse: e.repasse, comissao_recebida: e.lancamento, pro_ativacao: e.ciclo, pro_renovacao: e.ciclo }[e.tipo];
    if (unidade) unico(e.tipo+":"+unidade);
  }
  const cobertura = {
    cadastroProfissional: ativos.filter(e => e.tipo === "cadastro_profissional").length,
    comissaoRecebida: ativos.filter(e => e.tipo === "comissao_recebida").length,
    comissaoComCentavos: ativos.filter(e => e.tipo === "comissao_recebida" && /^-?\d+$/.test(e.centavos)).length,
  };
  return { total: registros.length, cobertura, vazioLegitimo: !esperados.length && !registros.length, ausentes, duplicados, invalidos, divergencias };
}
module.exports = { lerCsv, observarDominio, auditar };
