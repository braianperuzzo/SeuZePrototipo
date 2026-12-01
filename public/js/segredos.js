"use strict";

/*
 * Ponte entre o Flow e o diálogo para senhas (D5). Roda na interface, antes
 * de store.entrada: troca a senha digitada pelo verificador derivado
 * (PBKDF2, acesso.js) e apaga os campos em claro. O diálogo, o armazenamento
 * e os eventos nunca veem senha nem código de recuperação.
 *
 * - Cadastro: cria credencial nova e um código de recuperação descartável; o
 *   código volta só para a interface mostrar uma vez, fora do chat.
 * - Acesso: deriva o verificador com o sal da conta do perfil ativo. Se o
 *   e-mail não for o dessa conta, deriva com um sal qualquer, para o tempo de
 *   resposta não revelar nada; o diálogo responde com erro genérico.
 * - Recuperação: confere o código pelo verificador, cria nova senha e novo código.
 * - Sem Web Crypto: cadastro vira conta de convidado só na memória da aba,
 *   sem fingir proteção.
 *
 * Nada aqui vai para console, URL, armazenamento ou rede.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const acesso = dep("acesso", "./negocio/acesso.js");

  const CAMPOS_EM_CLARO = Object.freeze(["senha", "confirmacao", "codigo", "novaSenha", "novaConfirmacao"]);

  function semClaro(resposta) {
    const limpa = { ...resposta };
    for (const campo of CAMPOS_EM_CLARO) delete limpa[campo];
    return limpa;
  }

  /*
   * flowId, resposta (com campos em claro) e a conta do perfil ativo (ou null).
   * opcoes.iteracoes: só para testes. Devolve { ok, resposta, codigo } ou { ok: false, erro, campo }.
   */
  async function preparar(flowId, resposta, conta, opcoes = {}) {
    const iteracoes = opcoes.iteracoes;
    const alterarSenha = ["conta_cliente", "conta_profissional"].includes(flowId) && resposta.acao === "senha";
    if (!["cadastro_cliente", "cadastro_profissional", "acesso"].includes(flowId) && !alterarSenha) return { ok: true, resposta };
    if (!acesso.disponivel()) {
      if (flowId === "acesso") return { ok: false, erro: "Entrar não funciona aqui", campo: "senha" };
      if (alterarSenha) return { ok: false, erro: "Alteração indisponível", campo: "senha" };
      return { ok: true, resposta: { ...semClaro(resposta), convidado: true }, convidado: true };
    }
    if (alterarSenha) {
      if (!conta || !conta.credencial) return { ok: false, erro: "Esta conta não tem senha", campo: "senha" };
      if (!String(resposta.senha || "")) return { ok: false, erro: "Digite a senha atual", campo: "senha" };
      const erro = acesso.erroSenha(resposta.novaSenha, { ...conta, ...resposta });
      if (erro) return { ok: false, erro, campo: "novaSenha" };
      if (!acesso.senhasConferem(resposta.novaSenha, resposta.novaConfirmacao)) return { ok: false, erro: "As senhas não conferem", campo: "novaConfirmacao" };
      const [verificadorAtual, credencial] = await Promise.all([
        acesso.verificadorPara(resposta.senha, conta.credencial),
        acesso.criarCredencial(resposta.novaSenha, { iteracoes }),
      ]);
      return { ok: true, resposta: { ...semClaro(resposta), verificadorAtual, credencial } };
    }
    if (flowId === "acesso") {
      if (resposta.acao === "recuperar") {
        const erro = acesso.erroSenha(resposta.novaSenha, { ...(conta || {}), ...resposta });
        if (erro) return { ok: false, erro, campo: "novaSenha" };
        if (!acesso.senhasConferem(resposta.novaSenha, resposta.novaConfirmacao)) return { ok: false, erro: "As senhas não conferem", campo: "novaConfirmacao" };
        const base = conta && conta.recuperacao ? conta.recuperacao : { sal: acesso.sal(), iteracoes: acesso.ITERACOES[acesso.VERSAO] };
        const verificadorCodigo = await acesso.verificadorPara(acesso.normalizarCodigo(resposta.codigo), base);
        const codigo = acesso.codigoRecuperacao();
        const [credencial, recuperacao] = await Promise.all([
          acesso.criarCredencial(resposta.novaSenha, { iteracoes }),
          acesso.criarCredencial(acesso.normalizarCodigo(codigo), { iteracoes }),
        ]);
        return { ok: true, resposta: { ...semClaro(resposta), verificadorCodigo, credencial, recuperacao }, codigo };
      }
      const mesma = conta && conta.credencial && acesso.normalizarEmail(resposta.email) === acesso.normalizarEmail(conta.email);
      const base = mesma ? conta.credencial : { sal: acesso.sal(), iteracoes: (conta && conta.credencial && conta.credencial.iteracoes) || acesso.ITERACOES[acesso.VERSAO] };
      const verificador = await acesso.verificadorPara(String(resposta.senha || ""), base);
      return { ok: true, resposta: { ...semClaro(resposta), verificador } };
    }
    const erro = acesso.erroSenha(resposta.senha, { ...(conta || {}), ...resposta });
    if (erro) return { ok: false, erro, campo: "senha" };
    if (!acesso.senhasConferem(resposta.senha, resposta.confirmacao)) return { ok: false, erro: "As senhas não conferem", campo: "confirmacao" };
    const codigo = acesso.codigoRecuperacao();
    const [credencial, recuperacao] = await Promise.all([
      acesso.criarCredencial(resposta.senha, { iteracoes }),
      acesso.criarCredencial(acesso.normalizarCodigo(codigo), { iteracoes }),
    ]);
    return { ok: true, resposta: { ...semClaro(resposta), credencial, recuperacao }, codigo };
  }

  const segredos = { CAMPOS_EM_CLARO, preparar, semClaro };
  SeuZe.segredos = segredos;
  if (typeof module === "object" && module.exports) module.exports = segredos;
})(globalThis);
