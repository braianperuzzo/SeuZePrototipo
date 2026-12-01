"use strict";

/*
 * Acesso da V5 (D5): e-mail fictício e senha própria desta demonstração.
 * PBKDF2-HMAC-SHA-256 pela Web Crypto, sal aleatório de 16 bytes por conta,
 * fator versionado (600.000 iterações na versão 1, recomendação vigente da
 * OWASP para PBKDF2-HMAC-SHA-256). Guarda só sal e verificador; nunca a
 * senha. Código de recuperação descartável: mostrado uma vez, guardado só
 * como verificador. A comparação dos verificadores fica fora das telas.
 *
 * Isto é autenticação de avaliação, no navegador. Não é segurança de
 * produção: quem controla o aparelho controla os dados.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});

  const VERSAO = 1;
  const ITERACOES = Object.freeze({ 1: 600000 });
  const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const SENHA_MIN = 15;
  const SENHA_MAX = 128;
  const SENHAS_COMUNS = new Set([
    "correcthorsebatterystaple", "passwordpassword", "password123456",
    "thisismypassword", "mypassword123456", "mysecretpassword",
    "qwertyuiopasdfgh", "asdfghjklqwerty", "letmeinletmein",
    "iloveyouiloveyou", "welcomewelcome", "welcome12345678", "adminadminadmin",
    "senhasenhasenha", "brasilbrasilbrasil", "seuze123456789", "zetech123456789",
    "letmein12345678", "iloveyou1234567", "admin1234567890", "1qaz2wsx3edc4rfv",
  ]);
  const SEQUENCIAS_TECLADO = ["qwerty", "ytrewq", "asdfgh", "hgfdsa", "zxcvbn", "nbvcxz", "qazwsx", "xswzaq"];

  function disponivel() {
    return Boolean(root.crypto && root.crypto.subtle && root.crypto.getRandomValues);
  }

  function paraBase64(bytes) {
    let texto = "";
    for (const byte of new Uint8Array(bytes)) texto += String.fromCharCode(byte);
    return typeof btoa === "function" ? btoa(texto) : Buffer.from(texto, "binary").toString("base64");
  }

  function deBase64(texto) {
    const binario = typeof atob === "function" ? atob(texto) : Buffer.from(texto, "base64").toString("binary");
    return Uint8Array.from(binario, (letra) => letra.charCodeAt(0));
  }

  function sal() {
    const bytes = new Uint8Array(16);
    root.crypto.getRandomValues(bytes);
    return paraBase64(bytes);
  }

  async function derivar(segredo, salBase64, iteracoes) {
    const chave = await root.crypto.subtle.importKey("raw", new TextEncoder().encode(String(segredo).normalize("NFC")), "PBKDF2", false, ["deriveBits"]);
    const bits = await root.crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: deBase64(salBase64), iterations: iteracoes }, chave, 256);
    return paraBase64(bits);
  }

  // Nova credencial: { versao, iteracoes, sal, verificador }.
  async function criarCredencial(segredo, { iteracoes = ITERACOES[VERSAO] } = {}) {
    const novoSal = sal();
    return { versao: VERSAO, iteracoes, sal: novoSal, verificador: await derivar(segredo, novoSal, iteracoes) };
  }

  // Verificador candidato para comparar com o guardado (a comparação fica no domínio).
  async function verificadorPara(segredo, credencial) {
    return derivar(segredo, credencial.sal, credencial.iteracoes);
  }

  // Comparação em tempo constante para cadeias do mesmo tamanho.
  function iguais(a, b) {
    if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
    let diferenca = 0;
    for (let i = 0; i < a.length; i += 1) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diferenca === 0;
  }

  // "K7QP-2M9X-4R": 10 caracteres aleatórios, sem letras ou números ambíguos.
  function codigoRecuperacao() {
    const bytes = new Uint8Array(10);
    root.crypto.getRandomValues(bytes);
    const letras = [...bytes].map((byte) => ALFABETO[byte % ALFABETO.length]).join("");
    return `${letras.slice(0, 4)}-${letras.slice(4, 8)}-${letras.slice(8)}`;
  }

  function normalizarCodigo(texto) {
    return String(texto || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  function semAcentos(texto) {
    return String(texto || "").normalize("NFC").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  }

  function compacto(texto) {
    return semAcentos(texto).replace(/[^a-z0-9]/g, "");
  }

  function temSequencia(texto) {
    if (SEQUENCIAS_TECLADO.some((sequencia) => texto.includes(sequencia))) return true;
    const caracteres = [...texto];
    let passo = 0;
    let repeticao = 1;
    for (let i = 1; i < caracteres.length; i += 1) {
      const anterior = caracteres[i - 1].charCodeAt(0);
      const atual = caracteres[i].charCodeAt(0);
      const ambosDigitos = /\d/.test(caracteres[i - 1]) && /\d/.test(caracteres[i]);
      const ambosLetras = /[a-z]/.test(caracteres[i - 1]) && /[a-z]/.test(caracteres[i]);
      const diferenca = atual - anterior;
      if (caracteres[i] === caracteres[i - 1]) {
        passo = 0;
        repeticao += 1;
        if (repeticao >= 6) return true;
        continue;
      }
      if ((ambosDigitos || ambosLetras) && (diferenca === 1 || diferenca === -1) && (!passo || passo === diferenca)) {
        passo = diferenca;
        repeticao += 1;
        if (repeticao >= 6) return true;
      } else {
        passo = 0;
        repeticao = 1;
      }
    }
    for (let periodo = 1; periodo <= 8 && caracteres.length >= periodo * 3; periodo += 1) {
      if (caracteres.every((caractere, indice) => caractere === caracteres[indice % periodo])) return true;
    }
    return false;
  }

  function dadosAssociados(contexto = {}) {
    const secoes = [contexto, contexto.dados, contexto.perfil, contexto.conta, contexto.dadosConta].filter((item) => item && typeof item === "object");
    const nomes = [];
    const emails = [];
    const telefones = [];
    for (const secao of secoes) {
      for (const chave of ["nome", "name"]) if (typeof secao[chave] === "string") nomes.push(secao[chave]);
      for (const chave of ["email"]) if (typeof secao[chave] === "string") emails.push(secao[chave].split("@")[0]);
      for (const chave of ["whatsapp", "telefone", "numero"]) if (typeof secao[chave] === "string") telefones.push(secao[chave]);
    }
    return { nomes, emails, telefones };
  }

  function associadaAConta(texto, contexto) {
    const normalizada = semAcentos(texto);
    const palavras = new Set(normalizada.split(/[^a-z0-9]+/).filter(Boolean));
    const compacta = compacto(texto);
    const associados = dadosAssociados(contexto);
    const termos = [...associados.nomes, ...associados.emails];
    for (const termo of termos) {
      const limpa = semAcentos(termo);
      const tokens = limpa.split(/[^a-z0-9]+/).filter((token) => token.length >= 4);
      const junta = compacto(termo);
      if (tokens.some((token) => palavras.has(token) || compacta.includes(token))) return true;
      if (junta.length >= 6 && compacta.includes(junta)) return true;
    }
    return associados.telefones.some((telefone) => {
      const digitos = String(telefone).replace(/\D/g, "");
      return digitos.length >= 7 && compacta.includes(digitos);
    });
  }

  // Política local alinhada aos princípios do NIST SP 800-63B-4.
  function erroSenha(senha, contexto = {}) {
    const texto = String(senha ?? "").normalize("NFC");
    const caracteres = [...texto];
    if (caracteres.length < SENHA_MIN) return "Use 15 caracteres ou mais";
    if (caracteres.length > SENHA_MAX) return "Use até 128 caracteres";
    const comparacao = compacto(texto);
    if (SENHAS_COMUNS.has(comparacao)) return "Escolha uma senha menos comum";
    if (temSequencia(comparacao) || temSequencia(texto)) return "Evite sequências previsíveis";
    if (associadaAConta(texto, contexto)) return "Não use dados da sua conta";
    return "";
  }

  function normalizarEmail(email) {
    return String(email || "").trim().toLowerCase();
  }

  const acesso = { VERSAO, ITERACOES, SENHA_MIN, SENHA_MAX, disponivel, sal, derivar, criarCredencial, verificadorPara, iguais, codigoRecuperacao, normalizarCodigo, erroSenha, normalizarEmail };
  SeuZe.acesso = acesso;
  if (typeof module === "object" && module.exports) module.exports = acesso;
})(globalThis);
