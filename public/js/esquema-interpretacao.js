"use strict";

/*
 * Validador de esquema da saída da interpretação (seção 7.1, passo 3).
 * Confere tipos, valores permitidos (categorias, problemas e regiões do
 * catálogo) e limites. Saída inválida vira uma interpretação vazia, com
 * confiança zero: a orquestração então pergunta em vez de agir.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const catalogo = dep("catalogo", "./data/catalogo.js");

  const INTENCOES = Object.freeze([
    "pedido", "saudacao", "agradecimento", "despedida", "como_funciona", "pergunta_valor", "pergunta_servico", "comissao",
    "plano_pro", "canal", "canal_cliente", "canal_prestador", "onde_cadastrar", "acesso_prestador",
    "nao_atendido", "cancelar", "trocar_profissional", "alterar", "status", "reordenar", "novo_pedido", "humano",
    "seguro", "sim", "nao", "nao_sei", "pular_foto", "escolha", "detalhes", "historico", "minha_conta", "avaliar",
    "negociar_valor", "consultar_composicao", "consultar_data", "contrapropor", "precisa_acesso", "ganhos", "agenda", "cadastro_profissional", "valor", "pergunta", "desconhecido",
  ]);
  const CAMPOS_CORRECAO = Object.freeze(["regiao", "dia", "periodo", "horario", "depoisDe", "antesDe", "categoria", "problemaId", "urgencia"]);
  const CAMPOS_AMBIGUIDADE = Object.freeze(["problema", "profissional", "dia"]);
  const FALTANDO = Object.freeze(["problema", "regiao", "quando"]);
  const PERIODOS = Object.freeze(["manha", "tarde", "noite"]);
  const ASSUNTOS = Object.freeze(["confianca", "tempo", "pagamento", "cobertura", "recomendacao"]);
  const FORA_DA_AREA = Object.freeze(["cidade", "regiao"]);
  const DIA = /^\d{4}-\d{2}-\d{2}$/;
  const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
  const ID = /^[a-z0-9_]{1,40}$/i;

  function vazia(normalizado = "") {
    return {
      intencoes: [{ tipo: "desconhecido", confianca: 0 }],
      pedidos: [],
      referencias: { profissionalAnterior: null, enderecoSalvo: false, pedidoAnterior: null, pronome: null },
      correcoes: [],
      ambiguidades: [],
      mudancaDeAssunto: false,
      trocaImplicita: false,
      faltando: [...FALTANDO],
      confianca: 0,
      confiancaProblema: 0,
      escolha: null,
      valor: null,
      nota: null,
      servicoNaoAtendido: null,
      assunto: null,
      foraDaArea: null,
      sinal: false,
      pergunta: false,
      normalizado: typeof normalizado === "string" ? normalizado.slice(0, 1000) : "",
    };
  }

  const numero01 = (valor) => typeof valor === "number" && Number.isFinite(valor) && valor >= 0 && valor <= 1;
  const nuloOu = (valor, teste) => valor === null || valor === undefined || teste(valor);

  function erroDetalhe(codigo) {
    if (typeof codigo !== "string") return true;
    if (codigo.startsWith("lugar:")) return !catalogo.lugares[codigo.slice(6)];
    if (codigo.startsWith("mais:")) return !catalogo.problema(codigo.slice(5));
    return !["sem_parar", "pingando", "casa_toda", "um_ponto", "recorrente", "material_comprado", "umidade", "aquecendo", "mancha_molhada", "mancha_seca"].includes(codigo);
  }

  function errosPedido(pedido, indice) {
    const erros = [];
    const em = (texto) => erros.push(`pedidos[${indice}].${texto}`);
    if (!pedido || typeof pedido !== "object") return [`pedidos[${indice}] não é objeto`];
    if (!nuloOu(pedido.categoria, (valor) => Boolean(catalogo.categorias[valor]))) em("categoria fora do catálogo");
    if (!nuloOu(pedido.problemaId, (valor) => Boolean(catalogo.problema(valor)))) em("problemaId fora do catálogo");
    if (pedido.problemaId && pedido.categoria && catalogo.problema(pedido.problemaId)?.categoria !== pedido.categoria) em("problema de outra categoria");
    if (!Array.isArray(pedido.detalhes) || pedido.detalhes.length > 8 || pedido.detalhes.some(erroDetalhe)) em("detalhes inválidos");
    if (!nuloOu(pedido.tipo, (valor) => Boolean(catalogo.tipos[valor]))) em("tipo inválido");
    if (!nuloOu(pedido.urgencia, (valor) => typeof valor === "boolean")) em("urgencia inválida");
    if (!nuloOu(pedido.regiao, (valor) => Boolean(catalogo.regioes[valor]))) em("regiao fora do catálogo");
    if (!nuloOu(pedido.bairro, (valor) => typeof valor === "string" && valor.length <= 40 && /^[\p{L}\p{N} '.-]+$/u.test(valor))) em("bairro inválido");
    const quando = pedido.quando;
    if (!quando || typeof quando !== "object") em("quando ausente");
    else {
      if (!nuloOu(quando.dia, (valor) => DIA.test(valor))) em("quando.dia inválido");
      if (!nuloOu(quando.periodo, (valor) => PERIODOS.includes(valor))) em("quando.periodo inválido");
      for (const campo of ["depoisDe", "antesDe", "horario"]) if (!nuloOu(quando[campo], (valor) => HORA.test(valor))) em(`quando.${campo} inválido`);
      if (quando.alternativas !== undefined) {
        const lista = quando.alternativas;
        if (!Array.isArray(lista) || lista.length < 2 || lista.length > 3 || lista.some((item) => !item || typeof item !== "object"
          || !nuloOu(item.dia, (valor) => DIA.test(valor)) || !nuloOu(item.periodo, (valor) => PERIODOS.includes(valor))
          || ["depoisDe", "antesDe", "horario"].some((campo) => !nuloOu(item[campo], (valor) => HORA.test(valor))))) em("quando.alternativas inválidas");
      }
    }
    return erros;
  }

  function erros(saida) {
    const lista = [];
    if (!saida || typeof saida !== "object") return ["saída não é objeto"];
    if (!Array.isArray(saida.intencoes) || !saida.intencoes.length || saida.intencoes.length > 6
      || saida.intencoes.some((item) => !item || !INTENCOES.includes(item.tipo) || !numero01(item.confianca))) lista.push("intencoes inválidas");
    if (!Array.isArray(saida.pedidos) || saida.pedidos.length > 4) lista.push("pedidos inválidos");
    else saida.pedidos.forEach((pedido, indice) => lista.push(...errosPedido(pedido, indice)));
    const ref = saida.referencias;
    if (!ref || typeof ref !== "object") lista.push("referencias ausentes");
    else {
      if (!nuloOu(ref.profissionalAnterior, (valor) => valor === true || (typeof valor === "string" && ID.test(valor)))) lista.push("profissionalAnterior inválido");
      if (typeof ref.enderecoSalvo !== "boolean") lista.push("enderecoSalvo inválido");
      if (!nuloOu(ref.pedidoAnterior, (valor) => valor === true || (typeof valor === "string" && ID.test(valor)))) lista.push("pedidoAnterior inválido");
      if (!nuloOu(ref.pronome, (valor) => typeof valor === "string" && ID.test(valor))) lista.push("pronome inválido");
    }
    if (!Array.isArray(saida.correcoes) || saida.correcoes.some((item) => !item || !CAMPOS_CORRECAO.includes(item.campo))) lista.push("correcoes inválidas");
    if (!Array.isArray(saida.ambiguidades) || saida.ambiguidades.some((item) => !item || !CAMPOS_AMBIGUIDADE.includes(item.campo)
      || !Array.isArray(item.opcoes) || item.opcoes.length > 10 || item.opcoes.some((opcao) => typeof opcao !== "string" || !ID.test(opcao)))) lista.push("ambiguidades inválidas");
    if (typeof saida.mudancaDeAssunto !== "boolean") lista.push("mudancaDeAssunto inválido");
    if (!nuloOu(saida.trocaImplicita, (valor) => typeof valor === "boolean")) lista.push("trocaImplicita inválida");
    if (!Array.isArray(saida.faltando) || saida.faltando.some((item) => !FALTANDO.includes(item))) lista.push("faltando inválido");
    if (!numero01(saida.confianca)) lista.push("confianca fora de 0 a 1");
    if (!nuloOu(saida.valor, (valor) => Number.isInteger(valor) && valor >= 0 && valor <= 100000)) lista.push("valor inválido");
    if (!nuloOu(saida.nota, (valor) => Number.isInteger(valor) && valor >= 1 && valor <= 5)) lista.push("nota inválida");
    if (!nuloOu(saida.escolha, (valor) => typeof valor === "object")) lista.push("escolha inválida");
    if (typeof saida.normalizado !== "string" || saida.normalizado.length > 2000) lista.push("normalizado inválido");
    if (!nuloOu(saida.assunto, (valor) => ASSUNTOS.includes(valor))) lista.push("assunto inválido");
    if (!nuloOu(saida.foraDaArea, (valor) => typeof valor === "object" && FORA_DA_AREA.includes(valor.tipo)
      && nuloOu(valor.nome, (nome) => typeof nome === "string" && nome.length <= 40))) lista.push("foraDaArea inválido");
    return lista;
  }

  // Devolve a saída validada ou uma interpretação vazia de confiança zero.
  function validar(saida) {
    const lista = erros(saida);
    if (lista.length) return { valida: false, erros: lista, saida: vazia(saida && saida.normalizado) };
    return { valida: true, erros: [], saida };
  }

  const esquema = { INTENCOES, validar, erros, vazia };
  SeuZe.esquemaInterpretacao = esquema;
  if (typeof module === "object" && module.exports) module.exports = esquema;
})(globalThis);
